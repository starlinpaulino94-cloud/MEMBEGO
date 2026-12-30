/**
 * EL CICLO DE VIDA DE UN INTENTO DE PAGO EN PASARELA.
 *
 * Un `PagoIntento` es el registro de que alguien fue enviado a pagar. Existe
 * porque en una pasarela con redirección el cobro ocurre FUERA de nuestro
 * servidor: el cliente se va a la pantalla de CardNET y vuelve después. Sin una
 * fila creada ANTES de irse, cuando vuelve no hay forma de saber qué estaba
 * pagando ni por cuánto — y "por cuánto" no se puede leer del retorno, porque
 * ese dato viaja por el navegador del cliente y es manipulable.
 *
 * DOS GARANTÍAS QUE ESTE MÓDULO SOSTIENE:
 *
 *  1. IDEMPOTENCIA. El retorno del navegador y el webhook de la pasarela
 *     describen el mismo cobro y pueden llegar los dos, en cualquier orden y
 *     repetidos. `activadoAt` se escribe con un UPDATE condicional
 *     (`activadoAt: null` en el WHERE): quien gana la carrera activa, el resto
 *     no hace nada. Sin eso, un cliente que refresca la página de retorno se
 *     lleva dos membresías por un pago.
 *
 *  2. LA APROBACIÓN LA DECIDE EL SERVIDOR. `confirmarIntento` no acepta un
 *     "aprobado" de quien lo llama: recibe el resultado ya verificado
 *     server-to-server contra la pasarela. La ruta de retorno solo aporta el
 *     identificador de sesión.
 */

import { conEmpresa, sinEmpresa } from '@/lib/tenant'
import { anotarFallo } from '@/lib/prisma-errors'
import { activarCompraPromocion } from '@/modules/pagos/activacionCompra'
import { activarMembresia } from '@/modules/pagos/activacion'
import type { PaymentProviderKind } from '@/lib/payments'
import type { CanalDeCobro } from '@/modules/pagos/comprobante-tarjeta'
import { asegurarVentaDelIntento } from '@/modules/pagos/venta-tarjeta'
import { RECLAMO_PERDIDO, extenderMembresiaCobrada } from '@/modules/pagos/renovacion-extension'
import { aplicarCambioDePlanCobrado } from '@/modules/pagos/cambio-plan-cobrado'
import { CAMBIO_DE_PLAN_PAGADO, entregaRequierePersona } from '@/modules/observabilidad/conciliacion-entrega'

export type EstadoIntento = 'CREADO' | 'REDIRIGIDO' | 'APROBADO' | 'RECHAZADO' | 'EXPIRADO' | 'ERROR'

export interface CrearIntentoInput {
  companyId: string
  clienteId: string | null
  proveedor: PaymentProviderKind
  /** Uno de los dos, según qué se esté pagando. */
  compraId?: string | null
  membershipId?: string | null
  /** Solo en el cobro de un cambio de plan: el plan que se paga (lo entrega `entregarProducto`). */
  planDestinoId?: string | null
  monto: number
  moneda?: string
  ipAddress?: string | null
  userAgent?: string | null
  /** Por dónde entra el cobro: lo dice el comprobante. */
  canal?: CanalDeCobro | null
  /**
   * `UniqueID` con el que se le pide el cobro a CardNET. Con él se puede preguntar
   * después por ESTE cobro si la respuesta no llega (`cobroWebDudoso.ts`).
   */
  cardnetUniqueId?: string | null
  /** Identificador de conciliación enviado en `Purchase3DS` (`IntegratorTxId`, v1.9 §8.3). */
  integratorTxId?: string | null
  /** Trazabilidad de la tarjeta usada (v1.9 §7.2.1). Nunca PAN ni CVV. */
  tarjeta?: { marca?: string | null; bin?: string | null; ultimos4?: string | null } | null
}

function sanearBin(bin: string | null | undefined): string | null {
  const v = (bin ?? '').trim()
  return /^\d{6,8}$/.test(v) ? v : null
}

function sanearUltimos4(u4: string | null | undefined): string | null {
  const v = (u4 ?? '').trim()
  return /^\d{4}$/.test(v) ? v : null
}

function sanearMarca(marca: string | null | undefined): string | null {
  const v = (marca ?? '').trim().slice(0, 32)
  return v || null
}

