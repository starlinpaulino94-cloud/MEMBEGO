import 'server-only'
import { logErrorBd } from '@/lib/prisma-errors'
import { consultarCompraPorId, consultarComprasCardnet } from '@/lib/payments/cardnet-tokens'
import { interpretarCompraToken, referenciaCobro } from '@/lib/payments/cardnet-tokens-core'
import { customerIdGuardadoUtilizable } from '@/lib/payments/cardnet-customer-guardado'
import { purchaseDecision, veredictoDeCompra, type VeredictoDeCompra } from '@/modules/pagos/cardnetClientCore'
import type { ObjetivoPago } from '@/modules/pagos/cardnet3ds'
import { reintentarEntrega } from '@/modules/pagos/intentos'
import { situacionDeIntentoPrevio } from '@/modules/pagos/cobroWebPolitica'
import {
  cargarCobroWeb,
  cobroAprobadoSinEntregar,
  intentoWebSinCerrar,
  limpiarMotivoDeCobroWeb,
  listarCobrosWebEnDuda,
  registrarCobroWebAprobado,
  registrarCobroWebNoCobrado,
} from '@/modules/pagos/cobroWebDudosoStore'

/**
 * COBROS WEB EN DUDA — qué se hace con un cobro cuya respuesta nunca llegó.
 *
 * El cobro web marcaba «rechazado» cualquier final que no fuera una aprobación,
 * incluido el de «CardNET no contestó». Ese cobro pudo haber salido, y la
 * pantalla invitaba a intentar de nuevo: dos cargos por una sola compra.
 *
 * Ahora ese intento queda EN DUDA (`cobroWebPolitica.ts` dice cuándo) y pasan
 * tres cosas, las mismas que ya hacían las renovaciones automáticas
 * (`conciliarRenovacion.ts`):
 *
 *  1. Se le pregunta a CardNET por ESE cobro (por su orden y su `UniqueID`), en
 *     el momento y otra vez cada día desde el cron de entregas.
 *       · Dice que SE APROBÓ → se registra y se entrega el producto, una vez.
 *       · Dice que SE RECHAZÓ → se cierra como rechazo y el cliente puede pagar.
 *       · Cualquier otra cosa (no aparece, aparece dos veces, la consulta falla)
 *         → SIGUE EN DUDA. No aparecer no prueba que no se cobró.
 *  2. Mientras siga en duda, NO se vuelve a cobrar ese producto con tarjeta por
 *     la web (`revisarCobroWebPrevio`, la puerta por la que pasa todo cobro).
 *  3. El caso sale en la Conciliación del negocio, donde una persona puede
 *     volver a consultar o, tras comprobar en el panel de CardNET que no hay
 *     cargo, liberar el cobro.
 */

const DIA_MS = 86_400_000

/** `AAAAMMDD`, el formato de fechas de la consulta de compras. */
function fechaConsulta(fecha: Date): string {
  return fecha.toISOString().slice(0, 10).replaceAll('-', '')
}

export type ResultadoCobroWeb = 'aprobada' | 'rechazada' | 'sigue_dudosa'

/**
 * Concilia UN cobro web en duda preguntándole a CardNET.
 *
 * `customerId` (opcional) es el del cobro si quien llama lo conoce; si no, se
 * usa el guardado en la ficha, leído por la misma puerta que el resto
 * (`customerIdGuardadoUtilizable`). Sin CustomerId no hay consulta posible y el
 * cobro sigue en duda.
 */
