'use server'

/**
 * EXCURSIONES · Reservas — acciones.
 *
 * Tres decisiones que gobiernan este archivo:
 *
 * 1. EL PRECIO LO PONE EL SERVIDOR. El formulario dice a quién, cuándo y
 *    cuántos; los precios se leen del catálogo aquí y se CONGELAN en la
 *    reserva. Si mañana sube la excursión, esta reserva sigue valiendo lo que
 *    valía (§57).
 * 2. EL VENDEDOR SE CONGELA AL RESERVAR. Se resuelve con la política de la
 *    empresa sobre los hechos de atribución y se guarda en la reserva. Cambiar
 *    la política después no reescribe reservas viejas (§12).
 * 3. NADA SE BORRA. Un pago se anula con un movimiento nuevo; una reserva se
 *    cancela, no desaparece (§99).
 */

import { revalidatePath } from 'next/cache'
import type { Prisma } from '@prisma/client'
import { conEmpresa } from '@/lib/tenant'
import { requireSection } from '@/lib/auth/guards'
import { resolveCompanyId } from '@/lib/auth/company-context'
import { getRequestMeta } from '@/lib/server-utils'
import { anotarFallo } from '@/lib/prisma-errors'
import { generarCodigo } from '@/lib/codes'
import {
  resolverVendedorAtribuido,
  politicaValida,
  VENTANA_ATRIBUCION_DIAS,
} from '@/modules/excursiones/atribucion/nucleo'
import { procesarVentaYComisionInterna } from '../ventas/procesar'
import { prisma } from '@/lib/prisma'
import { ensureEmailIdentity } from '@/lib/supabase/identity'
import { createAdminClient } from '@/lib/supabase/admin'
import { sendEmail } from '@/lib/email'
import { emitirEventoEstrategia } from '@/modules/estrategias/eventos'
import { randomBytes } from 'crypto'
import {
  ESTADOS_RESERVA,
  ESTADOS_CERRADOS,
  centavos,
  calcularTotales,
  calcularSaldo,
  estadoPorPagos,
  numeroReserva,
  validarReserva,
  validarPago,
  validarDisponibilidad,
  calcularPrecioEfectivo,
  normalizarHora,
  esModificable,
  calcularModificacion,
  type EstadoReserva,
  type ReglaPrecioDinamico,
} from './nucleo'
import { validarDisponibilidadCombo, validarDisponibilidadComboMultiFecha } from './combos'
import { buscarClientesParaReserva, verificarYBloquearCupoActividad } from './queries'
import {
  leerBusquedaCliente,
  leerReservaDeFormulario,
  type ClienteOpcion,
  type ErroresReserva,
} from './formulario'
import { sincronizarEstadoAgotada } from '../catalogo/agotadas'
import { getExcursionesConfig } from '../config'
import { correoConfirmacionReserva, correoAccesoCliente } from '@/lib/email/plantillas-excursiones'
import { enviarConfirmacionReservaWhatsApp } from './whatsapp-confirmacion'
import { appUrl } from '@/lib/site'

export interface ReservaActionState {
  error?: string
  success?: string
  /** El error de CADA campo (`leerReservaDeFormulario`): el formulario lo pone junto a su campo. */
  campos?: ErroresReserva
  creada?: { reservaId: string; numero: string; total: string }
}

async function auditar(
  companyId: string,
  userId: string | null,
  entidadId: string,
  payload: Record<string, unknown>
) {
  const meta = await getRequestMeta()
  await conEmpresa(companyId, (tx) =>
    tx.auditLog.create({
      data: {
        companyId,
        userId,
        accion: 'NOTA_INTERNA',
        entidadTipo: 'ReservaExc',
        entidadId,
        payload: payload as Prisma.InputJsonObject,
        ...meta,
      },
    })
  ).catch(anotarFallo('excursiones:reservas:auditLog'))
}

/**
 * A quién le toca esta reserva: se leen los hechos de atribución del cliente
 * y se aplica la política de la empresa. Sin hechos vivos no hay vendedor —
 * es una venta directa, y eso es un resultado legítimo, no un error (§98).
 */
async function vendedorParaCliente(companyId: string, clienteId: string): Promise<string | null> {
  try {
    const config = await conEmpresa(companyId, (tx) =>
      tx.excursionesConfig.findUnique({
        where: { companyId },
        select: { politicaAtribucion: true, ventanaAtribucionDias: true },
      })
    )
    const hechos = await conEmpresa(companyId, (tx) =>
      tx.vendedorAtribucion.findMany({
        where: { companyId, clienteId },
        select: { vendedorId: true, etapa: true, createdAt: true },
      })
    )
    return resolverVendedorAtribuido(hechos, {
      politica: politicaValida(config?.politicaAtribucion),
      ventanaDias: config?.ventanaAtribucionDias ?? VENTANA_ATRIBUCION_DIAS,
    })
  } catch (e) {
    console.error('[excursiones] vendedorParaCliente:', e)
    return null
  }
}

/**
 * ADMIN · Buscar un cliente de la empresa para la reserva: por nombre, teléfono o correo.
 *
 * Antes el formulario traía los 200 clientes más recientes y los ponía en una lista: el cliente 201 no se podía elegir. Ahora se
 * busca en la base, sobre TODOS los clientes de la empresa, y se dice cuando hay más de los que caben en pantalla.
 *
 * La guardia vive AQUÍ: las acciones de servidor se despachan por id desde cualquier ruta permitida, así que ni el proxy ni la
 * guardia de la página las cubren. Pide la misma función que crear la reserva y la empresa sale de la sesión, no del navegador.
 */