/**
 * Registra el intento ANTES de mandar al cliente a la pasarela.
 *
 * El monto se guarda aquí, tomado de nuestra base de datos, y es el que vale
 * para conciliar. Lo que la pasarela reporte se compara contra este número; no
 * se sustituye por él.
 */
export async function crearIntento(input: CrearIntentoInput) {
  if (!input.compraId && !input.membershipId) {
    throw new Error('Un intento de pago tiene que apuntar a una compra o a una membresía.')
  }
  return conEmpresa(input.companyId, (tx) =>
    tx.pagoIntento.create({
      data: {
        companyId: input.companyId,
        clienteId: input.clienteId ?? null,
        proveedor: input.proveedor,
        compraId: input.compraId ?? null,
        membershipId: input.membershipId ?? null,
        planDestinoId: input.planDestinoId ?? null,
        monto: input.monto,
        moneda: input.moneda ?? 'DOP',
        estado: 'CREADO',
        ipAddress: input.ipAddress ?? null,
        userAgent: input.userAgent ?? null,
        canal: input.canal ?? null,
        cardnetUniqueId: input.cardnetUniqueId ?? null,
        integratorTxId: input.integratorTxId ?? null,
        tarjetaMarca: sanearMarca(input.tarjeta?.marca),
        tarjetaBin: sanearBin(input.tarjeta?.bin),
        tarjetaUltimos4: sanearUltimos4(input.tarjeta?.ultimos4),
      },
    })
  )
}

/** Marca que el cliente ya fue enviado a la pasarela y con qué sesión. */
export async function marcarRedirigido(
  intentoId: string,
  referenciaExterna: string,
  companyId: string
) {
  await conEmpresa(companyId, (tx) =>
    tx.pagoIntento.update({
      where: { id: intentoId },
      data: { estado: 'REDIRIGIDO', referenciaExterna },
    })
  ).catch(anotarFallo('pagos:marcarRedirigido', { intentoId }))
}

/** Busca el intento por la referencia que devuelve la pasarela. */
export async function buscarIntentoPorReferencia(referenciaExterna: string) {
  return sinEmpresa(
    'pagos: webhook/callback de la pasarela localiza el intento por referencia de cualquier empresa',
    (tx) =>
      tx.pagoIntento.findFirst({
        where: { referenciaExterna },
        orderBy: { createdAt: 'desc' },
      })
  ).catch(anotarFallo('pagos:buscarIntentoPorReferencia'))
}

export interface ResultadoVerificado {
  aprobada: boolean
  autorizacion: string | null
  motivo: string | null
  /** Payload tal cual lo devolvió la pasarela. Evidencia ante disputas. */
  crudo: unknown
  /** Monto que la pasarela dice haber cobrado, si lo reporta. */
  montoCobrado?: number | null
  /** Identificador de compra en CardNET (v1.9 §11.5). */
  cardnetPurchaseId?: string | null
  /** Identificador de transacción en CardNET (v1.9 §11.7). */
  cardnetTransactionId?: string | null
  /** Trazabilidad de la tarjeta usada (v1.9 §7.2.1). Nunca PAN ni CVV. */
  tarjeta?: { marca?: string | null; bin?: string | null; ultimos4?: string | null } | null
  /** Resultado de autenticación 3D Secure (v1.9 §11.11). */
  threeDS?: { status?: string | null; eci?: string | null; route?: string | null } | null
}

export type EntregaEstado = 'COMPLETADA' | 'PENDIENTE' | 'FALLIDA'

export type ConfirmacionResultado =
  | { ok: true; estado: 'APROBADO'; yaEstaba: boolean; entrega: EntregaEstado; compraId: string | null; membershipId: string | null }
  | { ok: false; estado: 'RECHAZADO' | 'ERROR'; motivo: string }

const FULFILLMENT_CLAIM_STALE_MS = 60_000

