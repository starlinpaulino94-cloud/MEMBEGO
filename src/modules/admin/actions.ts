'use server'

import { MINIMO_NEGOCIO, mensajeContrasenaCorta } from '@/lib/contrasena'
import { revalidatePath, revalidateTag } from 'next/cache'
import { revocarConsentimientos } from '@/modules/pagos/consentimientos'
import { requireAdminUser, requireSection } from '@/lib/auth/guards'
import { resolveCompanyId } from '@/lib/auth/company-context'
import { createAdminClient } from '@/lib/supabase/admin'
import { getRequestMeta, periodEnd } from '@/lib/server-utils'
import { crearNotificacion } from '@/modules/notificaciones/service'
import { activarMembresia } from '@/modules/pagos/activacion'
import { registrarVentaConfirmada } from '@/modules/pagos/venta'
import { paymentLimiter } from '@/lib/rate-limit'
import { ensureEmailIdentity } from '@/lib/supabase/identity'
import { INVITABLE_ROLES, type AppRole } from '@/types'
import { anotarFallo } from '@/lib/prisma-errors'
import { nuevoTokenQr, vencimientoQr } from '@/modules/qr/token'
import { conEmpresa, sinEmpresa } from '@/lib/tenant'
import { validarCobroMembresia } from '@/modules/membresias/cobro'
import { NAV_CLIENTE_TAG } from '@/modules/cliente/cacheTags'
import { emitirCambioMembresiaAlBus, registrarEventoMembresia } from '@/modules/membresia/eventos'
import { calcularPagoCambioPlan } from '@/modules/membresia/prorrateo'
import { datosDeCambioDePlan } from '@/modules/membresia/cambio-plan-aplicar'
import { motivoCambioDirectoBloqueado } from '@/modules/membresia/cambio-plan-pendiente'
import { explicarNoRenovable, motivoNoRenovable } from '@/modules/membresia/renovacion'
import { puedeOperarEnEmpresa } from '@/lib/auth/empresa-de-la-sesion'
import { bloqueoPorIdentidadPendiente } from '@/modules/identidad/supresion'
import { TARIFAS_DEL_PLAN, VEHICULOS_PROTEGIDOS, conPrecioDeSuVehiculo, planParaVehiculo } from '@/modules/membresia/precio'

/**
 * Ensure the membership belongs to the admin's company (superadmin = any).
 *
 * La búsqueda por id se hace en modo omnisciente a propósito: todavía no se
 * conoce la empresa del admin cuando hay que validar la pertenencia, y la
 * comprobación de ownership es la app (el caller ya autorizó). La segunda
 * barrera (RLS) se aplica a TODAS las demás consultas de la acción, que sí
 * conocen `cliente.companyId`.
 */
async function assertOwnership(
  membershipId: string,
  user: NonNullable<Awaited<ReturnType<typeof requireAdminUser>>>
) {
  const membership = await sinEmpresa(
    'assertOwnership: buscar la membresía por id antes de conocer la empresa',
    (tx) =>
      tx.membership.findUnique({
        where: { id: membershipId },
        include: { plan: { include: { preciosPorCategoria: TARIFAS_DEL_PLAN } }, cliente: true, vehiculos: VEHICULOS_PROTEGIDOS },
      }).then((m) => m && conPrecioDeSuVehiculo(m))
  )
  if (!membership) return null
  // Fail-closed: un admin no-superadmin sin companyId no posee ninguna empresa.
  if (
    user.metadata.role !== 'SUPERADMIN' &&
    membership.cliente.companyId !== user.metadata.companyId
  ) {
    return null
  }
  return membership
}

export interface AdminActionState {
  error?: string
  success?: boolean
  /**
   * Id del asiento de auditoría que dejó la operación, cuando hay un
   * comprobante que imprimir. Es lo que permite abrir el comprobante DESPUÉS
   * de aplicar, leyendo lo que de verdad quedó guardado en el registro y no
   * lo que el formulario creía.
   */
  registroId?: string
}

/**
 * Aplica un cambio de plan pendiente con el importe PRORRATEADO.
 *
 * Es la ÚNICA vía que registra un cambio: la comparten la aprobación del admin
 * y la confirmación de un pago por transferencia, para que el mismo cambio no
 * deje dos importes distintos según qué botón se pulse. El caller ya autorizó
 * y ya comprobó que existe `planIdSolicitado`.
 */
async function aplicarCambioPlanPendiente(
  membership: NonNullable<Awaited<ReturnType<typeof assertOwnership>>>,
  user: NonNullable<Awaited<ReturnType<typeof requireAdminUser>>>
): Promise<AdminActionState> {
  const companyId = membership.cliente.companyId
  const planIdSolicitado = membership.planIdSolicitado
  if (!planIdSolicitado) {
    return { error: 'Esta membresía no tiene un cambio de plan pendiente.' }
  }

  const nuevoPlan = await conEmpresa(companyId, (tx) =>
    tx.plan.findUnique({
      where: { id: planIdSolicitado },
      include: { preciosPorCategoria: TARIFAS_DEL_PLAN },
    }).then((p) => p && planParaVehiculo(p, membership.vehiculos))
  )
  if (!nuevoPlan) return { error: 'El plan solicitado ya no existe.' }

  // El cliente pagó la DIFERENCIA prorrateada, no el plan completo: el mismo
  // cálculo que la pantalla y los cobros, para que el asiento cuadre.
  const pagoCambio = calcularPagoCambioPlan({
    precioNuevo: Number(nuevoPlan.precio),
    precioVigente: Number(membership.plan.precio),
    fechaVencimiento: membership.fechaVencimiento,
    vigenciaDias: membership.plan.vigenciaDias,
  })

  const now = new Date()
  await conEmpresa(companyId, (tx) =>
    tx.membership.update({
      where: { id: membership.id },
      data: datosDeCambioDePlan({ nuevoPlan, monto: pagoCambio.aPagar, ahora: now }),
    })
  )

  await conEmpresa(companyId, async (tx) => {
    await tx.auditLog.create({
      data: {
        companyId,
        userId: user.metadata.dbUserId ?? null,
        accion: 'PAGO_APROBADO',
        entidadTipo: 'Membership',
        entidadId: membership.id,
        payload: {
          cambioDePlan: true,
          planAnterior: membership.planId,
          planNuevo: nuevoPlan.id,
          monto: pagoCambio.aPagar,
        },
      },
    })

    // El MISMO evento que escribe el cambio directo (`cambiarPlanDeMembresia`):
    // este camino —el cliente lo pidió, el negocio lo aprobó— no lo escribía,
    // así que sus cambios de plan no existían para el reporte de ciclo de
    // vida. Dos caminos del mismo hecho no pueden dejar historias distintas.
    await registrarEventoMembresia(tx, {
      companyId,
      membershipId: membership.id,
      clienteId: membership.clienteId,
      tipo: 'CAMBIO_PLAN',
      origen: 'ADMIN',
      estadoAnterior: membership.estado,
      estadoNuevo: 'ACTIVA',
      planAnteriorId: membership.planId,
      planNuevoId: nuevoPlan.id,
      precioAnterior: Number(membership.plan.precio),
      precioNuevo: Number(nuevoPlan.precio),
      monto: pagoCambio.aPagar,
      actorUserId: user.metadata.dbUserId ?? null,
      ocurridoEn: now,
      payload: {
        planAnteriorNombre: membership.plan.nombre,
        planNuevoNombre: nuevoPlan.nombre,
        solicitadoPorCliente: true,
      },
    })
  })

  // Venta oficial del cambio cobrado: ticket + factura imprimible.
  const sucursalPagoId = membership.sucursalPagoId
  const sucursalPago = sucursalPagoId
    ? await conEmpresa(companyId, (tx) =>
        tx.sucursal.findUnique({
          where: { id: sucursalPagoId },
          select: { id: true, nombre: true },
        })
      )
    : null
  await registrarVentaConfirmada({
    companyId,
    clienteId: membership.cliente.id,
    clienteNombre: membership.cliente.nombre,
    empleadoId: user.metadata.dbUserId ?? null,
    detalle: `Cambio a ${nuevoPlan.nombre}`,
    monto: pagoCambio.aPagar,
    metodoCobro: membership.comprobanteUrl != null ? 'TRANSFERENCIA' : 'OTRO',
    metodoCobroLabel:
      membership.comprobanteUrl != null ? 'Transferencia' : 'Confirmado por el negocio',
    sucursalId: sucursalPago?.id ?? null,
    sucursalNombre: sucursalPago?.nombre ?? null,
    membershipId: membership.id,
  })

  const clienteUser = await conEmpresa(companyId, (tx) =>
    tx.user.findUnique({
      where: { supabaseId: membership.cliente.supabaseId },
      select: { id: true },
    })
  )
  if (clienteUser) {
    await crearNotificacion({
      userId: clienteUser.id,
      tipo: 'PAGO_APROBADO',
      titulo: 'Cambio de plan aprobado',
      mensaje: `Tu cambio al plan "${nuevoPlan.nombre}" fue aprobado y ya está activo.`,
      href: '/mis-membresias',
    })
  }

  return { success: true }
}

