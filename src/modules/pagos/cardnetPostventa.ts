import 'server-only'
import { conEmpresa } from '@/lib/tenant'
import { logErrorBd } from '@/lib/prisma-errors'
import { anularCompraCardnet, devolverCompraCardnet } from '@/lib/payments/cardnet-tokens'
import type { ActorDeConciliacion } from '@/modules/observabilidad/conciliacion-servicio'

/**
 * POSTVENTA CARDNET v1.9 (cap. 9):
 *  · Anulación (`POST /v1/api/purchase/{id}/refund`): antes del cierre, siempre total.
 *  · Devolución (`POST /v1/api/purchase/{id}/refund_settled`): después del cierre, total o parcial.
 *
 * Según decisión de producto: registra la operación financiera en `pago_devoluciones` y
 * asienta en `AuditLog` (`PAGO_CARDNET_ANULADO` / `PAGO_CARDNET_DEVUELTO`), SIN cancelar
 * automáticamente la membresía ni la compra (queda a criterio manual del administrador).
 */

export type ResultadoPostventa =
  | { ok: true; devolucionId: string; cardnetRefundId: string | null; approvalCode: string | null; monto: number; mensaje: string }
  | { ok: false; error: string }

const MIN_MOTIVO = 5

/** Lista las anulaciones/devoluciones registradas para un intento de pago. */
export async function listarDevolucionesDeIntento(companyId: string, intentoId: string) {
  return conEmpresa(companyId, (tx) =>
    tx.pagoDevolucion.findMany({
      where: { companyId, pagoIntentoId: intentoId },
      select: {
        id: true,
        tipo: true,
        cardnetRefundId: true,
        monto: true,
        estado: true,
        approvalCode: true,
        motivo: true,
        ejecutadoPorId: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    })
  )
}

/** Anula una compra de CardNET antes del cierre (`refund`, v1.9 §9.2). Siempre por el total. */
export async function anularCobroCardnet(input: {
  companyId: string
  intentoId: string
  motivo: string
  actor: ActorDeConciliacion
}): Promise<ResultadoPostventa> {
  const motivo = input.motivo.trim()
  if (motivo.length < MIN_MOTIVO) {
    return { ok: false, error: `Describe el motivo de la anulación (mínimo ${MIN_MOTIVO} caracteres).` }
  }

  const intento = await conEmpresa(input.companyId, (tx) =>
    tx.pagoIntento.findFirst({
      where: { id: input.intentoId, companyId: input.companyId },
      select: {
        id: true,
        proveedor: true,
        estado: true,
        monto: true,
        cardnetPurchaseId: true,
        devoluciones: { select: { id: true, tipo: true, estado: true } },
      },
    })
  )
  if (!intento) return { ok: false, error: 'Cobro no encontrado.' }
  if (intento.proveedor !== 'CARDNET') return { ok: false, error: 'Solo aplica a cobros con CardNET.' }
  if (intento.estado !== 'APROBADO') return { ok: false, error: 'Solo se puede anular un cobro aprobado.' }
  if (!intento.cardnetPurchaseId) {
    return { ok: false, error: 'Este cobro no tiene PurchaseId registrado para anular en CardNET.' }
  }
  if (intento.devoluciones.some((d) => d.tipo === 'ANULACION' && d.estado === 'APROBADO')) {
    return { ok: false, error: 'Este cobro ya fue anulado.' }
  }
  if (intento.devoluciones.some((d) => d.tipo === 'DEVOLUCION' && d.estado === 'APROBADO')) {
    return { ok: false, error: 'Este cobro ya tiene devoluciones aplicadas; usa devolución parcial por el saldo.' }
  }

  const monto = Number(intento.monto)
  const registro = await conEmpresa(input.companyId, (tx) =>
    tx.pagoDevolucion.create({
      data: {
        companyId: input.companyId,
        pagoIntentoId: intento.id,
        tipo: 'ANULACION',
        monto,
        estado: 'PENDIENTE',
        motivo: motivo.slice(0, 500),
        ejecutadoPorId: input.actor.userId,
      },
      select: { id: true },
    })
  )

  let res
  try {
    res = await anularCompraCardnet(intento.cardnetPurchaseId)
  } catch (e) {
    logErrorBd('pagos:cardnet:anular', e, { intentoId: intento.id })
    await conEmpresa(input.companyId, (tx) =>
      tx.pagoDevolucion.update({
        where: { id: registro.id },
        data: { estado: 'ERROR', respuesta: { _error: 'Excepción al contactar CardNET' } as never },
      })
    ).catch(() => undefined)
    return { ok: false, error: 'No se pudo contactar a CardNET para anular. Verifica el estado en el portal antes de reintentar.' }
  }

  const ultima = res.devoluciones[res.devoluciones.length - 1] ?? null
  const estadoTxOk = !res.estadoTx || res.estadoTx.toLowerCase() === 'rejected'
  const ok = res.ok && estadoTxOk
  const estadoFinal = ok ? 'APROBADO' : res.status >= 500 || res.status === 0 ? 'ERROR' : 'RECHAZADO'

  await conEmpresa(input.companyId, async (tx) => {
    await tx.pagoDevolucion.update({
      where: { id: registro.id },
      data: {
        estado: estadoFinal,
        cardnetRefundId: ultima?.refundId ?? null,
        approvalCode: ultima?.approvalCode ?? null,
        respuesta: res.crudo as never,
      },
    })
    if (ok) {
      await tx.auditLog.create({
        data: {
          companyId: input.companyId,
          userId: input.actor.userId,
          accion: 'PAGO_CARDNET_ANULADO',
          entidadTipo: 'PagoIntento',
          entidadId: intento.id,
          payload: {
            devolucionId: registro.id,
            cardnetPurchaseId: intento.cardnetPurchaseId,
            cardnetRefundId: ultima?.refundId ?? null,
            approvalCode: ultima?.approvalCode ?? null,
            monto,
            motivo: motivo.slice(0, 500),
          },
          ipAddress: input.actor.ipAddress ?? null,
          userAgent: input.actor.userAgent ?? null,
        },
      })
    }
  })

  if (!ok) {
    const detalle = res.errores[0]?.mensaje || 'CardNET no pudo anular la compra.'
    return { ok: false, error: detalle }
  }

  return {
    ok: true,
    devolucionId: registro.id,
    cardnetRefundId: ultima?.refundId ?? null,
    approvalCode: ultima?.approvalCode ?? null,
    monto,
    mensaje: 'Compra anulada en CardNET. Recuerda actualizar la membresía o compra manualmente si corresponde.',
  }
}

/**
 * Devuelve total o parcialmente una compra ya cerrada (`refund_settled`, v1.9 §9.3).
 * Valida en servidor que la suma de devoluciones no supere el monto original (§9.4).
 */
export async function devolverCobroCardnet(input: {
  companyId: string
  intentoId: string
  montoPesos?: number | null
  motivo: string
  actor: ActorDeConciliacion
}): Promise<ResultadoPostventa> {
  const motivo = input.motivo.trim()
  if (motivo.length < MIN_MOTIVO) {
    return { ok: false, error: `Describe el motivo de la devolución (mínimo ${MIN_MOTIVO} caracteres).` }
  }

  const intento = await conEmpresa(input.companyId, (tx) =>
    tx.pagoIntento.findFirst({
      where: { id: input.intentoId, companyId: input.companyId },
      select: {
        id: true,
        proveedor: true,
        estado: true,
        monto: true,
        cardnetPurchaseId: true,
        devoluciones: { select: { id: true, tipo: true, estado: true, monto: true, cardnetRefundId: true } },
      },
    })
  )
  if (!intento) return { ok: false, error: 'Cobro no encontrado.' }
  if (intento.proveedor !== 'CARDNET') return { ok: false, error: 'Solo aplica a cobros con CardNET.' }
  if (intento.estado !== 'APROBADO') return { ok: false, error: 'Solo se puede devolver un cobro aprobado.' }
  if (!intento.cardnetPurchaseId) {
    return { ok: false, error: 'Este cobro no tiene PurchaseId registrado para devolver en CardNET.' }
  }
  if (intento.devoluciones.some((d) => d.tipo === 'ANULACION' && d.estado === 'APROBADO')) {
    return { ok: false, error: 'Este cobro ya fue anulado.' }
  }

  const montoOriginal = Number(intento.monto)
  const devueltoPrevio = intento.devoluciones
    .filter((d) => d.tipo === 'DEVOLUCION' && d.estado === 'APROBADO')
    .reduce((acc, d) => acc + Number(d.monto), 0)
  const disponible = Math.round((montoOriginal - devueltoPrevio) * 100) / 100
  if (disponible <= 0) {
    return { ok: false, error: 'El monto total de esta compra ya fue devuelto.' }
  }

  const montoSolicitado =
    input.montoPesos != null ? Math.round(Number(input.montoPesos) * 100) / 100 : disponible
  if (!Number.isFinite(montoSolicitado) || montoSolicitado <= 0) {
    return { ok: false, error: 'El monto a devolver debe ser mayor que cero.' }
  }
  if (montoSolicitado > disponible + 0.001) {
    return {
      ok: false,
      error: `El monto (${montoSolicitado.toFixed(2)}) supera el saldo disponible para devolver (${disponible.toFixed(2)}).`,
    }
  }

  const idsPrevios = new Set(
    intento.devoluciones.map((d) => d.cardnetRefundId).filter((v): v is string => Boolean(v))
  )

  const registro = await conEmpresa(input.companyId, (tx) =>
    tx.pagoDevolucion.create({
      data: {
        companyId: input.companyId,
        pagoIntentoId: intento.id,
        tipo: 'DEVOLUCION',
        monto: montoSolicitado,
        estado: 'PENDIENTE',
        motivo: motivo.slice(0, 500),
        ejecutadoPorId: input.actor.userId,
      },
      select: { id: true },
    })
  )

  const esParcial = montoSolicitado < montoOriginal - 0.001
  let res
  try {
    res = await devolverCompraCardnet(intento.cardnetPurchaseId, esParcial ? montoSolicitado : undefined)
  } catch (e) {
    logErrorBd('pagos:cardnet:devolver', e, { intentoId: intento.id })
    await conEmpresa(input.companyId, (tx) =>
      tx.pagoDevolucion.update({
        where: { id: registro.id },
        data: { estado: 'ERROR', respuesta: { _error: 'Excepción al contactar CardNET' } as never },
      })
    ).catch(() => undefined)
    return { ok: false, error: 'No se pudo contactar a CardNET para devolver. Verifica el estado en el portal antes de reintentar.' }
  }

  // v1.9 §9.3: un HTTP 200 no basta; verificar la nueva entrada en `RefundList`.
  const nueva =
    res.devoluciones.find((d) => d.refundId && !idsPrevios.has(d.refundId)) ??
    res.devoluciones[res.devoluciones.length - 1] ??
    null
  const entradaAprobada = !nueva?.status || nueva.status.toLowerCase() === 'approved'
  const ok = res.ok && Boolean(nueva) && entradaAprobada
  const estadoFinal = ok ? 'APROBADO' : res.status >= 500 || res.status === 0 ? 'ERROR' : 'RECHAZADO'

  await conEmpresa(input.companyId, async (tx) => {
    await tx.pagoDevolucion.update({
      where: { id: registro.id },
      data: {
        estado: estadoFinal,
        cardnetRefundId: nueva?.refundId ?? null,
        approvalCode: nueva?.approvalCode ?? null,
        respuesta: res.crudo as never,
      },
    })
    if (ok) {
      await tx.auditLog.create({
        data: {
          companyId: input.companyId,
          userId: input.actor.userId,
          accion: 'PAGO_CARDNET_DEVUELTO',
          entidadTipo: 'PagoIntento',
          entidadId: intento.id,
          payload: {
            devolucionId: registro.id,
            cardnetPurchaseId: intento.cardnetPurchaseId,
            cardnetRefundId: nueva?.refundId ?? null,
            approvalCode: nueva?.approvalCode ?? null,
            monto: montoSolicitado,
            esParcial,
            motivo: motivo.slice(0, 500),
          },
          ipAddress: input.actor.ipAddress ?? null,
          userAgent: input.actor.userAgent ?? null,
        },
      })
    }
  })

  if (!ok) {
    const detalle = res.errores[0]?.mensaje || 'CardNET no confirmó la devolución en RefundList.'
    return { ok: false, error: detalle }
  }

  return {
    ok: true,
    devolucionId: registro.id,
    cardnetRefundId: nueva?.refundId ?? null,
    approvalCode: nueva?.approvalCode ?? null,
    monto: montoSolicitado,
    mensaje: 'Devolución registrada en CardNET. Recuerda actualizar la membresía o compra manualmente si corresponde.',
  }
}