async function resultadoIntentoActual(
  intentoId: string,
  companyId: string,
  fallback: { compraId: string | null; membershipId: string | null },
  motivo: string
): Promise<ConfirmacionResultado> {
  const actual = await conEmpresa(companyId, (tx) =>
    tx.pagoIntento.findUnique({
      where: { id: intentoId },
      select: {
        estado: true,
        motivoRechazo: true,
        fulfillmentEstado: true,
        compraId: true,
        membershipId: true,
      },
    })
  ).catch(() => null)

  if (actual?.estado === 'APROBADO') {
    // Una repetición (webhook + retorno del navegador, un reintento) encuentra el cobro ya entregado: si su venta
    // faltó la primera vez, se escribe ahora. Idempotente por `pagoIntentoId`.
    if (actual.fulfillmentEstado === 'COMPLETADA') await asegurarVentaDelIntento(intentoId)
    return {
      ok: true,
      estado: 'APROBADO',
      yaEstaba: true,
      entrega: actual.fulfillmentEstado === 'COMPLETADA'
        ? 'COMPLETADA'
        : actual.fulfillmentEstado === 'FALLIDA'
          ? 'FALLIDA'
          : 'PENDIENTE',
      compraId: actual.compraId ?? fallback.compraId,
      membershipId: actual.membershipId ?? fallback.membershipId,
    }
  }

  return {
    ok: false,
    estado: actual?.estado === 'RECHAZADO' ? 'RECHAZADO' : 'ERROR',
    motivo: actual?.motivoRechazo ?? motivo,
  }
}

type IntentoEntregable = {
  id: string
  companyId: string
  compraId: string | null
  membershipId: string | null
  ipAddress: string | null
  userAgent: string | null
  /** Por dónde entró el cobro. Una renovación automática se entrega extendiendo, no activando. */
  canal: string | null
  /** Solo en el cobro de un cambio de plan: el plan pagado. Un cambio de plan se entrega aplicándolo, no activando. */
  planDestinoId: string | null
}

/** ¿La membresía de este cobro es un cambio de plan pedido por el cliente (que la pasarela no sabe aplicar)? */
async function esCambioDePlanPagado(intento: IntentoEntregable): Promise<boolean> {
  if (!intento.membershipId) return false
  const membership = await conEmpresa(intento.companyId, (tx) =>
    tx.membership.findUnique({
      where: { id: intento.membershipId as string },
      select: { estado: true, planIdSolicitado: true },
    })
  ).catch(() => null)
  return entregaRequierePersona({ canal: intento.canal, planDestinoId: intento.planDestinoId, membership })
}

/**
 * Ejecuta la ENTREGA del producto (activación de compra o membresía).
 *
 * Separada del reclamo del cobro para poder reintentarse: `confirmarIntento`
 * la llama tras ganar el candado de `activadoAt`, y `reintentarEntrega` la
 * llama tras ganar el reclamo FALLIDA→PENDIENTE. Nunca recobra.
 */
async function entregarProducto(
  intento: IntentoEntregable,
  claimAt: Date
): Promise<{ completada: boolean; error?: string }> {
  const meta = { ipAddress: intento.ipAddress, userAgent: intento.userAgent }
  const fulfillmentClaim = { intentoId: intento.id, claimAt }

  // userId null a propósito: no lo activó ningún administrador, lo activó el
  // cobro. La bitácora lo registra como activación automática.
  if (intento.compraId) {
    const res = await activarCompraPromocion(intento.compraId, null, meta, {
      motivo: `Pago aprobado por pasarela (intento ${intento.id})`,
      fulfillmentClaim,
    })
    if (!res.ok) return { completada: false, error: res.error }
    return { completada: true }
  }
  if (intento.membershipId) {
    // Una renovación automática no «activa»: la membresía ya está ACTIVA y lo que falta es extenderla. `activarMembresia`
    // la rechazaría («ya está activa») en cada reintento y el cobro quedaría fallando para siempre.
    if (intento.canal === 'RENOVACION_AUTOMATICA') {
      try {
        const ext = await extenderMembresiaCobrada({ companyId: intento.companyId, intentoId: intento.id, claimAt })
        return ext.ok ? { completada: true } : { completada: false, error: ext.error }
      } catch (error) {
        if (error instanceof Error && error.message === RECLAMO_PERDIDO) {
          return { completada: false, error: 'FULFILLMENT_CLAIM_LOST' }
        }
        anotarFallo('pagos:entrega:renovacion', { intentoId: intento.id })(error)
        return { completada: false, error: 'La extensión de la renovación falló.' }
      }
    }
    // Un cambio de plan pagado se entrega aplicando el plan que se pagó: la membresía ya está ACTIVA, `activarMembresia` la
    // rechazaría. Si no se puede aplicar solo (el cliente cambió su pedido después de pagar), queda para una persona.
    if (intento.planDestinoId) {
      try {
        const cambio = await aplicarCambioDePlanCobrado({ companyId: intento.companyId, intentoId: intento.id, claimAt })
        return cambio.ok ? { completada: true } : { completada: false, error: cambio.error }
      } catch (error) {
        if (error instanceof Error && error.message === RECLAMO_PERDIDO) {
          return { completada: false, error: 'FULFILLMENT_CLAIM_LOST' }
        }
        anotarFallo('pagos:entrega:cambio-plan', { intentoId: intento.id })(error)
        return { completada: false, error: 'El cambio de plan no se pudo aplicar.' }
      }
    }
    let res
    try {
      res = await activarMembresia(intento.membershipId, null, meta, fulfillmentClaim)
    } catch (error) {
      if (error instanceof Error && error.message === 'FULFILLMENT_CLAIM_LOST') {
        return { completada: false, error: 'FULFILLMENT_CLAIM_LOST' }
      }
      throw error
    }
    if (!res.ok) {
      // «Ya está activa» no es un fallo cualquiera cuando la membresía pide un cambio de plan ya pagado: hay que decir qué hacer.
      if (await esCambioDePlanPagado(intento)) return { completada: false, error: CAMBIO_DE_PLAN_PAGADO }
      return { completada: false, error: res.error }
    }
    return { completada: true }
  }
  return { completada: false, error: 'Intento sin producto asociado.' }
}