/**
 * Confirmar pago: PENDIENTE | PENDIENTE_PAGO -> ACTIVA.
 * Genera el QR del cliente si todavía no tiene uno activo.
 * Registra auditoría.
 */
export async function confirmarPago(
  _prev: AdminActionState,
  formData: FormData
): Promise<AdminActionState> {
  try {
    const user = await requireSection('pagos', 'confirmar_pago')
    if (!user) return { error: 'No autorizado.' }

    const adminId = user.metadata.dbUserId || 'anonymous'
    const isAllowed = await paymentLimiter(adminId)
    if (!isAllowed) {
      return { error: 'Demasiados intentos. Intenta de nuevo en unos minutos.' }
    }

    const membershipId = String(formData.get('membershipId') ?? '')
    const meta = await getRequestMeta()

    const membership = await assertOwnership(membershipId, user)
    if (!membership) return { error: 'Membresía no encontrada.' }
    const companyId = membership.cliente.companyId

    // Un cambio pendiente no se "activa" (activarMembresia rechaza ACTIVA
    // porque el cliente conserva el acceso mientras se procesa): se aplica por
    // la misma vía que la aprobación, con la diferencia prorrateada.
    if (membership.estado === 'ACTIVA' && membership.planIdSolicitado != null) {
      const res = await aplicarCambioPlanPendiente(membership, user)
      if (res.error) return res
      revalidatePath(`/admin/clientes/${membership.cliente.id}`)
      revalidatePath('/admin/clientes')
      revalidatePath('/admin/dashboard')
      revalidatePath('/admin/pagos')
      revalidatePath('/superadmin/membresias')
      return res
    }

    // Datos del cobro ANTES de activar: descuento y método.
    const extras = await conEmpresa(companyId, (tx) =>
      tx.membership.findUnique({
        where: { id: membershipId },
        select: {
          metodoPago: { select: { tipo: true, nombre: true } },
          sucursalPago: { select: { id: true, nombre: true } },
          comprobanteNota: true,
        },
      })
    )
    const descuento = membership.fechaInicio == null ? Number(membership.descuentoBienvenida ?? 0) : 0
    const monto = Math.max(0, Number(membership.plan.precio) - descuento)
    const esTransferencia =
      extras?.metodoPago?.tipo === 'TRANSFERENCIA' ||
      (!extras?.metodoPago && membership.comprobanteUrl != null)

    const result = await activarMembresia(membershipId, user.metadata.dbUserId ?? null, meta)
    if (!result.ok) return { error: result.error }

    // Venta oficial del cobro confirmado: ticket + factura imprimible.
    // Antes este camino activaba sin dejar Transaction y el pago quedaba
    // fuera de la facturación (solo la caja generaba ticket).
    await registrarVentaConfirmada({
      companyId: membership.cliente.companyId,
      clienteId: membership.cliente.id,
      clienteNombre: membership.cliente.nombre,
      empleadoId: user.metadata.dbUserId ?? null,
      detalle: `Plan ${membership.plan.nombre}`.trim(),
      monto,
      metodoCobro: esTransferencia ? 'TRANSFERENCIA' : 'OTRO',
      metodoCobroLabel: esTransferencia
        ? 'Transferencia'
        : extras?.metodoPago?.tipo === 'PRESENCIAL'
          ? 'Pago en el local'
          : 'Confirmado por el negocio',
      // Recibo de pago (G6): banco/método + nota de referencia del cliente.
      referenciaPago:
        [extras?.metodoPago?.nombre, extras?.comprobanteNota?.trim()]
          .filter(Boolean)
          .join(' · ') || null,
      sucursalId: extras?.sucursalPago?.id ?? null,
      sucursalNombre: extras?.sucursalPago?.nombre ?? null,
      membershipId: membership.id,
      auditoria: meta,
    })

    const clienteUser = await conEmpresa(companyId, (tx) =>
      tx.user.findUnique({
        where: { supabaseId: result.supabaseId },
        select: { id: true },
      })
    )
    if (clienteUser) {
      await crearNotificacion({
        userId: clienteUser.id,
        tipo: 'PAGO_APROBADO',
        titulo: '¡Tu membresía está activa!',
        mensaje: `Tu pago para el plan "${result.planNombre}" fue confirmado. Ya puedes usar tu membresía.`,
        href: '/cliente/membresia',
      })
    }

    // Fase E6: la conversión del referido ahora se procesa DENTRO de
    // activarMembresia (punto de activación único); cualquier vía de
    // activación la dispara sin depender de este caller.

    revalidatePath(`/admin/clientes/${result.clienteId}`)
    revalidatePath('/admin/clientes')
    revalidatePath('/admin/dashboard')
    revalidatePath('/admin/pagos')
    revalidatePath('/superadmin/membresias')
    return { success: true }
  } catch (e) {
    console.error('[admin] confirmarPago error:', e)
    return { error: 'Ocurrió un error inesperado. Intenta de nuevo.' }
  }
}

/**
 * Aprobar un cambio de plan solicitado por el cliente (membresía ACTIVA con
 * planIdSolicitado). Aplica el nuevo plan y reinicia el período/usos.
 */
