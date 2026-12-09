'use server'

/**
 * Fase E5 · Canje (consumo) de una promoción comprada, desde el escáner.
 * Mismo esquema atómico que confirmarVisita: invalidar QR + descontar uso +
 * transacción oficial (Transaction Engine, tipo PROMOTION_USE) en un solo
 * commit; luego el ticket del Receipt Engine.
 */

import { conEmpresa, sinEmpresa } from '@/lib/tenant'
import { getUser } from '@/lib/auth'
import { getRequestMeta } from '@/lib/server-utils'
import { SCANNER_ROLES } from '@/types'
import { canAccessAdminSection } from '@/lib/auth/permissions'
import { crearTransaccionAplicada } from '@/lib/transactions'
import type { TicketPayload } from '@/modules/transacciones/actions'
import { registrarTransicionCompra, validarConsumoCompra } from '@/modules/promociones/compra'
import { registrarHitoInvitacion } from '@/modules/invitaciones/hitosConversion'
import { nuevoTokenQr, vencimientoQr } from '@/modules/qr/token'
import { registrarEvento } from '@/modules/observabilidad/eventos'
import { puedeOperarEnEmpresa } from '@/lib/auth/empresa-de-la-sesion'

export interface CanjeState {
  error?: string
  success?: boolean
  /** Usos restantes tras el canje. */
  restantes?: number
  /** true → fue el último uso: la compra quedó CONSUMIDA. */
  consumida?: boolean
  transaccionId?: string
  codigo?: string
  ticketNumero?: string
  ticket?: TicketPayload
  /** Campaña en cadena: beneficio que este canje acaba de desbloquear. */
  siguientePaso?: { titulo: string; companyName: string }
}