export async function marcarEntrega(
  companyId: string,
  intentoId: string,
  completada: boolean,
  error?: string,
  claimAt?: Date
): Promise<void> {
  const data = completada
    ? { fulfillmentEstado: 'COMPLETADA', fulfillmentAt: new Date(), fulfillmentError: null }
    : { fulfillmentEstado: 'FALLIDA', fulfillmentError: error ?? 'La entrega falló.' }
  await conEmpresa(companyId, async (tx) => {
    if (claimAt) {
      await tx.pagoIntento.updateMany({
        where: { id: intentoId, estado: 'APROBADO', fulfillmentEstado: 'PROCESANDO', updatedAt: claimAt },
        data,
      })
      return
    }
    await tx.pagoIntento.update({ where: { id: intentoId }, data })
  }).catch(anotarFallo('pagos:marcarEntrega', { intentoId }))
}

/**
 * Cierra el intento con un resultado YA VERIFICADO contra la pasarela y, si fue
 * aprobado, activa el producto exactamente una vez.
 *
 * `yaEstaba: true` significa que otra llamada (el webhook, o el mismo cliente
 * recargando) ya lo activó. No es un error: es la idempotencia funcionando, y
 * la pantalla debe mostrar lo mismo que la primera vez.
 */
export async function confirmarIntento(
  intentoId: string,
  resultado: ResultadoVerificado
): Promise<ConfirmacionResultado> {
  const intento = await sinEmpresa(
    'pagos: localizar intento por id al confirmar (puede llegar de webhook o retorno, cualquier empresa)',
    (tx) => tx.pagoIntento.findUnique({ where: { id: intentoId } })
  )
  if (!intento) return { ok: false, estado: 'ERROR', motivo: 'Intento de pago no encontrado.' }

  if (!resultado.aprobada) {
    const rechazo = await conEmpresa(intento.companyId, (tx) =>
      tx.pagoIntento.updateMany({
        where: { id: intentoId, activadoAt: null, estado: { in: ['CREADO', 'REDIRIGIDO'] } },
        data: {
          estado: 'RECHAZADO',
          motivoRechazo: resultado.motivo ?? 'La pasarela rechazó la transacción.',
          respuesta: (resultado.crudo ?? null) as never,
          ...(resultado.cardnetPurchaseId ? { cardnetPurchaseId: resultado.cardnetPurchaseId } : {}),
          ...(resultado.cardnetTransactionId ? { cardnetTransactionId: resultado.cardnetTransactionId } : {}),
          ...(resultado.threeDS
            ? {
                threeDsEstado: resultado.threeDS.status ?? null,
                threeDsEci: resultado.threeDS.eci ?? null,
                threeDsRuta: resultado.threeDS.route ?? null,
              }
            : {}),
        },
      })
    ).catch(anotarFallo('pagos:confirmarIntento:rechazo', { intentoId }))
    if (rechazo?.count === 1) {
      return {
        ok: false,
        estado: 'RECHAZADO',
        motivo: resultado.motivo ?? 'La pasarela rechazó la transacción.',
      }
    }
    return resultadoIntentoActual(
      intentoId,
      intento.companyId,
      intento,
      'El intento ya no está pendiente de confirmación.'
    )
  }

  // El monto se compara, no se confía. Si la pasarela reporta menos de lo que
  // pedimos, esto NO activa: se marca ERROR para que un humano lo mire. Un
  // cobro por debajo del precio es exactamente lo que produce un ataque de
  // manipulación de monto, y activar en ese caso regala producto.
  const esperado = Number(intento.monto)
  if (
    resultado.montoCobrado != null &&
    Math.abs(resultado.montoCobrado - esperado) > 0.01
  ) {
    const motivo = `El monto cobrado (${resultado.montoCobrado}) no coincide con el esperado (${esperado}).`
    const discrepancia = await conEmpresa(intento.companyId, (tx) =>
      tx.pagoIntento.updateMany({
        where: { id: intentoId, activadoAt: null, estado: { in: ['CREADO', 'REDIRIGIDO'] } },
        data: { estado: 'ERROR', motivoRechazo: motivo, respuesta: (resultado.crudo ?? null) as never },
      })
    ).catch(anotarFallo('pagos:confirmarIntento:montoDistinto', { intentoId }))
    if (discrepancia?.count === 1) return { ok: false, estado: 'ERROR', motivo }
    return resultadoIntentoActual(intentoId, intento.companyId, intento, 'El intento ya no está pendiente de confirmación.')
  }

  // ── El candado del COBRO ──────────────────────────────────────────────
  const claimAt = new Date()
  const marca = await conEmpresa(intento.companyId, (tx) =>
    tx.pagoIntento.updateMany({
      where: { id: intentoId, activadoAt: null, estado: { in: ['CREADO', 'REDIRIGIDO'] } },
      data: {
        estado: 'APROBADO',
        updatedAt: claimAt,
        activadoAt: new Date(),
        fulfillmentEstado: 'PROCESANDO',
        fulfillmentIntentos: { increment: 1 },
        autorizacion: resultado.autorizacion,
        respuesta: (resultado.crudo ?? null) as never,
        ...(resultado.cardnetPurchaseId ? { cardnetPurchaseId: resultado.cardnetPurchaseId } : {}),
        ...(resultado.cardnetTransactionId ? { cardnetTransactionId: resultado.cardnetTransactionId } : {}),
        ...(resultado.tarjeta?.marca ? { tarjetaMarca: sanearMarca(resultado.tarjeta.marca) } : {}),
        ...(resultado.tarjeta?.bin ? { tarjetaBin: sanearBin(resultado.tarjeta.bin) } : {}),
        ...(resultado.tarjeta?.ultimos4 ? { tarjetaUltimos4: sanearUltimos4(resultado.tarjeta.ultimos4) } : {}),
        ...(resultado.threeDS
          ? {
              threeDsEstado: resultado.threeDS.status ?? null,
              threeDsEci: resultado.threeDS.eci ?? null,
              threeDsRuta: resultado.threeDS.route ?? null,
            }
          : {}),
      },
    })
  )

  if (marca.count === 0) {
    return resultadoIntentoActual(intentoId, intento.companyId, intento, 'El intento ya no está pendiente de confirmación.')
  }

  const entrega = await entregarProducto(intento, claimAt)
  if (entrega.error === 'FULFILLMENT_CLAIM_LOST') {
    return resultadoIntentoActual(intentoId, intento.companyId, intento, 'La entrega ya fue reclamada por otro proceso.')
  }
  await marcarEntrega(intento.companyId, intentoId, entrega.completada, entrega.error, claimAt)
  // El cobro quedó entregado: ahora sí, su venta en el libro (ticket + comprobante). Nunca lanza ni detiene nada.
  if (entrega.completada) await asegurarVentaDelIntento(intentoId)

  return {
    ok: true,
    estado: 'APROBADO',
    yaEstaba: false,
    entrega: entrega.completada ? 'COMPLETADA' : 'FALLIDA',
    compraId: intento.compraId,
    membershipId: intento.membershipId,
  }
}