export async function aprobarCambioPlan(
  _prev: AdminActionState,
  formData: FormData
): Promise<AdminActionState> {
  try {
    const user = await requireSection('pagos', 'aprobar_cambio_plan')
    if (!user) return { error: 'No autorizado.' }

    const membershipId = String(formData.get('membershipId') ?? '')
    const membership = await assertOwnership(membershipId, user)
    if (!membership) return { error: 'Membresía no encontrada.' }
    if (!membership.planIdSolicitado) {
      return { error: 'Esta membresía no tiene un cambio de plan pendiente.' }
    }
    const companyId = membership.cliente.companyId
    const planIdSolicitado = membership.planIdSolicitado

    const nuevoPlan = await conEmpresa(companyId, (tx) =>
      tx.plan.findUnique({
        where: { id: planIdSolicitado },
        include: { preciosPorCategoria: TARIFAS_DEL_PLAN },
      }).then((p) => p && planParaVehiculo(p, membership.vehiculos))
    )
    if (!nuevoPlan) return { error: 'El plan solicitado ya no existe.' }

    // El cliente pagó la DIFERENCIA prorrateada, no el plan completo: el mismo
    // cálculo que la pantalla y los cobros, para que el asiento cuadre.
    const pagoCambio = calcularPagoCambioPlan({
      precioNuevo: Number(nuevoPlan.precio),
      precioVigente: Number(membership.plan.precio),
      fechaVencimiento: membership.fechaVencimiento,
      vigenciaDias: membership.plan.vigenciaDias,
    })

    const now = new Date()
    await conEmpresa(companyId, (tx) =>
      tx.membership.update({
        where: { id: membership.id },
        data: datosDeCambioDePlan({ nuevoPlan, monto: pagoCambio.aPagar, ahora: now }),
      })
    )

    await conEmpresa(companyId, async (tx) => {
      await tx.auditLog.create({
        data: {
          companyId,
          userId: user.metadata.dbUserId ?? null,
          accion: 'PAGO_APROBADO',
          entidadTipo: 'Membership',
          entidadId: membership.id,
          payload: {
            cambioDePlan: true,
            planAnterior: membership.planId,
            planNuevo: nuevoPlan.id,
            monto: pagoCambio.aPagar,
          },
        },
      })

      // El MISMO evento que escribe el cambio directo (`cambiarPlanDeMembresia`):
      // este camino —el cliente lo pidió, el negocio lo aprobó— no lo escribía,
      // así que sus cambios de plan no existían para el reporte de ciclo de
      // vida. Dos caminos del mismo hecho no pueden dejar historias distintas.
      await registrarEventoMembresia(tx, {
        companyId,
        membershipId: membership.id,
        clienteId: membership.clienteId,
        tipo: 'CAMBIO_PLAN',
        origen: 'ADMIN',
        estadoAnterior: membership.estado,
        estadoNuevo: 'ACTIVA',
        planAnteriorId: membership.planId,
        planNuevoId: nuevoPlan.id,
        precioAnterior: Number(membership.plan.precio),
        precioNuevo: Number(nuevoPlan.precio),
        monto: pagoCambio.aPagar,
        actorUserId: user.metadata.dbUserId ?? null,
        ocurridoEn: now,
        payload: {
          planAnteriorNombre: membership.plan.nombre,
          planNuevoNombre: nuevoPlan.nombre,
          solicitadoPorCliente: true,
        },
      })
    })

    // Venta oficial del cambio cobrado: ticket + factura imprimible.
    const sucursalPagoId = membership.sucursalPagoId
    const sucursalPago = sucursalPagoId
      ? await conEmpresa(companyId, (tx) =>
          tx.sucursal.findUnique({
            where: { id: sucursalPagoId },
            select: { id: true, nombre: true },
          })
        )
      : null
    await registrarVentaConfirmada({
      companyId,
      clienteId: membership.cliente.id,
      clienteNombre: membership.cliente.nombre,
      empleadoId: user.metadata.dbUserId ?? null,
      detalle: `Cambio a ${nuevoPlan.nombre}`,
      monto: pagoCambio.aPagar,
      metodoCobro: membership.comprobanteUrl != null ? 'TRANSFERENCIA' : 'OTRO',
      metodoCobroLabel:
        membership.comprobanteUrl != null ? 'Transferencia' : 'Confirmado por el negocio',
      sucursalId: sucursalPago?.id ?? null,
      sucursalNombre: sucursalPago?.nombre ?? null,
      membershipId: membership.id,
    })

    const clienteUser = await conEmpresa(companyId, (tx) =>
      tx.user.findUnique({
        where: { supabaseId: membership.cliente.supabaseId },
        select: { id: true },
      })
    )
    if (clienteUser) {
      await crearNotificacion({
        userId: clienteUser.id,
        tipo: 'PAGO_APROBADO',
        titulo: 'Cambio de plan aprobado',
        mensaje: `Tu cambio al plan "${nuevoPlan.nombre}" fue aprobado y ya está activo.`,
        href: '/mis-membresias',
      })
    }

    revalidatePath('/admin/pagos')
    revalidatePath('/admin/clientes')
    revalidatePath('/mis-membresias')
    return { success: true }
  } catch (e) {
    console.error('[admin] aprobarCambioPlan error:', e)
    return { error: 'Ocurrió un error inesperado. Intenta de nuevo.' }
  }
}

/**
 * Cambio de plan DIRECTO por el negocio (política: el cliente no puede
 * cambiar su plan desde la app; lo hace el administrador aquí). Aplica el
 * nuevo plan de inmediato reiniciando período y usos, audita y notifica.
 */
export async function cambiarPlanDeMembresia(
  _prev: AdminActionState,
  formData: FormData
): Promise<AdminActionState> {
  try {
    const user = await requireSection('membresias', 'cambiar_plan')
    if (!user) return { error: 'No autorizado.' }

    const membershipId = String(formData.get('membershipId') ?? '')
    const planId = String(formData.get('planId') ?? '')
    if (!planId) return { error: 'Selecciona el nuevo plan.' }

    const membership = await assertOwnership(membershipId, user)
    if (!membership) return { error: 'Membresía no encontrada.' }
    // Un cambio que el cliente ya pidió solo se aplica por la aprobación
    // (importe prorrateado). La vía directa cobra el plan completo: no puede
    // pasar por encima o el mismo cambio tendría dos importes.
    const bloqueo = motivoCambioDirectoBloqueado(membership.planIdSolicitado)
    if (bloqueo) return { error: bloqueo }
    if (membership.planId === planId) {
      return { error: 'Ese ya es el plan actual de esta membresía.' }
    }
    const companyId = membership.cliente.companyId

    const nuevoPlan = await conEmpresa(companyId, (tx) =>
      tx.plan.findUnique({ where: { id: planId }, include: { preciosPorCategoria: TARIFAS_DEL_PLAN } }).then((p) => p && planParaVehiculo(p, membership.vehiculos))
    )
    if (
      !nuevoPlan ||
      nuevoPlan.companyId !== companyId ||
      !nuevoPlan.activo
    ) {
      return { error: 'El plan seleccionado no es válido para esta empresa.' }
    }

    const now = new Date()
    await conEmpresa(companyId, (tx) =>
      tx.membership.update({
        where: { id: membership.id },
        data: {
          planId: nuevoPlan.id,
          planIdSolicitado: null,
          estado: 'ACTIVA',
          pagoConfirmado: true,
          montoPagado: nuevoPlan.precio,
          fechaPago: now,
          fechaInicio: now,
          fechaVencimiento: periodEnd(now, nuevoPlan.vigenciaDias),
          lavadosRestantes: nuevoPlan.esIlimitado ? 0 : nuevoPlan.lavadosIncluidos,
          rechazadoReason: null,
        },
      })
    )

    await conEmpresa(companyId, async (tx) => {
      // La acción dice `PAGO_APROBADO` porque el enum `AuditAccion` no tiene un
      // valor para el cambio de plan, y añadir uno es una migración. Se deja
      // como está —quitarlo rompería quien ya lee esta bitácora— pero deja de
      // ser la única fuente: el evento de abajo SÍ dice lo que pasó, y es el
      // que leen los reportes. «Cuántos subieron de plan en agosto» no se puede
      // responder buscando pagos aprobados y abriendo su JSON uno por uno.
      await tx.auditLog.create({
        data: {
          companyId,
          userId: user.metadata.dbUserId ?? null,
          accion: 'PAGO_APROBADO',
          entidadTipo: 'Membership',
          entidadId: membership.id,
          payload: {
            cambioDePlan: true,
            cambioDirectoPorAdmin: true,
            planAnterior: membership.planId,
            planNuevo: nuevoPlan.id,
            monto: Number(nuevoPlan.precio),
          },
        },
      })

      // Los DOS precios del momento. Leer el del plan anterior más tarde
      // convertiría en bajada un cambio que fue subida en cuanto alguien
      // ajuste una tarifa.
      await registrarEventoMembresia(tx, {
        companyId,
        membershipId: membership.id,
        clienteId: membership.clienteId,
        tipo: 'CAMBIO_PLAN',
        origen: 'ADMIN',
        estadoAnterior: membership.estado,
        estadoNuevo: 'ACTIVA',
        planAnteriorId: membership.planId,
        planNuevoId: nuevoPlan.id,
        precioAnterior: Number(membership.plan.precio),
        precioNuevo: Number(nuevoPlan.precio),
        monto: Number(nuevoPlan.precio),
        actorUserId: user.metadata.dbUserId ?? null,
        ocurridoEn: now,
        payload: { planAnteriorNombre: membership.plan.nombre, planNuevoNombre: nuevoPlan.nombre },
      })
    })

    // Venta oficial del cambio aplicado: ticket + factura imprimible.
    await registrarVentaConfirmada({
      companyId,
      clienteId: membership.cliente.id,
      clienteNombre: membership.cliente.nombre,
      empleadoId: user.metadata.dbUserId ?? null,
      detalle: `Cambio a ${nuevoPlan.nombre}`,
      monto: Number(nuevoPlan.precio),
      metodoCobro: 'OTRO',
      metodoCobroLabel: 'Aplicado por el negocio',
      membershipId: membership.id,
    })

    const clienteUser = await conEmpresa(companyId, (tx) =>
      tx.user.findUnique({
        where: { supabaseId: membership.cliente.supabaseId },
        select: { id: true },
      })
    )
    if (clienteUser) {
      await crearNotificacion({
        userId: clienteUser.id,
        tipo: 'PAGO_APROBADO',
        titulo: 'Tu plan fue actualizado',
        mensaje: `El negocio actualizó tu membresía al plan "${nuevoPlan.nombre}". Ya está activo.`,
        href: '/mis-membresias',
      })
    }

    revalidatePath('/admin/membresias')
    revalidatePath('/admin/pagos')
    revalidatePath('/admin/clientes')
    revalidatePath('/mis-membresias')
    revalidatePath('/cliente/planes')
    return { success: true }
  } catch (e) {
    console.error('[admin] cambiarPlanDeMembresia error:', e)
    return { error: 'Ocurrió un error inesperado. Intenta de nuevo.' }
  }
}