export async function confirmarCanjePromocion(
  _prev: CanjeState,
  formData: FormData
): Promise<CanjeState> {
  const t0 = Date.now()

  /**
   * Empresa del canje, para el evento de observabilidad (Fase 6). Se guarda
   * fuera del `try` porque el `catch` también tiene que poder decir a QUIÉN le
   * falló: un canje roto en una empresa concreta y uno roto en todas son dos
   * incidentes muy distintos, y el log es lo único que los distingue.
   */
  let empresaEvento: string | null = null

  /**
   * Emite el evento del canje.
   *
   * `ok` significa "el canje se completó". Los rechazos de NEGOCIO —QR ya
   * usado, sin usos, promoción vencida— salen con `ok: false` y su `motivo`,
   * pero NO cuentan como fallo del sistema: el SLI de `docs/OBSERVABILIDAD.md`
   * solo suma como error los `motivo: error_interno`. Un QR ya usado es el
   * sistema funcionando bien.
   */
  const evento = (ok: boolean, motivo?: string, extra?: Record<string, number | boolean>) =>
    registrarEvento({
      dominio: 'escaneo',
      accion: 'canje',
      ok,
      ms: Date.now() - t0,
      companyId: empresaEvento,
      motivo,
      extra,
    })

  try {
    const user = await getUser()
    if (!user || !SCANNER_ROLES.includes(user.metadata.role)) {
      return { error: 'No tienes permisos para confirmar canjes.' }
    }

    const compraId = String(formData.get('compraId') ?? '')
    const qrTokenId = String(formData.get('qrTokenId') ?? '')
    const notas = String(formData.get('notas') ?? '').trim() || null
    const sucursalId = String(formData.get('sucursalId') ?? '').trim() || null
    // Canje INTERNO (módulo Seguimiento): el admin canjea sin escanear el QR
    // del cliente. Queda marcado en la transacción y en auditoría con fecha,
    // hora y responsable. Solo roles con acceso a la sección de seguimiento.
    const interno = String(formData.get('interno') ?? '') === '1'
    if (interno && !canAccessAdminSection(user.metadata.role, 'seguimiento')) {
      return { error: 'No tienes permisos para canjes internos.' }
    }
    if (!compraId || !qrTokenId) return { error: 'Datos del canje incompletos.' }

    // Documento comercial: SIEMPRE el nombre del empleado, nunca su correo.
    const empleadoNombre =
      (user.metadata.dbUserId
        ? (
            await sinEmpresa('promociones: buscar nombre de empleado', (tx) =>
              tx.user.findUnique({
                where: { id: user.metadata.dbUserId },
                select: { name: true },
              })
            )
          )?.name
        : null) ??
      user.email ??
      null

    const compra = await sinEmpresa(
      'promociones: lookup de compra por id para canjear (su empresa se deriva de la compra)',
      (tx) =>
        tx.productoCompra.findUnique({
          where: { id: compraId },
          include: {
            promocion: true,
            cliente: {
              include: {
                company: {
                  select: { name: true, direccion: true, telefono: true, website: true, logoUrl: true, zonaHoraria: true },
                },
              },
            },
          },
        })
    )
    if (!compra || !compra.promocion) {
      evento(false, 'compra_no_encontrada')
      return { error: 'Compra no encontrada.' }
    }
    empresaEvento = compra.companyId
    if (!puedeOperarEnEmpresa(user, compra.companyId)) {
      return { error: 'Esta promoción pertenece a otra empresa.' }
    }

    // Rule Engine de consumo (revalidación server-side justo antes de aplicar).
    const promo = compra.promocion
    const validacion = validarConsumoCompra(
      compra,
      { diasPermitidos: promo.diasPermitidos, horaDesde: promo.horaDesde, horaHasta: promo.horaHasta },
      new Date(),
      compra.cliente.company.zonaHoraria
    )
    if (!validacion.puedeUsar) {
      return { error: validacion.mensaje ?? 'La promoción no puede canjearse ahora.' }
    }

    let sucursalNombre: string | null = null
    if (sucursalId) {
      const suc = await conEmpresa(compra.companyId, (tx) =>
        tx.sucursal.findUnique({ where: { id: sucursalId }, select: { nombre: true, companyId: true } })
      )
      if (!suc || suc.companyId !== compra.companyId) return { error: 'Sucursal no válida.' }
      sucursalNombre = suc.nombre
    }

    const meta = await getRequestMeta()
    const empleadoId = user.metadata.dbUserId ?? null

    const result = await conEmpresa(compra.companyId, async (tx) => {
      // QR de un solo uso: guard atómico anti doble-canje.
      const qrUpd = await tx.qrToken.updateMany({
        where: { id: qrTokenId, activo: true, compraId: compra.id },
        data: { activo: false },
      })
      if (qrUpd.count === 0) throw new Error('QR_YA_USADO')

      const compraUpd = await tx.productoCompra.updateMany({
        where: { id: compra.id, estado: 'ACTIVA', usosRestantes: { gt: 0 } },
        data: { usosRestantes: { decrement: 1 } },
      })
      if (compraUpd.count === 0) throw new Error('SIN_USOS')

      const actual = await tx.productoCompra.findUniqueOrThrow({
        where: { id: compra.id },
        select: { usosRestantes: true },
      })
      const restantes = actual.usosRestantes
      const consumida = restantes <= 0

      if (consumida) {
        await tx.productoCompra.update({
          where: { id: compra.id },
          data: { estado: 'CONSUMIDA', consumidaAt: new Date() },
        })
        await registrarTransicionCompra(tx, {
          compraId: compra.id,
          desde: 'ACTIVA',
          hacia: 'CONSUMIDA',
          motivo: 'Último uso canjeado',
          userId: empleadoId,
        })
      } else {
        // Quedan usos: regenerar QR (mismo patrón single-use de membresías).
        const nuevoQr = await tx.qrToken.create({
          data: { clienteId: compra.clienteId, compraId: compra.id, token: nuevoTokenQr(), expiraAt: vencimientoQr() },
        })
        await tx.auditLog.create({
          data: {
            companyId: compra.companyId,
            userId: empleadoId,
            accion: 'QR_GENERADO',
            entidadTipo: 'QrToken',
            entidadId: nuevoQr.id,
            payload: { compraId: compra.id, motivo: 'regeneracion_post_canje' },
            ...meta,
          },
        })
      }

      await tx.auditLog.create({
        data: {
          companyId: compra.companyId,
          userId: empleadoId,
          accion: 'QR_USADO',
          entidadTipo: 'ProductoCompra',
          entidadId: compra.id,
          payload: {
            promocionId: promo.id,
            clienteId: compra.clienteId,
            restantes,
            ...(interno ? { interno: true } : {}),
          },
          ...meta,
        },
      })

      // Registro oficial de la operación (Transaction Engine).
      const transaccion = await crearTransaccionAplicada(tx, {
        tipo: 'PROMOTION_USE',
        companyId: compra.companyId,
        sucursalId,
        clienteId: compra.clienteId,
        empleadoId,
        qrTokenUsadoId: qrTokenId,
        snapshot: {
          cliente: compra.cliente.nombre,
          empresa: compra.cliente.company.name,
          sucursal: sucursalNombre ?? undefined,
          promocion: promo.titulo,
          servicio: promo.titulo,
          descuento: promo.descuento != null ? String(promo.descuento) : undefined,
          empleado: empleadoNombre ?? undefined,
          restantes,
          ...(interno ? { canjeInterno: true } : {}),
        },
        auditoria: { ...meta },
        resultado: notas,
        executionMs: Date.now() - t0,
        timeZone: compra.cliente.company.zonaHoraria,
        userId: empleadoId,
      })

      return { restantes, consumida, transaccion }
    })

    // Growth Engine: primer canje de un cliente atribuido a una campaña de
    // invitación (deduplicado internamente; nunca rompe el canje).
    await registrarHitoInvitacion(compra.clienteId, 'PRIMER_CANJE')

    // Campañas conjuntas EN CADENA: si esta compra era un eslabón, canjearlo
    // desbloquea el beneficio de la empresa aliada. Va DESPUÉS de la
    // transacción y con fail-open: el canje ya está confirmado y ningún
    // problema de la cadena puede revertirlo.
    // Se dispara en CUALQUIER canje, no solo en el último: el desbloqueo llega
    // al PRIMER uso, para que la recompensa se sienta inmediata. En usos
    // posteriores la cadena detecta que el eslabón ya se entregó y no anuncia
    // nada, así que llamar siempre es seguro.
    let siguientePaso: { titulo: string; companyName: string } | null = null
    {
      const { avanzarCadenaTrasCanje } = await import('@/modules/campanas/cadena')
      const avance = await avanzarCadenaTrasCanje(compra.id)
      if (avance.entregado) {
        siguientePaso = {
          titulo: avance.entregado.titulo,
          companyName: avance.entregado.companyName,
        }
      }
    }

    // Reglas de desbloqueo de la empresa: canjear esta promoción puede
    // desbloquear otra (primer canje, N canjes o agotar los usos). Mismo trato
    // que la cadena: va después del canje confirmado y nunca lo revierte.
    {
      const { dispararReglas } = await import('@/modules/desbloqueos/motor')
      const disparo = await dispararReglas('CANJE', compra.id)
      const primero = disparo.entregados[0]
      if (primero && !siguientePaso) {
        siguientePaso = { titulo: primero.titulo, companyName: compra.cliente.company.name }
      }
    }

    // Payload del ticket (Receipt Engine) — plantilla de la empresa.
    const [plantilla, promosActivas] = await conEmpresa(compra.companyId, (tx) =>
      Promise.all([
        tx.receiptTemplate.findUnique({ where: { companyId: compra.companyId } }).catch(() => null),
        tx.promocion
          .findMany({
            where: {
              companyId: compra.companyId,
              activo: true,
              archivada: false,
              vigenciaDesde: { lte: new Date() },
              OR: [{ vigenciaHasta: null }, { vigenciaHasta: { gte: new Date() } }],
            },
            orderBy: { prioridad: 'desc' },
            take: 3,
            select: { titulo: true },
          })
          .catch(() => []),
      ])
    )

    const empresa = compra.cliente.company
    const ticket: TicketPayload = {
      transactionId: result.transaccion.id,
      lineas: [],
      metodoPago: null,
      esEntrega: false,
      timeZone: empresa.zonaHoraria,
      empresa: {
        nombre: empresa.name,
        sucursal: sucursalNombre,
        direccion: empresa.direccion,
        telefono: empresa.telefono,
        web: empresa.website,
        logoUrl: empresa.logoUrl,
      },
      template: (plantilla?.config ?? {}) as TicketPayload['template'],
      transaccion: {
        codigo: result.transaccion.codigo,
        ticketNumero: result.transaccion.ticketNumero,
        fecha: new Date().toISOString(),
        caja: null,
        empleado: empleadoNombre,
        cliente: compra.cliente.nombre,
        vehiculo: null,
        placa: null,
        membresia: null,
        plan: null,
        nivel: null,
        puntos: null,
        servicio: promo.titulo,
        promocion: promo.titulo,
        beneficio: null,
        descuento: promo.descuento != null ? String(promo.descuento) : null,
        subtotal: null,
        total: null,
        restantes: result.restantes,
        observaciones: notas,
        promosActivas: promosActivas.map((p) => p.titulo),
      },
    }

    evento(true, undefined, { interno, consumida: result.consumida })

    return {
      success: true,
      restantes: result.restantes,
      consumida: result.consumida,
      transaccionId: result.transaccion.id,
      codigo: result.transaccion.codigo,
      ticketNumero: result.transaccion.ticketNumero,
      ticket,
      ...(siguientePaso ? { siguientePaso } : {}),
    }
  } catch (e) {
    if (e instanceof Error && e.message === 'QR_YA_USADO') {
      evento(false, 'qr_ya_usado')
      return { error: 'Este QR ya fue utilizado. Pide al cliente su QR actualizado.' }
    }
    if (e instanceof Error && e.message === 'SIN_USOS') {
      evento(false, 'sin_usos')
      return { error: 'No quedan usos disponibles en esta promoción.' }
    }
    // El único motivo que cuenta como fallo del SLO. Ver el comentario de
    // `evento` arriba y el SLI en docs/OBSERVABILIDAD.md.
    evento(false, 'error_interno')
    console.error('[promociones] confirmarCanjePromocion:', e)
    return { error: 'Error interno al confirmar el canje. Intenta de nuevo.' }
  }
}