const estadoEntregaActual = (estado: string): EntregaEstado =>
  estado === 'COMPLETADA' ? 'COMPLETADA' : estado === 'FALLIDA' ? 'FALLIDA' : 'PENDIENTE'

export async function reintentarEntrega(
  intentoId: string
): Promise<{ ok: boolean; entrega: EntregaEstado; error?: string }> {
  const intento = await sinEmpresa(
    'pagos: localizar intento al reintentar entrega (operación de conciliación)',
    (tx) =>
      tx.pagoIntento.findUnique({
        where: { id: intentoId },
        select: {
          id: true,
          companyId: true,
          compraId: true,
          membershipId: true,
          ipAddress: true,
          userAgent: true,
          canal: true,
          planDestinoId: true,
          estado: true,
          fulfillmentEstado: true,
          updatedAt: true,
          membership: { select: { estado: true, planIdSolicitado: true } },
        },
      })
  )
  if (!intento) return { ok: false, entrega: 'PENDIENTE', error: 'Intento no encontrado.' }
  if (intento.estado !== 'APROBADO' || intento.fulfillmentEstado === 'COMPLETADA') {
    if (intento.estado === 'APROBADO') await asegurarVentaDelIntento(intentoId)
    return { ok: true, entrega: estadoEntregaActual(intento.fulfillmentEstado) }
  }
  // Cerrado sin entregar desde la conciliación: una persona decidió que no se entrega. Nada lo reabre solo.
  if (intento.fulfillmentEstado === 'DESCARTADA') {
    return { ok: false, entrega: 'PENDIENTE', error: 'Este cobro se cerró sin entregar desde la conciliación.' }
  }

  // Un cambio de plan que la pasarela no puede aplicar sola lo aplica una persona: reintentarlo toparía con lo mismo.
  if (entregaRequierePersona({ canal: intento.canal, planDestinoId: intento.planDestinoId, membership: intento.membership })) {
    return { ok: false, entrega: estadoEntregaActual(intento.fulfillmentEstado), error: CAMBIO_DE_PLAN_PAGADO }
  }

  const claimAt = new Date()
  const staleBefore = new Date(claimAt.getTime() - FULFILLMENT_CLAIM_STALE_MS)
  const mayRecoverStaleClaim =
    intento.fulfillmentEstado === 'PENDIENTE' || intento.fulfillmentEstado === 'PROCESANDO'
  if (mayRecoverStaleClaim && intento.updatedAt >= staleBefore) {
    return { ok: true, entrega: 'PENDIENTE', error: 'La entrega sigue en proceso.' }
  }
  if (intento.fulfillmentEstado !== 'FALLIDA' && !mayRecoverStaleClaim) {
    return { ok: true, entrega: 'PENDIENTE' }
  }

  const reclamo = await conEmpresa(intento.companyId, (tx) =>
    tx.pagoIntento.updateMany({
      where: {
        id: intentoId,
        estado: 'APROBADO',
        fulfillmentEstado: intento.fulfillmentEstado,
        ...(mayRecoverStaleClaim ? { updatedAt: { lt: staleBefore } } : {}),
      },
      data: {
        fulfillmentEstado: 'PROCESANDO',
        fulfillmentIntentos: { increment: 1 },
        updatedAt: claimAt,
      },
    })
  )
  if (reclamo.count === 0) {
    const actual = await conEmpresa(intento.companyId, (tx) =>
      tx.pagoIntento.findUnique({
        where: { id: intentoId },
        select: { fulfillmentEstado: true },
      })
    ).catch(() => null)
    return { ok: true, entrega: estadoEntregaActual(actual?.fulfillmentEstado ?? 'PENDIENTE') }
  }

  const entrega = await entregarProducto(intento, claimAt)
  if (entrega.error === 'FULFILLMENT_CLAIM_LOST') {
    const actual = await conEmpresa(intento.companyId, (tx) =>
      tx.pagoIntento.findUnique({ where: { id: intentoId }, select: { fulfillmentEstado: true } })
    ).catch(() => null)
    return { ok: true, entrega: estadoEntregaActual(actual?.fulfillmentEstado ?? 'PENDIENTE') }
  }
  await marcarEntrega(intento.companyId, intentoId, entrega.completada, entrega.error, claimAt)
  if (entrega.completada) await asegurarVentaDelIntento(intentoId)
  return {
    ok: entrega.completada,
    entrega: entrega.completada ? 'COMPLETADA' : 'FALLIDA',
    error: entrega.error,
  }
}