/** Rechazar un cambio de plan: limpia la solicitud; el plan vigente no cambia. */
export async function rechazarCambioPlan(
  _prev: AdminActionState,
  formData: FormData
): Promise<AdminActionState> {
  try {
    const user = await requireSection('pagos', 'rechazar_cambio_plan')
    if (!user) return { error: 'No autorizado.' }

    const membershipId = String(formData.get('membershipId') ?? '')
    const motivo = String(formData.get('motivo') ?? '').trim()
    const membership = await assertOwnership(membershipId, user)
    if (!membership) return { error: 'Membresía no encontrada.' }
    if (!membership.planIdSolicitado) {
      return { error: 'Esta membresía no tiene un cambio de plan pendiente.' }
    }
    const companyId = membership.cliente.companyId

    await conEmpresa(companyId, async (tx) => {
      await tx.membership.update({
        where: { id: membership.id },
        data: { planIdSolicitado: null },
      })

      // Rechazar también es una decisión: sin este asiento, la solicitud
      // desaparecía sin dejar quién la negó ni por qué (cero rastro).
      await tx.auditLog
        .create({
          data: {
            companyId,
            userId: user.metadata.dbUserId ?? null,
            accion: 'NOTA_INTERNA',
            entidadTipo: 'Membership',
            entidadId: membership.id,
            payload: {
              tipo: 'CAMBIO_PLAN_RECHAZADO',
              planSolicitado: membership.planIdSolicitado,
              motivo: motivo || null,
              cliente: membership.cliente.nombre,
            },
          },
        })
        .catch(anotarFallo('admin:rechazar-cambio-plan:auditoria'))
    })

    const clienteUser = await conEmpresa(companyId, (tx) =>
      tx.user.findUnique({
        where: { supabaseId: membership.cliente.supabaseId },
        select: { id: true },
      })
    )
    if (clienteUser) {
      await crearNotificacion({
        userId: clienteUser.id,
        tipo: 'PAGO_RECHAZADO',
        titulo: 'Cambio de plan rechazado',
        mensaje: motivo
          ? `Tu solicitud de cambio de plan fue rechazada: ${motivo}`
          : 'Tu solicitud de cambio de plan fue rechazada. Tu plan actual sigue vigente.',
        href: '/mis-membresias',
      })
    }

    revalidatePath('/admin/pagos')
    revalidatePath('/mis-membresias')
    return { success: true }
  } catch (e) {
    console.error('[admin] rechazarCambioPlan error:', e)
    return { error: 'Ocurrió un error inesperado. Intenta de nuevo.' }
  }
}

/** Create a PENDIENTE membership for a cliente with the given plan. */
export async function crearMembresia(
  clienteId: string,
  planId: string,
  _companyId: string
): Promise<AdminActionState> {
  try {
    const user = await requireSection('pagos', 'crear_membresia')
    if (!user) return { error: 'No autorizado.' }

    const cliente = await sinEmpresa(
      'crearMembresia: buscar el cliente por id antes de conocer su empresa',
      (tx) => tx.cliente.findUnique({ where: { id: clienteId } })
    )
    if (!cliente) return { error: 'Cliente no encontrado.' }
    if (!puedeOperarEnEmpresa(user, cliente.companyId)) {
      return { error: 'No autorizado.' }
    }
    const companyId = cliente.companyId

    const plan = await conEmpresa(companyId, (tx) =>
      tx.plan.findUnique({ where: { id: planId } })
    )
    if (!plan || plan.companyId !== companyId) {
      return { error: 'Plan no válido.' }
    }

    await conEmpresa(companyId, async (tx) => {
      const creada = await tx.membership.create({
        data: {
          clienteId,
          companyId,
          planId,
          estado: 'PENDIENTE',
          lavadosRestantes: plan.esIlimitado ? 0 : plan.lavadosIncluidos,
        },
        select: { id: true },
      })

      // El NACIMIENTO de la membresía era silencioso: la historia empezaba en
      // la activación, y una PENDIENTE que nunca se pagó no existía para nadie.
      // `CREADA` es la primera línea de su historia (el tipo ya existía en el
      // enum y ningún flujo lo escribía).
      await registrarEventoMembresia(tx, {
        companyId,
        membershipId: creada.id,
        clienteId,
        tipo: 'CREADA',
        origen: 'ADMIN',
        estadoNuevo: 'PENDIENTE',
        planNuevoId: planId,
        precioNuevo: Number(plan.precio),
        actorUserId: user.metadata.dbUserId ?? null,
        payload: { planNombre: plan.nombre },
      })
    })

    revalidatePath(`/admin/clientes/${clienteId}`)
    revalidatePath('/admin/clientes')
    revalidatePath('/admin/membresias')
    revalidateTag(NAV_CLIENTE_TAG, 'max')
    return { success: true }
  } catch (e) {
    console.error('[admin] crearMembresia error:', e)
    return { error: 'Ocurrió un error inesperado. Intenta de nuevo.' }
  }
}