export async function buscarClientes(
  busqueda: string
): Promise<{ clientes: ClienteOpcion[]; hayMas: boolean } | { error: string }> {
  try {
    const user = await requireSection('excursiones', 'reserva_crear')
    if (!user) return { error: 'No autorizado.' }
    const companyId = await resolveCompanyId(user)
    if (!companyId) return { error: 'Empresa requerida.' }
    const q = leerBusquedaCliente(busqueda)
    if (!q) return { clientes: [], hayMas: false }
    return await buscarClientesParaReserva(companyId, q)
  } catch (e) {
    console.error('[excursiones] buscarClientes', e)
    return { error: 'No se pudo buscar. Inténtalo de nuevo.' }
  }
}

/** ADMIN · Crear la reserva con sus pasajeros y su número correlativo. */
export async function crearReserva(
  _prev: ReservaActionState,
  formData: FormData
): Promise<ReservaActionState> {
  try {
    const user = await requireSection('excursiones', 'reserva_crear')
    if (!user) return { error: 'No autorizado.' }
    const companyId = await resolveCompanyId(user, formData)
    if (!companyId) return { error: 'Empresa requerida.' }

    // Lo que se puede saber sin la base, con el error de cada campo. Lo demás (cupos, precios, el cliente) se resuelve abajo.
    const leido = leerReservaDeFormulario(formData)
    if (!leido.ok) return { error: leido.error, campos: leido.campos }
    const {
      clienteId: clienteIdInput,
      clienteNombre,
      clienteEmail,
      clienteTelefono,
      excursionId,
      varianteId,
      vendedorId: vendedorIdInput,
    } = leido.datos

    const config = await getExcursionesConfig(companyId)
    const v = validarReserva({
      fecha: String(formData.get('fecha') ?? ''),
      hora: String(formData.get('hora') ?? ''),
      adultos: String(formData.get('adultos') ?? '1'),
      ninos: String(formData.get('ninos') ?? '0'),
      descuento: String(formData.get('descuento') ?? '0'),
      notas: String(formData.get('notas') ?? ''),
      canal: String(formData.get('canal') ?? 'ADMIN'),
      voucherAgencia: String(formData.get('voucherAgencia') ?? ''),
      hotelRecogida: String(formData.get('hotelRecogida') ?? ''),
      lobbyRecogida: String(formData.get('lobbyRecogida') ?? ''),
      horaRecogida: String(formData.get('horaRecogida') ?? ''),
      habitacion: String(formData.get('habitacion') ?? ''),
    }, config.maxPasajerosPorReserva)
    if (!v.ok) return { error: v.error, campos: { fecha: v.error } }

    // =========================================================================
    // RESOLUCIÓN / APROVISIONAMIENTO DEL CLIENTE
    // =========================================================================
    let targetClienteId: string

    if (clienteIdInput) {
      // 1. Cliente existente seleccionado en la empresa
      const clienteExistente = await conEmpresa(companyId, (tx) =>
        tx.cliente.findFirst({
          where: { id: clienteIdInput, companyId },
          select: { id: true, nombre: true, email: true },
        })
      )
      if (!clienteExistente) {
        return { error: 'El cliente seleccionado no existe en tu empresa.' }
      }
      targetClienteId = clienteExistente.id
    } else if (clienteEmail) {
      if (!clienteNombre) {
        return { error: 'El nombre del cliente es obligatorio cuando se ingresa un correo.' }
      }

      // 2. Verificar si el usuario ya existe globalmente en la plataforma
      const userRow = await prisma.user.findUnique({
        where: { email: clienteEmail },
      })

      if (userRow) {
        // El usuario ya existe en MembeGo. Verificar si ya es cliente de esta empresa
        const clienteDeEstaEmpresa = await conEmpresa(companyId, (tx) =>
          tx.cliente.findFirst({
            where: {
              companyId,
              OR: [
                { supabaseId: userRow.supabaseId },
                { email: clienteEmail },
              ],
            },
            select: { id: true },
          })
        )

        if (clienteDeEstaEmpresa) {
          targetClienteId = clienteDeEstaEmpresa.id
        } else {
          // El cliente existe pero NO es cliente de este negocio: crear su perfil en esta empresa
          const nuevoClienteEmpresa = await conEmpresa(companyId, (tx) =>
            tx.cliente.create({
              data: {
                companyId,
                email: clienteEmail,
                nombre: clienteNombre || userRow.name || 'Cliente',
                telefono: clienteTelefono || null,
                supabaseId: userRow.supabaseId,
              },
              select: { id: true },
            })
          )
          targetClienteId = nuevoClienteEmpresa.id
        }
      } else {
        // El usuario NO existe en toda la plataforma: auto-aprovisionar cuenta
        const supabaseAdmin = createAdminClient()
        const password = randomBytes(12).toString('base64')
        const { data: authData, error: authErr } = await supabaseAdmin.auth.admin.createUser({
          email: clienteEmail,
          password,
          email_confirm: true,
          user_metadata: { role: 'CLIENTE', source: 'admin_reservation_provisioning', name: clienteNombre },
        })

        if (authErr || !authData.user) {
          console.error('[excursiones] crearReserva/authErr', authErr)
          return { error: `No se pudo aprovisionar la cuenta del cliente: ${authErr?.message ?? 'error desconocido'}` }
        }

        await ensureEmailIdentity(authData.user.id, clienteEmail)

        const createdUser = await prisma.user.create({
          data: {
            email: clienteEmail,
            supabaseId: authData.user.id,
            role: 'CLIENTE',
            name: clienteNombre,
          },
        })

        const nuevoCliente = await conEmpresa(companyId, (tx) =>
          tx.cliente.create({
            data: {
              companyId,
              email: clienteEmail,
              nombre: clienteNombre,
              telefono: clienteTelefono || null,
              supabaseId: createdUser.supabaseId,
            },
            select: { id: true },
          })
        )
        targetClienteId = nuevoCliente.id

        // Token + correo de establecimiento de contraseña (no bloquea la reserva)
        try {
          const token = randomBytes(32).toString('hex')
          const expira = new Date(Date.now() + 24 * 60 * 60 * 1000)
          await prisma.user.update({
            where: { id: createdUser.id },
            data: { establecerContrasenaToken: token, establecerContrasenaExpira: expira },
          })
          const urlBase = appUrl()
          const html = await correoAccesoCliente({ nombre: clienteNombre, email: clienteEmail, token, urlBase })
          await sendEmail({ to: clienteEmail, subject: 'Establece tu contraseña - MembeGo', html })
        } catch (e) {
          console.error('[excursiones] crearReserva — token/email (no bloquea):', e)
        }
      }
    } else {
      return { error: 'Selecciona un cliente existente o ingresa el nombre y correo del nuevo cliente.' }
    }

    // =========================================================================
    // CONSULTA Y VALIDACIÓN DE CATÁLOGO & PRECIOS
    // =========================================================================
    const excursion = await conEmpresa(companyId, (tx) =>
      tx.excursion.findFirst({
        where: { id: excursionId, companyId },
        select: {
          id: true,
          nombre: true,
          moneda: true,
          tipoItem: true,
          capacidad: true,
          horaSalida: true,
          impuestoPct: true,
          estado: true,
          horarios: {
            where: { activo: true },
            select: { id: true, diasSemana: true, horaSalida: true, cupo: true },
          },
          variantes: {
            where: { id: varianteId, activa: true },
            select: { id: true, nombre: true, precioAdulto: true, precioNino: true, precioResidente: true, precioNinoResidente: true, preciosDinamicos: true },
          },
          comboItems: {
            include: {
              actividad: {
                select: {
                  id: true,
                  nombre: true,
                  tipoItem: true,
                  capacidad: true,
                  horaSalida: true,
                  duracionMin: true,
                  horaRegreso: true,
                  horarios: {
                    where: { activo: true },
                    select: { id: true, diasSemana: true, horaSalida: true, cupo: true },
                  },
                },
              },
            },
          },
        },
      })
    )
    if (!excursion) return { error: 'Esa excursión no existe en tu empresa.' }
    if (excursion.estado === 'ARCHIVADA') {
      return { error: 'Esa excursión está archivada: no se puede reservar.' }
    }
    const variante = excursion.variantes[0]
    if (!variante) return { error: 'Esa excursión no tiene variantes activas con precio.' }

    // Calcular precio efectivo con reglas dinámicas
    const reglasDin = variante.preciosDinamicos
      ? (variante.preciosDinamicos as unknown as ReglaPrecioDinamico[])
      : null
    const baseAdulto = Number(variante.precioAdulto)
    const baseNino = variante.precioNino != null ? Number(variante.precioNino) : null
    // Sin `as any`: los dos campos están en el `select` de esta consulta.
    const baseResidente = variante.precioResidente != null ? Number(variante.precioResidente) : null
    const baseNinoResidente =
      variante.precioNinoResidente != null ? Number(variante.precioNinoResidente) : null
    const { precioAdulto, precioNino } = calcularPrecioEfectivo(
      v.datos.fecha,
      v.datos.hora,
      baseAdulto,
      baseNino,
      reglasDin,
      v.datos.esResidente,
      baseResidente,
      baseNinoResidente
    )

    const totales = calcularTotales({
      adultos: v.datos.adultos,
      ninos: v.datos.ninos,
      precioAdulto,
      precioNino,
      descuento: v.datos.descuento,
      impuestoPct: excursion.impuestoPct != null ? Number(excursion.impuestoPct) : null,
    })

    // =========================================================================
    // COMBOS / PAQUETES: PARSING & VALIDACIÓN DE ITINERARIO
    // =========================================================================
    const comboItinerarioRaw = String(formData.get('comboItinerarioJson') ?? '')
    let comboItinerarioParsed: { actividadId: string; fecha: string; hora: string | null }[] = []
    if (comboItinerarioRaw) {
      try {
        const parsed = JSON.parse(comboItinerarioRaw)
        if (Array.isArray(parsed)) {
          comboItinerarioParsed = parsed
        }
      } catch {
        /* ignore */
      }
    }

    let itemsComboAGuardar: { actividadId: string; fecha: Date; hora: string | null }[] = []
    const totalPasajeros = v.datos.adultos + v.datos.ninos

    if (excursion.tipoItem === 'COMBO' && excursion.comboItems.length > 0) {
      if (comboItinerarioParsed.length > 0) {
        itemsComboAGuardar = comboItinerarioParsed.map((it) => {
          const [y, m, d] = String(it.fecha).split('-').map(Number)
          return {
            actividadId: it.actividadId,
            fecha: new Date(Date.UTC(y, m - 1, d)),
            hora: it.hora ? normalizarHora(it.hora) : null,
          }
        })

        const dispComboMulti = validarDisponibilidadComboMultiFecha(
          totalPasajeros,
          {
            nombre: excursion.nombre,
            capacidad: excursion.capacidad,
            actividades: excursion.comboItems.map((ci) => ({
              id: ci.actividad.id,
              nombre: ci.actividad.nombre,
              tipoItem: ci.actividad.tipoItem,
              capacidad: ci.actividad.capacidad,
              horaSalida: ci.actividad.horaSalida,
              duracionMin: ci.actividad.duracionMin || 120,
              horarios: ci.actividad.horarios.map((h) => ({
                id: h.id,
                diasSemana: Array.isArray(h.diasSemana) ? (h.diasSemana as number[]) : [],
                horaSalida: h.horaSalida,
                cupo: h.cupo,
              })),
              permitirSolapamiento: ci.permitirSolapamiento,
            })),
          },
          itemsComboAGuardar
        )
        if (!dispComboMulti.ok) return { error: dispComboMulti.error }
      } else {
        // Mismo día por defecto
        itemsComboAGuardar = excursion.comboItems.map((ci) => ({
          actividadId: ci.actividad.id,
          fecha: v.datos.fecha,
          hora: ci.actividad.tipoItem === 'PASE_DIA' ? null : ci.actividad.horaSalida || v.datos.hora,
        }))

        const dispCombo = validarDisponibilidadCombo(
          v.datos.fecha,
          v.datos.hora,
          totalPasajeros,
          {
            nombre: excursion.nombre,
            capacidad: excursion.capacidad,
            actividades: excursion.comboItems.map((ci) => ({
              id: ci.actividad.id,
              nombre: ci.actividad.nombre,
              tipoItem: ci.actividad.tipoItem,
              capacidad: ci.actividad.capacidad,
              horaSalida: ci.actividad.tipoItem === 'PASE_DIA' ? null : ci.actividad.horaSalida || v.datos.hora,
              duracionMin: ci.actividad.duracionMin || 120,
              horarios: ci.actividad.horarios.map((h) => ({
                id: h.id,
                diasSemana: Array.isArray(h.diasSemana) ? (h.diasSemana as number[]) : [],
                horaSalida: h.horaSalida,
                cupo: h.cupo,
              })),
              permitirSolapamiento: ci.permitirSolapamiento,
            })),
          }
        )
        if (!dispCombo.ok) return { error: dispCombo.error }
      }
    } else {
      const disp = validarDisponibilidad(
        v.datos.fecha,
        v.datos.hora,
        totalPasajeros,
        {
          capacidad: excursion.capacidad,
          tipoItem: excursion.tipoItem,
          horaSalida: excursion.horaSalida,
          horarios: excursion.horarios.map((h) => ({
            id: h.id,
            diasSemana: Array.isArray(h.diasSemana) ? (h.diasSemana as number[]) : [],
            horaSalida: h.horaSalida,
            cupo: h.cupo,
          })),
        }
      )
      if (!disp.ok) return { error: disp.error }
    }

    // =========================================================================
    // VENDEDOR ATRIBUIDO O MANUAL
    // =========================================================================
    let vendedorId: string | null = null
    if (vendedorIdInput) {
      const vActivo = await conEmpresa(companyId, (tx) =>
        tx.vendedor.findFirst({
          where: { id: vendedorIdInput, companyId, estado: 'ACTIVO' },
          select: { id: true },
        })
      )
      vendedorId = vActivo ? vActivo.id : null
    } else {
      vendedorId = await vendedorParaCliente(companyId, targetClienteId)
    }

    const anio = v.datos.fecha.getUTCFullYear()

    // =========================================================================
    // CREACIÓN TRANSACCIONAL DE RESERVA & VERIFICACIÓN DE CUPO EN BD
    // =========================================================================
    const creada = await conEmpresa(companyId, async (tx) => {
      // Validar cupo real en BD
      if (itemsComboAGuardar.length > 0) {
        for (const it of itemsComboAGuardar) {
          const cupoCheck = await verificarYBloquearCupoActividad(tx, {
            companyId,
            actividadId: it.actividadId,
            fecha: it.fecha,
            hora: it.hora,
            pasajeros: totalPasajeros,
          })
          if (!cupoCheck.ok) throw new Error(cupoCheck.error)
        }
      } else {
        const cupoCheck = await verificarYBloquearCupoActividad(tx, {
          companyId,
          actividadId: excursion.id,
          fecha: v.datos.fecha,
          hora: v.datos.hora,
          pasajeros: totalPasajeros,
        })
        if (!cupoCheck.ok) throw new Error(cupoCheck.error)
      }

      const desde = new Date(Date.UTC(anio, 0, 1))
      const hasta = new Date(Date.UTC(anio + 1, 0, 1))
      let intento =
        (await tx.reservaExc.count({
          where: { companyId, fecha: { gte: desde, lt: hasta } },
        })) + 1

      for (let i = 0; i < 5; i++) {
        try {
          return await tx.reservaExc.create({
            data: {
              companyId,
              numero: numeroReserva('EXC', anio, intento),
              clienteId: targetClienteId,
              vendedorId,
              excursionId: excursion.id,
              varianteId: variante.id,
              fecha: v.datos.fecha,
              hora: v.datos.hora,
              adultos: v.datos.adultos,
              ninos: v.datos.ninos,
              subtotal: totales.subtotal,
              descuento: totales.descuento,
              impuestos: totales.impuestos,
              total: totales.total,
              moneda: excursion.moneda,
              estado: 'PENDIENTE',
              canal: v.datos.canal,
              notas: v.datos.notas,
              esResidente: v.datos.esResidente,
              voucherAgencia: v.datos.voucherAgencia || null,
              hotelRecogida: v.datos.hotelRecogida || null,
              lobbyRecogida: v.datos.lobbyRecogida || null,
              horaRecogida: v.datos.horaRecogida || null,
              habitacion: v.datos.habitacion || null,
              creadaPorId: user.metadata.dbUserId ?? null,
              checkinToken: generarCodigo(24),
              pasajeros: {
                create: [
                  ...Array.from({ length: v.datos.adultos }, () => ({ companyId, tipo: 'ADULTO' })),
                  ...Array.from({ length: v.datos.ninos }, () => ({ companyId, tipo: 'NINO' })),
                ],
              },
              ...(itemsComboAGuardar.length > 0
                ? {
                    items: {
                      create: itemsComboAGuardar.map((it) => ({
                        companyId,
                        actividadId: it.actividadId,
                        fecha: it.fecha,
                        hora: it.hora,
                        adultos: v.datos.adultos,
                        ninos: v.datos.ninos,
                        estado: 'PENDIENTE',
                      })),
                    },
                  }
                : {}),
            },
            select: { id: true, numero: true, total: true },
          })
        } catch (e) {
          const esUnique = e instanceof Error && 'code' in e && (e as { code?: string }).code === 'P2002'
          if (!esUnique || i === 4) throw e
          intento += 1
        }
      }
      throw new Error('sin_numero')
    })

    // Registrar atribución si aplica
    if (vendedorId) {
      await conEmpresa(companyId, (tx) =>
        tx.vendedorAtribucion.create({
          data: { companyId, vendedorId, clienteId: targetClienteId, etapa: 'RESERVA' },
        })
      ).catch(anotarFallo('excursiones:reservas:atribucion'))
    }

    await auditar(companyId, user.metadata.dbUserId ?? null, creada.id, {
      tipo: 'RESERVA_CREADA',
      numero: creada.numero,
      total: String(creada.total),
      excursion: excursion.nombre,
      vendedorId,
      clienteId: targetClienteId,
    })

    await sincronizarEstadoAgotada(companyId, excursionId)
    for (const it of itemsComboAGuardar) {
      await sincronizarEstadoAgotada(companyId, it.actividadId)
    }

    // Send confirmation email to client (non-blocking)
    const reservaCompleta = await conEmpresa(companyId, (tx) =>
      tx.reservaExc.findFirst({
        where: { id: creada.id, companyId },
        select: { checkinToken: true },
      })
    )
    if (clienteEmail) {
      const urlBase = appUrl()
      if (reservaCompleta?.checkinToken) {
        correoConfirmacionReserva({
          nombreCliente: clienteNombre || clienteEmail,
          numeroReserva: creada.numero,
          nombreExcursion: excursion.nombre,
          fecha: v.datos.fecha.toISOString().split('T')[0],
          hora: v.datos.hora ?? '',
          pasajeros: v.datos.adultos + v.datos.ninos,
          total: `${excursion.moneda} ${Number(creada.total).toFixed(2)}`,
          checkinToken: reservaCompleta.checkinToken,
          urlBase,
        }).then((html) =>
          sendEmail({ to: clienteEmail, subject: `Confirmación de reserva ${creada.numero} — ${excursion.nombre}`, html, companyId })
        ).catch((e) => console.error('[excursiones] Error enviando email confirmación en crearReserva:', e))
      }
    }

    // Send WhatsApp confirmation to client (non-blocking)
    if (clienteTelefono) {
      enviarConfirmacionReservaWhatsApp({
        companyId,
        clienteId: targetClienteId,
        telefono: clienteTelefono,
        numeroReserva: creada.numero,
        nombreExcursion: excursion.nombre,
        fecha: v.datos.fecha.toISOString().split('T')[0],
        hora: v.datos.hora ?? '',
        pasajeros: v.datos.adultos + v.datos.ninos,
        total: Number(creada.total),
        moneda: excursion.moneda,
      }).catch((e) => console.error('[excursiones] Error enviando WhatsApp confirmación en crearReserva:', e))
    }

    revalidatePath('/admin/excursiones/reservas')
    return {
      success: `Reserva ${creada.numero} creada exitosamente.`,
      creada: { reservaId: creada.id, numero: creada.numero, total: String(creada.total) },
    }
  } catch (e) {
    const errorMsg = e instanceof Error ? e.message : 'No se pudo crear la reserva. Intenta de nuevo.'
    console.error('[excursiones] crearReserva:', e)
    return { error: errorMsg }
  }
}

