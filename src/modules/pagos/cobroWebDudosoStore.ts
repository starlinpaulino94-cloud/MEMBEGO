import 'server-only'
import type { Prisma } from '@prisma/client'
import { conEmpresa, sinEmpresa } from '@/lib/tenant'
import { logErrorBd } from '@/lib/prisma-errors'
import type { ObjetivoPago } from '@/modules/pagos/cardnet3ds'
import { COBRO_WEB_DUDOSO_DIAS, MOTIVO_COBRO_SIN_RESPUESTA } from '@/modules/pagos/cobroWebPolitica'

/**
 * LECTURAS Y ESCRITURAS de los cobros web en duda. Todo lo que toca la base
 * vive aquí; las decisiones están en `cobroWebDudoso.ts` (y se prueban sin base
 * sustituyendo este archivo).
 *
 * QUÉ ES UN «COBRO WEB CON TOKEN»: un intento de CardNET por el canal `WEB` que
 * lleva `cardnetUniqueId`. El identificador se le pone al crear el intento justo
 * antes de pedir el dinero (`cobrarObjetivoConToken`), así que distingue estos
 * cobros de los demás intentos web y deja fuera los anteriores a este cambio:
 * un intento viejo que quedó abierto no bloquea a nadie de repente.
 */

const DIA_MS = 86_400_000

/** Un intento `CREADO` que ya no puede estar en curso (igual que en la Conciliación de renovaciones). */
export const COBRO_WEB_ABANDONADO_MS = 15 * 60_000

/**
 * Filtro de los cobros web cuyo resultado no se conoce: marcados «incierto», o
 * abiertos (`CREADO`) desde antes de `creadoAntesDe`.
 */
export function filtroCobroWebEnDuda(ahora: Date, creadoAntesDe: Date): Prisma.PagoIntentoWhereInput {
  return {
    proveedor: 'CARDNET',
    canal: 'WEB',
    activadoAt: null,
    cardnetUniqueId: { not: null },
    createdAt: { gte: new Date(ahora.getTime() - COBRO_WEB_DUDOSO_DIAS * DIA_MS) },
    OR: [
      { estado: 'ERROR', respuesta: { path: ['_clasificacion'], equals: 'incierto' } },
      { estado: 'CREADO', createdAt: { lt: creadoAntesDe } },
    ],
  }
}

/**
 * Deja el intento EN DUDA: `ERROR` con su clasificación, que es lo que leen el
 * bloqueo del siguiente cobro, la conciliación y el panel. Solo desde un intento
 * abierto: si otro proceso ya lo cerró (aprobado o rechazado), no se pisa.
 */
export async function marcarCobroWebEnDuda(
  companyId: string,
  intentoId: string,
  crudo: Record<string, unknown> | null
): Promise<boolean> {
  const r = await conEmpresa(companyId, (tx) =>
    tx.pagoIntento.updateMany({
      where: { id: intentoId, activadoAt: null, estado: { in: ['CREADO', 'REDIRIGIDO'] } },
      data: {
        estado: 'ERROR',
        motivoRechazo: MOTIVO_COBRO_SIN_RESPUESTA,
        respuesta: { ...(crudo ?? {}), _clasificacion: 'incierto' } as never,
      },
    })
  ).catch((e) => {
    logErrorBd('pagos:cobro-web:marcar-en-duda', e, { intentoId })
    return { count: 0 }
  })
  return r.count === 1
}

export interface IntentoWebSinCerrar {
  id: string
  estado: string
  createdAt: Date
}

/**
 * El cobro web más reciente de ESTE producto que sigue sin cerrar (en curso o en
 * duda). Si la lectura falla devuelve `'desconocido'`: quien cobra no puede dar
 * por hecho que no hay nada pendiente.
 */