/** Cancel a membership: estado -> CANCELADA. */
export async function cancelarMembresia(
  _prev: AdminActionState,
  formData: FormData
): Promise<AdminActionState> {
  try {
    const user = await requireSection('pagos', 'cancelar_membresia')
    if (!user) return { error: 'No autorizado.' }

    const membershipId = String(formData.get('membershipId') ?? '')
    // Por qué se cancela. Opcional a propósito: exigirlo convertiría una
    // cancelación urgente en una pelea con un formulario. Cuando viene, va al
    // evento y al reporte de motivos; cuando no, se distingue de la cadena
    // vacía — `null` significa «no se preguntó».
    const motivo = String(formData.get('motivo') ?? '').trim().slice(0, 300)
    const membership = await assertOwnership(membershipId, user)
    if (!membership) return { error: 'Membresía no encontrada.' }
    if (membership.estado === 'CANCELADA') {
      return { error: 'La membresía ya está cancelada.' }
    }

    const meta = await getRequestMeta()
    await conEmpresa(membership.cliente.companyId, async (tx) => {
        /**
         * CANCELAR ES «DEJA DE COBRARME». También apaga la tarjeta.
         *
         * Se ponía solo el estado. `autoRenovar` seguía en true y la tarjeta
         * atada, así que bastaba con que la membresía volviera a ACTIVA —el
         * cliente la readquiere, un administrador la reactiva— para que el
         * cron de renovación la recogiera y cobrara sin que nadie lo pidiera.
         * Una cancelación que no corta el cobro no es una cancelación.
         */
        await tx.membership.update({
        where: { id: membership.id },
        data: { estado: 'CANCELADA', autoRenovar: false, motivoCancelacion: motivo || null },
      })
      // Apagar la renovación es RETIRAR el consentimiento de renovar: la fila no se
      // borra, queda con su fecha de revocación.
      await revocarConsentimientos(tx, {
        tipo: 'RENOVACION_AUTOMATICA',
        membershipId: membership.id,
      })
      await tx.auditLog.create({
        data: {
          companyId: membership.cliente.companyId,
          userId: user.metadata.dbUserId ?? null,
          accion: 'MEMBRESIA_CANCELADA',
          entidadTipo: 'Membership',
          entidadId: membership.id,
          payload: { clienteId: membership.clienteId, planId: membership.planId },
          ...meta,
        },
      })
      // La bitácora dice QUÉ pasó; el evento lo deja en la forma que el reporte
      // de ciclo de vida puede agregar sin leer JSON.
      await registrarEventoMembresia(tx, {
        companyId: membership.cliente.companyId,
        membershipId: membership.id,
        clienteId: membership.clienteId,
        tipo: 'CANCELADA',
        origen: 'ADMIN',
        estadoAnterior: membership.estado,
        estadoNuevo: 'CANCELADA',
        planAnteriorId: membership.planId,
        motivo: motivo || null,
        actorUserId: user.metadata.dbUserId ?? null,
      })
    })

    // Fuera de la transacción (B-4): avisa al bus para que un satélite marque la
    // baja en su copia. Best-effort; no puede tumbar una cancelación ya escrita.
    await emitirCambioMembresiaAlBus({
      tipo: 'CANCELADA',
      companyId: membership.cliente.companyId,
      clienteId: membership.clienteId,
      membershipId: membership.id,
      planId: membership.planId,
      motivo: motivo || null,
    })

    revalidatePath(`/admin/clientes/${membership.clienteId}`)
    revalidatePath('/admin/clientes')
    revalidatePath('/admin/membresias')
    return { success: true }
  } catch (e) {
    console.error('[admin] cancelarMembresia error:', e)
    return { error: 'Ocurrió un error inesperado. Intenta de nuevo.' }
  }
}

/**
 * Rechazar pago: PENDIENTE_PAGO -> RECHAZADA con motivo.
 */
export async function rechazarPago(
  _prev: AdminActionState,
  formData: FormData
): Promise<AdminActionState> {
  try {
    const user = await requireSection('pagos', 'rechazar_pago')
    if (!user) return { error: 'No autorizado.' }

    const membershipId = String(formData.get('membershipId') ?? '')
    const motivo = String(formData.get('motivo') ?? '').trim()
    const meta = await getRequestMeta()

    if (!motivo) return { error: 'Indica el motivo del rechazo.' }

    const membership = await assertOwnership(membershipId, user)
    if (!membership) return { error: 'Membresía no encontrada.' }

    await conEmpresa(membership.cliente.companyId, async (tx) => {
      await tx.membership.update({
        where: { id: membership.id },
        data: { estado: 'RECHAZADA', rechazadoReason: motivo },
      })

      await tx.auditLog.create({
        data: {
          companyId: membership.cliente.companyId,
          userId: user.metadata.dbUserId ?? null,
          accion: 'PAGO_RECHAZADO',
          entidadTipo: 'Membership',
          entidadId: membership.id,
          payload: { motivo, clienteId: membership.clienteId },
          ...meta,
        },
      })
    })

    const clienteUserRejected = await conEmpresa(membership.cliente.companyId, (tx) =>
      tx.user.findUnique({
        where: { supabaseId: membership.cliente.supabaseId },
        select: { id: true },
      })
    )
    if (clienteUserRejected) {
      await crearNotificacion({
        userId: clienteUserRejected.id,
        tipo: 'PAGO_RECHAZADO',
        titulo: 'Tu comprobante fue rechazado',
        mensaje: `Motivo: ${motivo}. Por favor sube un nuevo comprobante para continuar.`,
        href: '/cliente/membresia',
      })
    }

    revalidatePath(`/admin/clientes/${membership.clienteId}`)
    revalidatePath('/admin/clientes')
    revalidatePath('/admin/pagos')
    revalidatePath('/superadmin/membresias')
    return { success: true }
  } catch (e) {
    console.error('[admin] rechazarPago error:', e)
    return { error: 'Ocurrió un error inesperado. Intenta de nuevo.' }
  }
}