/** Recalcula el estado desde los pagos vivos. Devuelve el estado resultante. */
async function refrescarEstadoPorPagos(
  companyId: string,
  reservaId: string
): Promise<EstadoReserva | null> {
  const reserva = await conEmpresa(companyId, (tx) =>
    tx.reservaExc.findFirst({
      where: { id: reservaId, companyId },
      select: {
        estado: true,
        total: true,
        pagos: { select: { monto: true, estado: true } },
      },
    })
  )
  if (!reserva) return null
  const total = Number(reserva.total)
  const { pagado } = calcularSaldo(
    total,
    reserva.pagos.map((p) => ({ monto: Number(p.monto), estado: p.estado }))
  )
  const nuevo = estadoPorPagos(reserva.estado as EstadoReserva, total, pagado)
  if (nuevo !== reserva.estado) {
    await conEmpresa(companyId, (tx) =>
      tx.reservaExc.updateMany({ where: { id: reservaId, companyId }, data: { estado: nuevo } })
    )
  }
  return nuevo
}

/** ADMIN · Registrar un abono o el pago completo. */
export async function registrarPago(
  _prev: ReservaActionState,
  formData: FormData
): Promise<ReservaActionState> {
  try {
    const user = await requireSection('excursiones', 'reserva_pago')
    if (!user) return { error: 'No autorizado.' }
    const companyId = await resolveCompanyId(user, formData)
    if (!companyId) return { error: 'Empresa requerida.' }
    const reservaId = String(formData.get('reservaId') ?? '')

    const reserva = await conEmpresa(companyId, (tx) =>
      tx.reservaExc.findFirst({
        where: { id: reservaId, companyId },
        select: {
          id: true,
          estado: true,
          numero: true,
          total: true,
          moneda: true,
          pagos: { select: { monto: true, estado: true } },
        },
      })
    )
    if (!reserva) return { error: 'Reserva no encontrada.' }
    if (ESTADOS_CERRADOS.includes(reserva.estado as EstadoReserva)) {
      return { error: 'Esta reserva está cerrada: no admite pagos.' }
    }

    // El saldo se calcula AQUÍ, con los pagos vivos de la base. Lo que la
    // pantalla creyera que faltaba no decide nada.
    const { saldo } = calcularSaldo(
      Number(reserva.total),
      reserva.pagos.map((p) => ({ monto: Number(p.monto), estado: p.estado }))
    )
    const v = validarPago(
      {
        monto: String(formData.get('monto') ?? ''),
        metodo: String(formData.get('metodo') ?? ''),
        referencia: String(formData.get('referencia') ?? ''),
        notas: String(formData.get('notas') ?? ''),
      },
      saldo
    )
    if (!v.ok) return { error: v.error }

    await conEmpresa(companyId, (tx) =>
      tx.reservaPago.create({
        data: {
          companyId,
          reservaId: reserva.id,
          monto: v.datos.monto,
          moneda: reserva.moneda,
          metodo: v.datos.metodo,
          referencia: v.datos.referencia,
          notas: v.datos.notas,
          confirmadoPorId: user.metadata.dbUserId ?? null,
        },
      })
    )
    const estado = await refrescarEstadoPorPagos(companyId, reserva.id)

    // Si la reserva quedó saldada por completo, auto-confirmar la venta y generar la comisión del vendedor
    if (estado === 'PAGADA') {
      await procesarVentaYComisionInterna(
        companyId,
        reserva.id,
        user.metadata.dbUserId ?? null
      ).catch(anotarFallo('excursiones:reservas:autoVentaComision'))

      emitirEventoEstrategia({
        companyId,
        type: 'reserva.pagada',
        subjectId: reserva.id,
        payload: {
          reservaId: reserva.id,
          numero: reserva.numero,
          total: Number(reserva.total),
          moneda: reserva.moneda,
          metodo: v.datos.metodo,
        },
      }).catch(anotarFallo('excursiones:reservas:eventoPagada'))
    }

    await auditar(companyId, user.metadata.dbUserId ?? null, reserva.id, {
      tipo: 'RESERVA_PAGO',
      monto: v.datos.monto,
      metodo: v.datos.metodo,
      estado,
    })
    revalidatePath(`/admin/excursiones/reservas/${reserva.id}`)
    revalidatePath('/admin/excursiones/reservas')
    revalidatePath('/vendedor/comisiones')
    return { success: 'Pago registrado.' }
  } catch (e) {
    console.error('[excursiones] registrarPago:', e)
    return { error: 'No se pudo registrar el pago.' }
  }
}