export async function intentoWebSinCerrar(
  objetivo: ObjetivoPago,
  ahora: Date
): Promise<IntentoWebSinCerrar | null | 'desconocido'> {
  if (!objetivo.membershipId && !objetivo.compraId) return null
  return conEmpresa(objetivo.companyId, (tx) =>
    tx.pagoIntento.findFirst({
      where: {
        // `ahora` como corte: cualquier `CREADO` cuenta, por reciente que sea.
        ...filtroCobroWebEnDuda(ahora, new Date(ahora.getTime() + 1)),
        // Del MISMO cliente: el id de un producto ajeno no encuentra nada.
        clienteId: objetivo.clienteId,
        ...(objetivo.membershipId ? { membershipId: objetivo.membershipId } : { compraId: objetivo.compraId }),
      },
      select: { id: true, estado: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    })
  ).catch((e) => {
    logErrorBd('pagos:cobro-web:leer-sin-cerrar', e, { membershipId: objetivo.membershipId ?? null, compraId: objetivo.compraId ?? null })
    return 'desconocido' as const
  })
}

export interface CobroWebParaConciliar {
  id: string
  companyId: string
  clienteId: string | null
  membershipId: string | null
  compraId: string | null
  createdAt: Date
  estado: string
  activadoAt: Date | null
  canal: string | null
  cardnetUniqueId: string | null
  cardnetPurchaseId: string | null
  /** `respuesta._clasificacion`, si el cobro la dejó. */
  clasificacion: string | null
  /** El CustomerId guardado en la ficha, TAL CUAL (puede venir con la etiqueta de cuenta). */
  customerIdGuardado: string | null
}

/** Lee un intento para conciliarlo. Su empresa se deriva del propio intento (lo llama también el cron). */
export async function cargarCobroWeb(intentoId: string): Promise<CobroWebParaConciliar | null> {
  const i = await sinEmpresa(
    'pagos: conciliar un cobro web en duda (su empresa se deriva del intento)',
    (tx) =>
      tx.pagoIntento.findUnique({
        where: { id: intentoId },
        select: {
          id: true,
          companyId: true,
          clienteId: true,
          membershipId: true,
          compraId: true,
          createdAt: true,
          estado: true,
          activadoAt: true,
          canal: true,
          cardnetUniqueId: true,
          cardnetPurchaseId: true,
          respuesta: true,
          cliente: { select: { cardnetCustomerId: true } },
        },
      })
  ).catch((e) => {
    logErrorBd('pagos:cobro-web:cargar', e, { intentoId })
    return null
  })
  if (!i) return null
  const respuesta = i.respuesta && typeof i.respuesta === 'object' && !Array.isArray(i.respuesta) ? (i.respuesta as Record<string, unknown>) : null
  const clasificacion = typeof respuesta?._clasificacion === 'string' ? respuesta._clasificacion : null
  return {
    id: i.id,
    companyId: i.companyId,
    clienteId: i.clienteId,
    membershipId: i.membershipId,
    compraId: i.compraId,
    createdAt: i.createdAt,
    estado: i.estado,
    activadoAt: i.activadoAt,
    canal: i.canal,
    cardnetUniqueId: i.cardnetUniqueId,
    cardnetPurchaseId: i.cardnetPurchaseId,
    clasificacion,
    customerIdGuardado: i.cliente?.cardnetCustomerId ?? null,
  }
}

/**
 * CardNET confirmó que el cobro SÍ salió: queda como lo que es —un cobro
 * aprobado sin entregar— para que `reintentarEntrega` lo entregue. `FALLIDA` es
 * el estado del que esa función parte sin esperar; si no llega a entregarse, así
 * se queda y sale en «Pagos cobrados con entrega pendiente».
 */
export async function registrarCobroWebAprobado(
  i: Pick<CobroWebParaConciliar, 'id' | 'companyId' | 'createdAt'>,
  autorizacion: string | null,
  evidencia: Record<string, unknown>,
  origen: 'automatico' | 'manual'
): Promise<boolean> {
  const r = await conEmpresa(i.companyId, (tx) =>
    tx.pagoIntento.updateMany({
      where: { id: i.id, estado: { in: ['CREADO', 'ERROR'] }, activadoAt: null },
      data: {
        estado: 'APROBADO',
        autorizacion,
        activadoAt: i.createdAt,
        fulfillmentEstado: 'FALLIDA',
        motivoRechazo: 'CardNET confirmó el cobro al conciliarlo; falta entregar el producto.',
        respuesta: { ...evidencia, _conciliado: origen } as never,
      },
    })
  ).catch((e) => {
    logErrorBd('pagos:cobro-web:registrar-aprobado', e, { intentoId: i.id })
    return { count: 0 }
  })
  return r.count === 1
}

/** El cobro NO salió (lo dijo CardNET, o lo comprobó una persona): el intento se cierra y el cliente puede pagar de nuevo. */
export async function registrarCobroWebNoCobrado(
  i: Pick<CobroWebParaConciliar, 'id' | 'companyId'>,
  motivo: string,
  evidencia: Record<string, unknown>,
  origen: 'automatico' | 'manual'
): Promise<boolean> {
  const r = await conEmpresa(i.companyId, (tx) =>
    tx.pagoIntento.updateMany({
      where: { id: i.id, estado: { in: ['CREADO', 'ERROR'] }, activadoAt: null },
      data: {
        estado: 'RECHAZADO',
        motivoRechazo: motivo,
        respuesta: { ...evidencia, _clasificacion: 'rechazo', _conciliado: origen } as never,
      },
    })
  ).catch((e) => {
    logErrorBd('pagos:cobro-web:registrar-no-cobrado', e, { intentoId: i.id })
    return { count: 0 }
  })
  return r.count === 1
}

/** Limpia el aviso de «falta entregar» cuando la entrega ya se completó. */
export async function limpiarMotivoDeCobroWeb(companyId: string, intentoId: string): Promise<void> {
  await conEmpresa(companyId, (tx) =>
    tx.pagoIntento.update({ where: { id: intentoId }, data: { motivoRechazo: null } })
  ).catch(() => undefined)
}

/** Ids de los cobros web en duda de los últimos días, del más viejo al más nuevo. */
export async function listarCobrosWebEnDuda(limite: number, ahora: Date, companyId?: string): Promise<string[]> {
  const filas = await sinEmpresa(
    'pagos: el cron de entregas busca cobros web en duda de todas las empresas',
    (tx) =>
      tx.pagoIntento.findMany({
        where: {
          ...filtroCobroWebEnDuda(ahora, new Date(ahora.getTime() - COBRO_WEB_ABANDONADO_MS)),
          ...(companyId ? { companyId } : {}),
        },
        select: { id: true },
        orderBy: { createdAt: 'asc' },
        take: limite,
      })
  ).catch((e) => {
    logErrorBd('pagos:cobro-web:listar-en-duda', e, {})
    return []
  })
  return filas.map((f) => f.id)
}

/**
 * Un cobro con tarjeta de ESTE producto que ya se APROBÓ y cuyo producto aún no
 * se entregó (cualquier canal). El cliente ya pagó: cobrarle otra vez porque la
 * entrega tropezó sería el mismo doble cobro por otro camino. Con `'desconocido'`
 * quien cobra tampoco puede seguir.
 */
export async function cobroAprobadoSinEntregar(
  objetivo: ObjetivoPago,
  ahora: Date
): Promise<{ id: string } | null | 'desconocido'> {
  if (!objetivo.membershipId && !objetivo.compraId) return null
  return conEmpresa(objetivo.companyId, (tx) =>
    tx.pagoIntento.findFirst({
      where: {
        proveedor: 'CARDNET',
        estado: 'APROBADO',
        fulfillmentEstado: { in: ['PENDIENTE', 'PROCESANDO', 'FALLIDA'] },
        activadoAt: { gte: new Date(ahora.getTime() - COBRO_WEB_DUDOSO_DIAS * DIA_MS) },
        clienteId: objetivo.clienteId,
        ...(objetivo.membershipId ? { membershipId: objetivo.membershipId } : { compraId: objetivo.compraId }),
      },
      select: { id: true },
      orderBy: { activadoAt: 'desc' },
    })
  ).catch((e) => {
    logErrorBd('pagos:cobro-web:leer-aprobado-sin-entregar', e, { membershipId: objetivo.membershipId ?? null, compraId: objetivo.compraId ?? null })
    return 'desconocido' as const
  })
}