/** Renovar: nuevo período, reset lavadosRestantes, mantiene QR. */
export async function renovarMembresia(
  _prev: AdminActionState,
  formData: FormData
): Promise<AdminActionState> {
  try {
  const user = await requireSection('membresias', 'renovar')
  if (!user) return { error: 'No autorizado.' }

  const membershipId = String(formData.get('membershipId') ?? '')
  const meta = await getRequestMeta()

  /**
   * EL COBRO SE DECLARA, NO SE DA POR HECHO.
   *
   * Renovar mueve dinero: pone `pagoConfirmado: true` y `montoPagado`, o sea
   * que el importe entra en los ingresos del mes. Antes bastaba con pulsar un
   * botón, así que un clic de más registraba un cobro que nadie había hecho.
   *
   * Ahora quien renueva declara explícitamente que YA recibió el pago y por
   * qué vía. La referencia se exige en todo lo que no sea efectivo: una
   * transferencia sin referencia no se puede conciliar contra el banco, y ese
   * es justo el momento en que se descubre —semanas después— que faltaba.
   */
  const metodo = String(formData.get('metodo') ?? '').trim().toUpperCase()
  const referencia = String(formData.get('referenciaPago') ?? '').trim()
  const problema = validarCobroMembresia({
    pagoRecibido: String(formData.get('pagoRecibido') ?? '') === 'on',
    metodo,
    referencia,
  })
  if (problema) return { error: problema }

  const membership = await assertOwnership(membershipId, user)
  if (!membership) return { error: 'Membresía no encontrada.' }

  const now = new Date()

  /**
   * UNA MEMBRESÍA VIVA NO SE RENUEVA.
   *
   * La regla y su porqué están en `renovacion.ts`. Aquí es donde se hace
   * cumplir: esta acción ESCRIBE UN COBRO, así que la barrera tiene que estar
   * en el servidor y no solo en el botón — el diálogo ya no lo ofrece, pero
   * una action se despacha por su id desde cualquier sitio.
   *
   * CANCELADA sigue admitida: el negocio puede reactivar una membresía que
   * canceló por error o a un cliente que vuelve. Lo que no se puede es cobrarle
   * otra vez a quien todavía tiene tiempo Y usos.
   */
  const bloqueo = motivoNoRenovable(
    {
      estado: membership.estado,
      fechaVencimiento: membership.fechaVencimiento,
      lavadosRestantes: membership.lavadosRestantes,
      esIlimitado: membership.plan.esIlimitado,
    },
    now
  )
  if (bloqueo) {
    return { error: explicarNoRenovable(bloqueo, membership.lavadosRestantes) }
  }

  /**
   * EL MONTO LO DECIDE EL SERVIDOR, NO EL FORMULARIO.
   *
   * Venía de un `<input type="hidden" name="monto">` pintado con el precio del
   * plan en el momento de renderizar la página. Ese número acababa en
   * `montoPagado` junto a `pagoConfirmado: true`, es decir, EN LOS INGRESOS.
   *
   * No hace falta mala fe para que salga mal: basta con dejar la pestaña
   * abierta, que se cambie el precio del plan y renovar — se registra el precio
   * viejo, como cobrado, y nada avisa. `confirmarPago` ya lo calculaba aquí;
   * renovar era el que se había quedado atrás.
   */
  const monto = Number(membership.plan.precio)
  const vigenciaDias = membership.plan.vigenciaDias ?? 30

  /**
   * EL PERÍODO NUEVO EMPIEZA HOY, SIN ENCADENAR.
   *
   * Aquí hubo un encadenado —arrancar donde terminaba el período anterior—
   * puesto para no quitarle a nadie los días que le quedaban. El problema que
   * resolvía es real; la forma tenía un precio que no se vio: movía también
   * `fechaInicio` a una fecha FUTURA, así que una membresía renovada hoy se
   * leía «Inicio 26 oct · Vencimiento 26 nov» mientras el cliente la estaba
   * usando. Reportado desde el mostrador con captura.
   *
   * Con la guardia de arriba el encadenado deja de hacer falta: a una
   * membresía vigente y con usos ya no se le cobra, así que no quedan días que
   * perder. Las que sí llegan aquí o vencieron —su tiempo se acabó— o se
   * quedaron sin usos, y entonces los días que les sobran no valen nada.
   *
   * Es además lo que ya hacían las otras dos vías: `activacion.ts` arranca hoy
   * y la renovación por tarjeta nunca toca `fechaInicio`.
   */
  const arranque = now

  /**
   * POR QUÉ SE PUDO RENOVAR, para el registro.
   *
   * Sustituye a `encadenada`, que describía un encadenado que ya no ocurre:
   * dejarlo habría sido guardar `false` en todas las filas para siempre.
   * Esto sí se va a querer saber dentro de tres meses —«¿renovó porque se le
   * acabó el tiempo o porque gastó los lavados?»— y es justo lo que la guardia
   * acaba de comprobar.
   */
  const motivoRenovacion =
    membership.estado !== 'ACTIVA'
      ? 'reactivacion'
      : membership.fechaVencimiento === null || membership.fechaVencimiento <= now
        ? 'vencida'
        : 'sin_usos'

  const registroId = await conEmpresa(membership.cliente.companyId, async (tx) => {
    await tx.membership.update({
      where: { id: membership.id },
      data: {
        estado: 'ACTIVA',
        fechaInicio: arranque,
        fechaVencimiento: periodEnd(arranque, vigenciaDias),
        // SOLO los del plan. `lavadosBonoRestantes` no se toca: un regalo que
        // el cliente no alcanzó a usar sigue siendo suyo, y uno que ya usó no
        // debe reaparecer porque empiece un período nuevo.
        lavadosRestantes: membership.plan.esIlimitado
          ? 0
          : membership.plan.lavadosIncluidos,
        montoPagado: monto,
        pagoConfirmado: true,
        fechaPago: now,
      },
    })

    /**
     * EL QR TIENE QUE VOLVER A EXISTIR.
     *
     * Al agotarse los lavados, el canje DEJA DE EMITIR uno nuevo a propósito
     * —lo dice su propio comentario: «la membresía queda 'Sin usos
     * disponibles' hasta la renovación»—. O sea que delega en este punto la
     * emisión del siguiente. Y aquí no se emitía ninguno.
     *
     * El resultado era una membresía renovada, pagada y con sus lavados
     * repuestos… que el cliente no podía usar, porque no tenía QR que
     * enseñar en el mostrador. El panel decía «4 usos» y la app del cliente,
     * nada.
     *
     * Dos casos, y los dos se resuelven aquí:
     *
     *   · No hay QR vivo (lo normal tras agotar los lavados) → se emite uno.
     *   · Sí lo hay (renovó antes de gastarlos) → se le ESTIRA la caducidad
     *     al período nuevo. Si no, el QR moriría a mitad de un período que el
     *     cliente ya pagó, y el fallo aparecería días después sin que nadie
     *     lo relacione con la renovación.
     *
     * Los ilimitados también necesitan QR: su saldo no baja, pero el código
     * es igualmente cómo se identifican en el mostrador.
     */
    const qrVivo = await tx.qrToken.findFirst({
      where: { membresiaId: membership.id, activo: true },
      orderBy: { createdAt: 'desc' },
      select: { id: true },
    })

    let qrEmitidoId: string | null = null
    if (qrVivo) {
      await tx.qrToken.update({
        where: { id: qrVivo.id },
        data: { expiraAt: vencimientoQr() },
      })
    } else {
      const nuevoQr = await tx.qrToken.create({
        data: {
          clienteId: membership.clienteId,
          membresiaId: membership.id,
          token: nuevoTokenQr(),
          expiraAt: vencimientoQr(),
        },
        select: { id: true },
      })
      qrEmitidoId = nuevoQr.id
      await tx.auditLog.create({
        data: {
          companyId: membership.cliente.companyId,
          userId: user.metadata.dbUserId ?? null,
          accion: 'QR_GENERADO',
          entidadTipo: 'QrToken',
          entidadId: nuevoQr.id,
          payload: {
            clienteId: membership.clienteId,
            membresiaId: membership.id,
            motivo: 'renovacion_membresia',
          },
          ...meta,
        },
      })
    }

    const asiento = await tx.auditLog.create({
      select: { id: true },
      data: {
        companyId: membership.cliente.companyId,
        userId: user.metadata.dbUserId ?? null,
        accion: 'MEMBRESIA_RENOVADA',
        entidadTipo: 'Membership',
        entidadId: membership.id,
        payload: {
          monto,
          // Cómo entró el dinero. Sin esto el registro dice que se cobró pero
          // no contra qué conciliarlo.
          metodo,
          referencia: referencia || null,
          // El período que quedó, y por qué se pudo renovar: es lo que explica
          // la fecha resultante cuando alguien la revise dentro de tres meses.
          desde: arranque.toISOString(),
          hasta: periodEnd(arranque, vigenciaDias).toISOString(),
          motivo: motivoRenovacion,
          plan: membership.plan.nombre,
          cliente: membership.cliente.nombre,
          // Los dos contadores, para que el comprobante pueda decir la verdad:
          // qué se repuso y qué se conservó.
          lavadosPlan: membership.plan.esIlimitado ? null : membership.plan.lavadosIncluidos,
          lavadosRegaloConservados: membership.lavadosBonoRestantes,
          // Qué pasó con el código del cliente: se emitió uno nuevo o se le
          // estiró la vigencia al que ya tenía. Sin esto, «renové y el cliente
          // dice que no puede usarlo» no se puede investigar.
          qrEmitido: qrEmitidoId,
          qrRenovado: qrVivo?.id ?? null,
        },
        ...meta,
      },
    })

    await registrarEventoMembresia(tx, {
      companyId: membership.cliente.companyId,
      membershipId: membership.id,
      clienteId: membership.clienteId,
      tipo: 'RENOVADA',
      origen: 'ADMIN',
      estadoAnterior: membership.estado,
      estadoNuevo: 'ACTIVA',
      planAnteriorId: membership.planId,
      planNuevoId: membership.planId,
      monto,
      actorUserId: user.metadata.dbUserId ?? null,
      ocurridoEn: now,
      payload: { metodo, motivo: motivoRenovacion },
    })

    return asiento.id
  })

  revalidatePath(`/admin/clientes/${membership.clienteId}`)
  revalidatePath('/admin/clientes')
  revalidatePath('/superadmin/membresias')
  // El id del asiento viaja de vuelta para que la pantalla pueda ofrecer el
  // comprobante leyendo lo que QUEDÓ GUARDADO, no lo que el formulario envió.
  return { success: true, registroId }
  } catch (e) {
    console.error('[admin] renovarMembresia error:', e)
    return { error: 'Ocurrió un error inesperado. Intenta de nuevo.' }
  }
}