/**
 * ADMIN · Anular un pago mal registrado. El movimiento se marca ANULADO y se
 * queda a la vista: la trazabilidad del dinero no admite borrar (§99).
 */
export async function anularPago(
  _prev: ReservaActionState,
  formData: FormData
): Promise<ReservaActionState> {
  try {
    const user = await requireSection('excursiones', 'reserva_anular_pago')
    if (!user) return { error: 'No autorizado.' }
    const companyId = await resolveCompanyId(user, formData)
    if (!companyId) return { error: 'Empresa requerida.' }
    const pagoId = String(formData.get('pagoId') ?? '')
    const motivo = String(formData.get('motivo') ?? '').trim().slice(0, 300)
    if (!motivo) return { error: 'Escribe por qué se anula el pago.' }

    const pago = await conEmpresa(companyId, (tx) =>
      tx.reservaPago.findFirst({
        where: { id: pagoId, companyId },
        select: { id: true, reservaId: true, monto: true, estado: true, notas: true },
      })
    )
    if (!pago) return { error: 'Pago no encontrado.' }
    if (pago.estado === 'ANULADO') return { error: 'Ese pago ya estaba anulado.' }

    await conEmpresa(companyId, (tx) =>
      tx.reservaPago.updateMany({
        where: { id: pago.id, companyId },
        data: {
          estado: 'ANULADO',
          notas: [pago.notas, `Anulado: ${motivo}`].filter(Boolean).join('\n'),
        },
      })
    )
    const estado = await refrescarEstadoPorPagos(companyId, pago.reservaId)

    await auditar(companyId, user.metadata.dbUserId ?? null, pago.reservaId, {
      tipo: 'RESERVA_PAGO_ANULADO',
      pagoId: pago.id,
      monto: String(pago.monto),
      motivo,
      estado,
    })
    revalidatePath(`/admin/excursiones/reservas/${pago.reservaId}`)
    return { success: 'Pago anulado.' }
  } catch (e) {
    console.error('[excursiones] anularPago:', e)
    return { error: 'No se pudo anular el pago.' }
  }
}