export async function conciliarCobroWebEnDuda(
  intentoId: string,
  opciones: { customerId?: string | null; ahora?: Date } = {}
): Promise<ResultadoCobroWeb> {
  const i = await cargarCobroWeb(intentoId)
  if (!i || i.canal !== 'WEB' || !i.cardnetUniqueId) return 'sigue_dudosa'
  // Otro proceso ya lo resolvió (la respuesta tardía del cobro, otra pestaña, el cron).
  if (i.estado === 'APROBADO') return 'aprobada'
  if (i.estado === 'RECHAZADO') return 'rechazada'
  if (i.activadoAt) return 'sigue_dudosa'
  const enDuda = i.estado === 'CREADO' || (i.estado === 'ERROR' && i.clasificacion === 'incierto')
  if (!enDuda) return 'sigue_dudosa'

  const ahora = opciones.ahora ?? new Date()
  let veredicto: VeredictoDeCompra = { kind: 'unknown' }

  // v1.9 §7.5: si ya tenemos `PurchaseId`, consultar directo por id.
  if (i.cardnetPurchaseId) {
    const porId = await consultarCompraPorId(i.cardnetPurchaseId).catch(() => null)
    if (porId?.ok) {
      const decision = purchaseDecision(porId.status, porId.json)
      if (decision.kind === 'approved') {
        veredicto = { kind: 'approved', authorization: decision.authorization, fila: porId.json }
      } else if (decision.kind === 'declined') {
        veredicto = { kind: 'declined', fila: porId.json }
      }
    }
  }

  if (veredicto.kind === 'unknown') {
    const customerId = opciones.customerId?.trim() || customerIdGuardadoUtilizable(i.customerIdGuardado)
    if (!customerId) return 'sigue_dudosa'

    const esperado = {
      customerId,
      orderNumber: referenciaCobro(i.id),
      uniqueId: i.cardnetUniqueId,
      from: new Date(i.createdAt.getTime() - DIA_MS),
      to: new Date(ahora.getTime() + DIA_MS),
    }
    const consulta = await consultarComprasCardnet({
      customerId: esperado.customerId,
      from: fechaConsulta(esperado.from),
      to: fechaConsulta(esperado.to),
      orderNumber: esperado.orderNumber,
    }).catch(() => null)
    if (!consulta?.ok) return 'sigue_dudosa'
    veredicto = veredictoDeCompra(consulta.json, esperado)
  }

  if (veredicto.kind === 'approved') {
    const marcado = await registrarCobroWebAprobado(i, veredicto.authorization, veredicto.fila, 'automatico')
    if (!marcado) return 'sigue_dudosa'
    const entrega = await reintentarEntrega(i.id).catch((e) => {
      logErrorBd('pagos:cobro-web:entrega', e, { intentoId: i.id })
      return null
    })
    if (entrega?.ok && entrega.entrega === 'COMPLETADA') {
      await limpiarMotivoDeCobroWeb(i.companyId, i.id)
    } else {
      // El dinero está cobrado y el producto no: queda en «Pagos cobrados con
      // entrega pendiente» y el barrido de entregas lo reintenta.
      logErrorBd(
        'pagos:cobro-web:sin-entregar',
        new Error('CardNET confirmó el cobro web, pero el producto no se entregó todavía.'),
        { intentoId: i.id, error: entrega?.error ?? null }
      )
    }
    return 'aprobada'
  }

  if (veredicto.kind === 'declined') {
    const interpretado = interpretarCompraToken(veredicto.fila)
    const cerrado = await registrarCobroWebNoCobrado(
      i,
      interpretado.motivo ?? 'CardNET confirmó que el cobro fue rechazado.',
      veredicto.fila,
      'automatico'
    )
    return cerrado ? 'rechazada' : 'sigue_dudosa'
  }

  return 'sigue_dudosa'
}

export type PuertaDeCobroWeb =
  /** No hay nada pendiente de este producto: se puede cobrar. */
  | { paso: 'libre' }
  /** Un cobro anterior sigue en curso o en duda: no se cobra otra vez. */
  | { paso: 'en_verificacion' }
  /** Un cobro anterior de este producto ya está cobrado (lo acaba de confirmar CardNET, o falta entregarlo). */
  | { paso: 'ya_cobrado'; entregaPendiente: boolean }
  /** No se pudo leer el estado: sin saberlo, tampoco se cobra. */
  | { paso: 'no_disponible' }

/** Cuántos cobros en duda del mismo producto se concilian en una sola pasada. */
const MAX_PREVIOS_POR_PASADA = 3