/** Emitir un QR para una membresía activa que quedó sin código. */
export async function emitirQrMembresia(
  _prev: AdminActionState,
  formData: FormData
): Promise<AdminActionState> {
  try {
    const user = await requireSection('membresias', 'renovar')
    if (!user) return { error: 'No autorizado.' }

    const membershipId = String(formData.get('membershipId') ?? '')
    const membership = await assertOwnership(membershipId, user)
    if (!membership) return { error: 'Membresía no encontrada.' }

    const now = new Date()
    if (membership.estado !== 'ACTIVA') {
      return { error: 'Solo se puede generar QR para membresías activas.' }
    }
    if (!membership.pagoConfirmado) {
      return { error: 'No se puede generar QR antes de confirmar el pago.' }
    }
    if (membership.fechaVencimiento && membership.fechaVencimiento <= now) {
      return { error: 'La membresía está vencida. Renueva el plan antes de generar QR.' }
    }

    const saldo = membership.lavadosRestantes + membership.lavadosBonoRestantes
    if (!membership.plan.esIlimitado && saldo <= 0) {
      return { error: 'La membresía no tiene usos disponibles.' }
    }

    const meta = await getRequestMeta()
    await conEmpresa(membership.cliente.companyId, async (tx) => {
      const qrVivo = await tx.qrToken.findFirst({
        where: { membresiaId: membership.id, activo: true },
        orderBy: { createdAt: 'desc' },
        select: { id: true },
      })
      if (qrVivo) return

      const nuevoQr = await tx.qrToken.create({
        data: {
          clienteId: membership.clienteId,
          membresiaId: membership.id,
          token: nuevoTokenQr(),
          expiraAt: vencimientoQr(),
        },
        select: { id: true },
      })

      await tx.auditLog.create({
        data: {
          companyId: membership.cliente.companyId,
          userId: user.metadata.dbUserId ?? null,
          accion: 'QR_GENERADO',
          entidadTipo: 'QrToken',
          entidadId: nuevoQr.id,
          payload: {
            clienteId: membership.clienteId,
            membresiaId: membership.id,
            motivo: 'reparacion_manual_membresia_sin_qr',
          },
          ...meta,
        },
      })
    })

    revalidatePath(`/admin/clientes/${membership.clienteId}`)
    revalidatePath('/admin/clientes')
    revalidatePath('/superadmin/membresias')
    return { success: true }
  } catch (e) {
    console.error('[admin] emitirQrMembresia error:', e)
    return { error: 'No se pudo generar el QR. Intenta de nuevo.' }
  }
}

/** Create a team member (rol elegible): Supabase auth user + DB User in the admin's company. */
export async function crearEmpleado(
  _prev: AdminActionState,
  formData: FormData
): Promise<AdminActionState> {
  try {
    // Gestión de equipo: solo admin pleno (no Supervisor/Marketing).
    const user = await requireAdminUser('empleados')
    if (!user) return { error: 'No autorizado.' }

    const companyId = user.metadata.companyId
    if (!companyId) {
      return { error: 'Tu cuenta no está asociada a una empresa.' }
    }

    const nombre = String(formData.get('nombre') ?? '').trim()
    const email = String(formData.get('email') ?? '').trim().toLowerCase()
    const password = String(formData.get('password') ?? '')
    // Rol elegible (antes siempre EMPLEADO): el rol de la BD y el de la
    // sesión (app_metadata) se escriben JUNTOS — si divergen, el usuario ve
    // el panel equivocado aunque la tabla diga "Administrador".
    const rolRaw = String(formData.get('rol') ?? 'EMPLEADO').trim() as AppRole
    if (!INVITABLE_ROLES.includes(rolRaw)) {
      return { error: 'Rol inválido.' }
    }

    if (!nombre || !email || !password) {
      return { error: 'Todos los campos son obligatorios.' }
    }
    if (password.length < MINIMO_NEGOCIO) {
      return { error: mensajeContrasenaCorta(MINIMO_NEGOCIO) }
    }

    const existing = await sinEmpresa(
      'crearEmpleado: verificar unicidad de email (el correo no pertenece a ninguna empresa)',
      (tx) => tx.user.findUnique({ where: { email } })
    )
    if (existing) {
      return { error: 'Ya existe un usuario con ese correo.' }
    }

    const supabase = createAdminClient()
    const { data: created, error: createError } =
      await supabase.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      })

    if (createError || !created.user) {
      console.error('[admin] crearEmpleado supabase error:', createError)
      return { error: 'No se pudo crear el usuario de acceso.' }
    }

    const supabaseId = created.user.id

    // Garantiza la fila de identity (email) para que el login funcione.
    await ensureEmailIdentity(supabaseId, email)

    let dbUser
    try {
      dbUser = await conEmpresa(companyId, (tx) =>
        tx.user.create({
          data: {
            supabaseId,
            email,
            name: nombre,
            role: rolRaw,
            companyId,
          },
        })
      )
    } catch (e) {
      // Roll back the auth user so we don't leave an orphan.
      await supabase.auth.admin.deleteUser(supabaseId).catch(anotarFallo('admin:user.create'))
      throw e
    }

    await supabase.auth.admin.updateUserById(supabaseId, {
      app_metadata: {
        role: rolRaw,
        dbUserId: dbUser.id,
        companyId,
      },
    })

    revalidatePath('/admin/empleados')
    return { success: true }
  } catch (e) {
    console.error('[admin] crearEmpleado error:', e)
    return { error: 'Ocurrió un error inesperado. Intenta de nuevo.' }
  }
}