/**
 * ADMIN · Mover la reserva a mano: confirmar, completar, cancelar o marcar que
 * no se presentó. Cancelar exige motivo — es el estado que después explica un
 * reembolso o una comisión que no se paga.
 */
export async function cambiarEstadoReserva(
  _prev: ReservaActionState,
  formData: FormData
): Promise<ReservaActionState> {
  try {
    const estado = String(formData.get('estado') ?? '') as EstadoReserva
    if (!(ESTADOS_RESERVA as readonly string[]).includes(estado)) {
      return { error: 'Estado no reconocido.' }
    }
    const esCancelacion = estado === 'CANCELADA'
    const user = await requireSection(
      'excursiones',
      esCancelacion ? 'reserva_cancelar' : 'reserva_editar'
    )
    if (!user) return { error: 'No autorizado.' }
    const companyId = await resolveCompanyId(user, formData)
    if (!companyId) return { error: 'Empresa requerida.' }
    const reservaId = String(formData.get('reservaId') ?? '')
    const motivo = String(formData.get('motivo') ?? '').trim().slice(0, 300)
    if (esCancelacion && !motivo) return { error: 'Escribe el motivo de la cancelación.' }

    const reserva = await conEmpresa(companyId, (tx) =>
      tx.reservaExc.findFirst({
        where: { id: reservaId, companyId },
        select: { id: true, estado: true, notas: true },
      })
    )
    if (!reserva) return { error: 'Reserva no encontrada.' }
    if (ESTADOS_CERRADOS.includes(reserva.estado as EstadoReserva) && reserva.estado !== estado) {
      return {
        error: 'Esta reserva ya está cerrada. Su histórico no se reescribe; registra una nueva.',
      }
    }

    await conEmpresa(companyId, (tx) =>
      tx.reservaExc.updateMany({
        where: { id: reserva.id, companyId },
        data: {
          estado,
          ...(motivo
            ? { notas: `${reserva.notas ? `${reserva.notas}\n` : ''}[${estado}] ${motivo}` }
            : {}),
        },
      })
    )

    await auditar(companyId, user.metadata.dbUserId ?? null, reserva.id, {
      tipo: 'RESERVA_ESTADO',
      desde: reserva.estado,
      hacia: estado,
      ...(motivo ? { motivo } : {}),
    })
    revalidatePath(`/admin/excursiones/reservas/${reserva.id}`)
    revalidatePath('/admin/excursiones/reservas')
    return { success: `Reserva ${estado.toLowerCase().replace('_', ' ')}.` }
  } catch (e) {
    console.error('[excursiones] cambiarEstadoReserva:', e)
    return { error: 'No se pudo cambiar el estado.' }
  }
}

