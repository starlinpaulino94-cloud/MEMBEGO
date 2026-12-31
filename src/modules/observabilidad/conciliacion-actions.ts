'use server'

import { requireSection } from '@/lib/auth/guards'
import { getRequestMeta } from '@/lib/server-utils'
import {
  anularPagoNoRecibido,
  cerrarCobroSinEntregar,
  generarComprobanteDeCobro,
  generarComprobantesPendientes,
  marcarCobroEntregado,
  reintentarEntregaDeCobro,
  type ActorDeConciliacion,
  type ResultadoDeAccion,
  type ResultadoDeLote,
} from '@/modules/observabilidad/conciliacion-servicio'
import { consultarCobroEnDuda, liberarCobroEnDuda } from '@/modules/observabilidad/conciliacion-cobro-en-duda'
import { anularCobroCardnet, devolverCobroCardnet, type ResultadoPostventa } from '@/modules/pagos/cardnetPostventa'

/**
 * Acciones de /admin/conciliacion, llamadas desde los botones de cada caso.
 *
 * La guardia es la MISMA que confirmar un pago (`pagos` · `confirmar_pago`): quien puede aprobar un pago puede
 * resolver un cobro. Y la empresa sale de la sesión, nunca del formulario: un id de otra empresa no encuentra nada.
 */

async function autorizar(): Promise<{ companyId: string; actor: ActorDeConciliacion } | null> {
  const user = await requireSection('pagos', 'confirmar_pago')
  const companyId = user?.metadata.companyId
  if (!user || !companyId) return null
  const meta = await getRequestMeta()
  return {
    companyId,
    actor: { userId: user.metadata.dbUserId ?? null, ipAddress: meta.ipAddress, userAgent: meta.userAgent },
  }
}

const id = (v: unknown) => (typeof v === 'string' && v.length > 0 && v.length <= 64 ? v : null)

async function ejecutar(
  intentoId: unknown,
  accion: (companyId: string, intentoId: string, actor: ActorDeConciliacion) => Promise<ResultadoDeAccion>
): Promise<ResultadoDeAccion> {
  const auth = await autorizar()
  if (!auth) return { ok: false, error: 'No autorizado.' }
  const idLimpio = id(intentoId)
  if (!idLimpio) return { ok: false, error: 'Cobro no válido.' }
  // Sin `revalidatePath` a propósito: la pantalla es dinámica (no hay caché que invalidar) y revalidar haría que Next la
  // refrescara sola al terminar la acción; el caso resuelto desaparecería y con él su botón de imprimir el comprobante
  // recién generado. La lista se actualiza cuando la persona lo decide (`router.refresh()` en el componente).
  return accion(auth.companyId, idLimpio, auth.actor)
}

export async function generarComprobanteAccion(intentoId: string): Promise<ResultadoDeAccion> {
  return ejecutar(intentoId, generarComprobanteDeCobro)
}

export async function reintentarEntregaAccion(intentoId: string): Promise<ResultadoDeAccion> {
  return ejecutar(intentoId, reintentarEntregaDeCobro)
}

export async function marcarEntregadaAccion(intentoId: string, nota: string): Promise<ResultadoDeAccion> {
  return ejecutar(intentoId, (companyId, idLimpio, actor) => marcarCobroEntregado(companyId, idLimpio, actor, typeof nota === 'string' ? nota : ''))
}

export async function cerrarSinEntregarAccion(intentoId: string, motivo: string, nota: string): Promise<ResultadoDeAccion> {
  return ejecutar(intentoId, (companyId, idLimpio, actor) =>
    cerrarCobroSinEntregar(companyId, idLimpio, actor, motivo, typeof nota === 'string' ? nota : '')
  )
}

/** El id es el de la MEMBRESÍA (caso «sin venta en el libro y sin cobro de pasarela»), no el de un cobro. */
export async function anularPagoNoRecibidoAccion(membershipId: string, nota: string): Promise<ResultadoDeAccion> {
  return ejecutar(membershipId, (companyId, idLimpio, actor) => anularPagoNoRecibido(companyId, idLimpio, actor, typeof nota === 'string' ? nota : ''))
}

/** Vuelve a preguntarle a la pasarela por un cobro web que se quedó sin respuesta. No cobra. */
export async function consultarCobroEnDudaAccion(intentoId: string): Promise<ResultadoDeAccion> {
  return ejecutar(intentoId, consultarCobroEnDuda)
}

/** Da por NO cobrado un cobro web en duda, con la nota de quien lo comprobó: el cliente puede volver a pagar. */
export async function liberarCobroEnDudaAccion(intentoId: string, nota: string): Promise<ResultadoDeAccion> {
  return ejecutar(intentoId, (companyId, idLimpio, actor) => liberarCobroEnDuda(companyId, idLimpio, actor, typeof nota === 'string' ? nota : ''))
}

/** Los periodos que la pantalla ofrece: el lote no acepta uno que la persona no haya podido ver. */
const PERIODOS_VALIDOS = new Set([7, 30, 90, 365])

export async function generarComprobantesPendientesAccion(dias: number): Promise<ResultadoDeLote> {
  const auth = await autorizar()
  if (!auth) return { ok: false, error: 'No autorizado.' }
  if (!PERIODOS_VALIDOS.has(dias)) return { ok: false, error: 'El periodo no es válido.' }
  return generarComprobantesPendientes(auth.companyId, dias, auth.actor)
}

/** Anula una compra de CardNET antes del cierre (`refund`, v1.9 §9.2). No cancela automáticamente la membresía. */
export async function anularCobroCardnetAccion(intentoId: string, motivo: string): Promise<ResultadoPostventa> {
  const auth = await autorizar()
  if (!auth) return { ok: false, error: 'No autorizado.' }
  const idLimpio = id(intentoId)
  if (!idLimpio) return { ok: false, error: 'Cobro no válido.' }
  return anularCobroCardnet({
    companyId: auth.companyId,
    intentoId: idLimpio,
    motivo: typeof motivo === 'string' ? motivo : '',
    actor: auth.actor,
  })
}

/** Devuelve total o parcialmente una compra cerrada de CardNET (`refund_settled`, v1.9 §9.3). */
export async function devolverCobroCardnetAccion(
  intentoId: string,
  motivo: string,
  montoPesos?: number | null
): Promise<ResultadoPostventa> {
  const auth = await autorizar()
  if (!auth) return { ok: false, error: 'No autorizado.' }
  const idLimpio = id(intentoId)
  if (!idLimpio) return { ok: false, error: 'Cobro no válido.' }
  return devolverCobroCardnet({
    companyId: auth.companyId,
    intentoId: idLimpio,
    montoPesos: typeof montoPesos === 'number' ? montoPesos : null,
    motivo: typeof motivo === 'string' ? motivo : '',
    actor: auth.actor,
  })
}