/** Delete an EMPLEADO from Supabase auth and the DB. */
export async function eliminarEmpleado(
  _prev: AdminActionState,
  formData: FormData
): Promise<AdminActionState> {
  try {
    // Gestión de equipo: solo admin pleno.
    const user = await requireAdminUser('empleados')
    if (!user) return { error: 'No autorizado.' }

    const empleadoId = String(formData.get('empleadoId') ?? '')
    const empleado = await sinEmpresa(
      'eliminarEmpleado: buscar al miembro del equipo por id (superadmin puede ver cualquiera)',
      (tx) => tx.user.findUnique({ where: { id: empleadoId } })
    )
    // El equipo ahora puede tener cualquier rol invitable (no solo EMPLEADO).
    // SUPERADMIN y CLIENTE siguen fuera del alcance de esta acción.
    if (!empleado || !INVITABLE_ROLES.includes(empleado.role)) {
      return { error: 'Miembro del equipo no encontrado.' }
    }
    if (empleado.id === user.metadata.dbUserId) {
      return { error: 'No puedes eliminar tu propia cuenta.' }
    }
    if (
      user.metadata.role !== 'SUPERADMIN' &&
      empleado.companyId !== user.metadata.companyId
    ) {
      return { error: 'No autorizado.' }
    }
    const companyId = empleado.companyId
    if (!companyId) return { error: 'Miembro del equipo sin empresa.' }

    // Los datos de verificación de identidad que el proveedor tenga de esta persona se borran ANTES de eliminarla.
    const bloqueoIdentidad = await bloqueoPorIdentidadPendiente(empleado.id)
    if (bloqueoIdentidad) return { error: bloqueoIdentidad }

    const supabase = createAdminClient()
    const { error: delError } = await supabase.auth.admin.deleteUser(
      empleado.supabaseId
    )
    if (delError) {
      console.error('[admin] eliminarEmpleado supabase error:', delError)
    }

    await conEmpresa(companyId, (tx) => tx.user.delete({ where: { id: empleado.id } }))

    revalidatePath('/admin/empleados')
    return { success: true }
  } catch (e) {
    console.error('[admin] eliminarEmpleado error:', e)
    return { error: 'Ocurrió un error inesperado. Intenta de nuevo.' }
  }
}

/**
 * Solicitar nueva evidencia: mantiene PENDIENTE_PAGO → RECHAZADA
 * pero con mensaje específico solicitando reenvío del comprobante.
 */
export async function solicitarNuevaEvidencia(
  _prev: AdminActionState,
  formData: FormData
): Promise<AdminActionState> {
  const user = await requireSection('pagos', 'solicitar_evidencia')
  if (!user) return { error: 'No autorizado.' }

  const membershipId = String(formData.get('membershipId') ?? '')
  const motivo = String(formData.get('motivo') ?? '').trim()
  const meta = await getRequestMeta()

  if (!motivo) return { error: 'Indica el motivo de la solicitud.' }

  const membership = await assertOwnership(membershipId, user)
  if (!membership) return { error: 'Membresía no encontrada.' }
  if (membership.estado !== 'PENDIENTE_PAGO') {
    return { error: 'Solo se puede solicitar nueva evidencia cuando hay un comprobante pendiente.' }
  }

  try {
    await conEmpresa(membership.cliente.companyId, async (tx) => {
      await tx.membership.update({
        where: { id: membership.id },
        data: { estado: 'RECHAZADA', rechazadoReason: motivo, comprobanteUrl: null },
      })

      await tx.auditLog.create({
        data: {
          companyId: membership.cliente.companyId,
          userId: user.metadata.dbUserId ?? null,
          accion: 'PAGO_RECHAZADO',
          entidadTipo: 'Membership',
          entidadId: membership.id,
          payload: { motivo, tipo: 'solicitud_nueva_evidencia', clienteId: membership.clienteId },
          ...meta,
        },
      })
    })

    const clienteUser = await conEmpresa(membership.cliente.companyId, (tx) =>
      tx.user.findUnique({
        where: { supabaseId: membership.cliente.supabaseId },
        select: { id: true },
      })
    )
    if (clienteUser) {
      await crearNotificacion({
        userId: clienteUser.id,
        tipo: 'PAGO_RECHAZADO',
        titulo: 'Se requiere una nueva evidencia',
        mensaje: `El equipo revisó tu comprobante y necesita una imagen más clara. Motivo: ${motivo}. Por favor sube un nuevo comprobante.`,
        href: '/cliente/membresia',
      })
    }

    revalidatePath('/admin/pagos')
    revalidatePath(`/admin/clientes/${membership.clienteId}`)
    return { success: true }
  } catch (e) {
    console.error('[admin-evidence]', e)
    return { error: 'Ocurrió un error. Intenta de nuevo.' }
  }
}

/**
 * Guardar nota interna sobre una membresía (solo visible para admins).
 * XSS protection: adminNota is auto-escaped by React JSX when rendered.
 * No additional sanitization needed if not rendered as .innerHTML.
 */
export async function guardarNotaInterna(
  _prev: AdminActionState,
  formData: FormData
): Promise<AdminActionState> {
  const user = await requireSection('clientes', 'nota_crear')
  if (!user) return { error: 'No autorizado.' }

  const membershipId = String(formData.get('membershipId') ?? '')
  const nota = String(formData.get('nota') ?? '').trim()

  const membership = await assertOwnership(membershipId, user)
  if (!membership) return { error: 'Membresía no encontrada.' }

  const meta = await getRequestMeta()
  try {
    await conEmpresa(membership.cliente.companyId, async (tx) => {
      await tx.membership.update({
        where: { id: membership.id },
        data: { adminNota: nota || null },
      })
      await tx.auditLog.create({
        data: {
          companyId: membership.cliente.companyId,
          userId: user.metadata.dbUserId ?? null,
          accion: 'NOTA_INTERNA',
          entidadTipo: 'Membership',
          entidadId: membership.id,
          payload: { nota: nota || null },
          ...meta,
        },
      })
    })

    revalidatePath('/admin/pagos')
    revalidatePath(`/admin/clientes/${membership.clienteId}`)
    return { success: true }
  } catch (e) {
    console.error('[admin-notes]', e)
    return { error: 'Ocurrió un error. Intenta de nuevo.' }
  }
}

/**
 * O-13: guarda la configuración del beneficio de bienvenida de la empresa.
 * Config de precios → solo admin PLENO de una empresa (no roles acotados,
 * no superadmin sin empresa).
 */
export async function guardarBienvenida(
  _prev: AdminActionState,
  formData: FormData
): Promise<AdminActionState> {
  try {
    const user = await requireAdminUser('planes')
    if (!user) return { error: 'No autorizado.' }
    const companyId = await resolveCompanyId(user, formData)
    if (!companyId) return { error: 'Esta configuración es por empresa.' }

    const activa = formData.get('activa') === 'on'
    const tipo = String(formData.get('tipo') ?? 'PORCENTAJE')
    const valorRaw = String(formData.get('valor') ?? '').trim()
    const valor = valorRaw ? Number(valorRaw) : null

    if (!['PORCENTAJE', 'MONTO'].includes(tipo)) {
      return { error: 'Tipo de beneficio no válido.' }
    }
    if (activa) {
      if (valor == null || !Number.isFinite(valor) || valor <= 0) {
        return { error: 'Indica un valor mayor que 0 para activar el beneficio.' }
      }
      if (tipo === 'PORCENTAJE' && valor > 100) {
        return { error: 'El porcentaje no puede superar 100.' }
      }
    }

    await conEmpresa(companyId, (tx) =>
      tx.company.update({
        where: { id: companyId },
        data: {
          bienvenidaActiva: activa,
          bienvenidaTipo: tipo,
          bienvenidaValor: valor,
        },
      })
    )

    revalidatePath('/admin/planes')
    revalidatePath('/cliente/planes')
    return { success: true }
  } catch (e) {
    console.error('[admin] guardarBienvenida error:', e)
    return { error: 'Ocurrió un error inesperado. Intenta de nuevo.' }
  }
}