/**
 * ADMIN · Modificar pasajeros de una reserva (reducción con reembolso parcial).
 */
export async function modificarReserva(
  _prev: ReservaActionState,
  formData: FormData
): Promise<ReservaActionState> {
  try {
    const user = await requireSection('excursiones', 'reserva_editar')
    if (!user) return { error: 'No autorizado.' }
    const companyId = await resolveCompanyId(user, formData)
    if (!companyId) return { error: 'Empresa requerida.' }

    const reservaId = String(formData.get('reservaId') ?? '')
    const nuevosAdultos = Number(formData.get('adultos') ?? '0')
    const nuevosNinos = Number(formData.get('ninos') ?? '0')

    if (nuevosAdultos + nuevosNinos === 0 && !formData.get('confirmarCancelacion')) {
      return { error: 'Para cancelar completa, marca la confirmación.' }
    }

    const reserva = await conEmpresa(companyId, (tx) =>
      tx.reservaExc.findFirst({
        where: { id: reservaId, companyId },
        select: {
          id: true, estado: true, adultos: true, ninos: true,
          total: true, moneda: true, descuento: true,
          fecha: true, hora: true, excursionId: true,
          pagos: { select: { monto: true, estado: true } },
        },
      })
    )
    if (!reserva) return { error: 'Reserva no encontrada.' }
    if (ESTADOS_CERRADOS.includes(reserva.estado as EstadoReserva)) {
      return { error: 'Esta reserva ya está cerrada.' }
    }

    // Obtener precios del catálogo y datos de impuestos
    const [variante, excursion] = await Promise.all([
      conEmpresa(companyId, (tx) =>
        tx.excursionVariante.findFirst({
          where: { excursionId: reserva.excursionId, activa: true },
          select: { precioAdulto: true, precioNino: true },
          orderBy: { orden: 'asc' },
        })
      ),
      conEmpresa(companyId, (tx) =>
        tx.excursion.findFirst({
          where: { id: reserva.excursionId, companyId },
          select: { impuestoPct: true },
        })
      ),
    ])
    if (!variante) return { error: 'No se encontraron precios de la excursión.' }

    // Obtener config de la empresa
    const config = await getExcursionesConfig(companyId)

    const pagado = Number(
      reserva.pagos
        .filter((p) => p.estado === 'REGISTRADO')
        .reduce((s, p) => s + Number(p.monto), 0)
    )

    const ahora = new Date()
    const { modificable, horasRestantes } = esModificable(
      reserva.fecha,
      reserva.hora,
      ahora,
      config.politica.anticipacionMinimaHoras
    )
    if (!modificable) {
      return {
        error: `Faltan ${horasRestantes}h para la excursión. Las modificaciones requieren al menos ${config.politica.anticipacionMinimaHoras}h de anticipación.`,
      }
    }

    const impuestoPct = excursion?.impuestoPct != null ? Number(excursion.impuestoPct) : null
    const precioAdulto = Number(variante.precioAdulto)
    const precioNino = variante.precioNino != null ? Number(variante.precioNino) : null

    const resultado = calcularModificacion({
      adultosOriginales: reserva.adultos,
      ninosOriginales: reserva.ninos,
      adultosNuevos: nuevosAdultos,
      ninosNuevos: nuevosNinos,
      precioAdulto,
      precioNino,
      impuestoPct,
      descuentoActual: Number(reserva.descuento),
      pagado,
      politica: config.politica,
      horasRestantes,
    })

    if (!resultado.permitido) return { error: resultado.razon ?? 'Modificación no permitida.' }

    const pNino = precioNino ?? precioAdulto
    const nuevoSubtotal = centavos(nuevosAdultos * precioAdulto + nuevosNinos * pNino)
    const base = centavos(Math.max(0, nuevoSubtotal - Number(reserva.descuento)))
    const nuevosImpuestos = impuestoPct && impuestoPct > 0 ? centavos(base * (impuestoPct / 100)) : 0
    const totalPasajerosNuevos = nuevosAdultos + nuevosNinos
    const nuevoEstado = totalPasajerosNuevos === 0
      ? 'CANCELADA'
      : estadoPorPagos(
          reserva.estado as EstadoReserva,
          resultado.nuevoTotal,
          pagado - resultado.montoReembolso
        )

    // Actualizar reserva en BD
    await conEmpresa(companyId, async (tx) => {
      await tx.reservaExc.update({
        where: { id: reservaId },
        data: {
          adultos: nuevosAdultos,
          ninos: nuevosNinos,
          subtotal: nuevoSubtotal,
          impuestos: nuevosImpuestos,
          total: resultado.nuevoTotal,
          estado: nuevoEstado,
        },
      })

      // Sincronizar pasajeros en la base
      await tx.reservaPasajero.deleteMany({ where: { reservaId } })
      if (totalPasajerosNuevos > 0) {
        await tx.reservaPasajero.createMany({
          data: [
            ...Array.from({ length: nuevosAdultos }, () => ({
              companyId,
              reservaId,
              tipo: 'ADULTO',
            })),
            ...Array.from({ length: nuevosNinos }, () => ({
              companyId,
              reservaId,
              tipo: 'NINO',
            })),
          ],
        })
      }

      // Sincronizar items de combo si existen
      await tx.reservaItem.updateMany({
        where: { reservaId },
        data: {
          adultos: nuevosAdultos,
          ninos: nuevosNinos,
          ...(totalPasajerosNuevos === 0 ? { estado: 'CANCELADA' } : {}),
        },
      })

      // Registrar reembolso si aplica
      if (resultado.montoReembolso > 0) {
        await tx.reservaPago.create({
          data: {
            companyId,
            reservaId,
            monto: -resultado.montoReembolso,
            moneda: reserva.moneda,
            metodo: 'REEMBOLSO',
            referencia: `Reembolso por ${totalPasajerosNuevos === 0 ? 'cancelación' : 'reducción de pasajeros'}`,
            notas: `De ${reserva.adultos + reserva.ninos} a ${totalPasajerosNuevos} pasajeros`,
            estado: 'REGISTRADO',
          },
        })
      }
    })

    revalidatePath('/admin/excursiones/reservas')
    revalidatePath(`/admin/excursiones/reservas/${reservaId}`)
    revalidatePath('/cliente/mis-excursiones')
    revalidatePath(`/cliente/mis-excursiones/${reservaId}`)

    // Registrar cobro adicional si aplica
    if (resultado.montoCobrar > 0) {
      return {
        success: `Reserva modificada. Nuevo total: ${reserva.moneda} ${resultado.nuevoTotal}. Saldo adicional a cobrar: ${reserva.moneda} ${resultado.montoCobrar}.`,
      }
    }

    return {
      success: resultado.montoReembolso > 0
        ? `Reserva modificada. Reembolso de ${reserva.moneda} ${resultado.montoReembolso} registrado.`
        : 'Reserva modificada exitosamente.',
    }
  } catch (e) {
    anotarFallo('excursiones:modificarReserva')(e)
    return { error: 'Error al modificar la reserva.' }
  }
}