/**
 * LA PUERTA de todo cobro web con tarjeta: antes de pedir dinero, ¿hay un cobro
 * anterior de este mismo producto sin cerrar?
 *
 * Si lo hay y está en duda, se le pregunta a CardNET una vez. Solo se deja
 * cobrar cuando no queda nada pendiente (o CardNET confirmó que el anterior fue
 * rechazado). Es el único punto que impide que una caída de la pasarela termine
 * en dos cargos, así que ante cualquier fallo de lectura se cierra.
 */
export async function revisarCobroWebPrevio(
  objetivo: ObjetivoPago,
  opciones: { customerId?: string | null; ahora?: Date } = {}
): Promise<PuertaDeCobroWeb> {
  const ahora = opciones.ahora ?? new Date()

  const cobrado = await cobroAprobadoSinEntregar(objetivo, ahora)
  if (cobrado === 'desconocido') return { paso: 'no_disponible' }
  if (cobrado) return { paso: 'ya_cobrado', entregaPendiente: true }

  for (let n = 0; n < MAX_PREVIOS_POR_PASADA; n++) {
    const previo = await intentoWebSinCerrar(objetivo, ahora)
    if (previo === 'desconocido') return { paso: 'no_disponible' }
    if (!previo) return { paso: 'libre' }
    if (situacionDeIntentoPrevio(previo, ahora) === 'en_vuelo') return { paso: 'en_verificacion' }

    const r = await conciliarCobroWebEnDuda(previo.id, { customerId: opciones.customerId, ahora }).catch((e) => {
      logErrorBd('pagos:cobro-web:conciliar', e, { intentoId: previo.id })
      return 'sigue_dudosa' as const
    })
    if (r === 'aprobada') return { paso: 'ya_cobrado', entregaPendiente: false }
    if (r === 'sigue_dudosa') return { paso: 'en_verificacion' }
    // Rechazado: ese ya no bloquea. Se mira si queda otro.
  }
  return { paso: 'en_verificacion' }
}

export interface ResumenCobrosWeb {
  revisados: number
  /** CardNET confirmó el cobro: se registró y se entregó (o quedó en la cola de entregas). */
  aprobados: number
  /** CardNET confirmó el rechazo: el cliente puede volver a pagar. */
  rechazados: number
  /** Sin respuesta clara: siguen en la Conciliación para una persona. */
  siguenEnDuda: number
  /** Se acabó el tiempo de la pasada antes de llegar a ellos. */
  sinRevisar: number
}

/**
 * Pasa por los cobros web en duda de los últimos días y le pregunta a CardNET
 * por cada uno. Lo llama el cron de entregas ANTES de su barrido: un cobro que
 * CardNET confirma aquí y cuya entrega tropieza se reintenta en la misma pasada.
 */
export async function conciliarCobrosWebEnDuda(
  opciones: { limite?: number; companyId?: string; presupuestoMs?: number } = {}
): Promise<ResumenCobrosWeb> {
  const inicio = Date.now()
  const presupuesto = opciones.presupuestoMs ?? 10_000
  const ids = await listarCobrosWebEnDuda(opciones.limite ?? 20, new Date(), opciones.companyId)
  const resumen: ResumenCobrosWeb = { revisados: 0, aprobados: 0, rechazados: 0, siguenEnDuda: 0, sinRevisar: 0 }
  for (const id of ids) {
    // El cron comparte su minuto con el barrido de entregas: lo que no quepa hoy se mira mañana.
    if (Date.now() - inicio >= presupuesto) {
      resumen.sinRevisar++
      continue
    }
    resumen.revisados++
    const r = await conciliarCobroWebEnDuda(id).catch((e) => {
      logErrorBd('pagos:cobro-web:conciliar', e, { intentoId: id })
      return 'sigue_dudosa' as const
    })
    if (r === 'aprobada') resumen.aprobados++
    else if (r === 'rechazada') resumen.rechazados++
    else resumen.siguenEnDuda++
  }
  return resumen
}
