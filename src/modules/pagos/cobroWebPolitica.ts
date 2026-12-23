import { TRANSACTION_STATUS, desenvolverRespuesta } from '@/lib/payments/cardnet-tokens-core'

/**
 * CUÁNDO UN COBRO WEB «QUEDÓ EN DUDA» — reglas puras, sin base ni red.
 *
 * El cobro web le pide el dinero a CardNET en una sola llamada. Si esa llamada
 * se corta (sin respuesta, un 5xx, una respuesta que no dice nada), el banco
 * PUDO haber cobrado. Antes ese final se guardaba como «rechazado» y la pantalla
 * invitaba a intentar de nuevo: el camino más corto a cobrarle dos veces al
 * cliente. Ahora ese cobro queda «en verificación» hasta que CardNET conteste
 * qué pasó (ver `cobroWebDudoso.ts`).
 *
 * LA REGLA NO ES LA DE LAS RENOVACIONES (`clasificarCobro`), y es a propósito.
 * Allí, ante la duda, todo es dudoso: el cliente no está delante y bloquear un
 * ciclo un día no le cuesta nada. Aquí el cliente está mirando la pantalla, y
 * tratar como «dudoso» un error que CardNET explicó con todas sus letras (una
 * petición mal formada, un token vencido) lo dejaría sin poder pagar por un
 * cobro que nunca existió. Por eso solo es dudoso lo que NADIE contestó.
 */

/** Lo que el cliente lee mientras se comprueba el cobro. No invita a pagar otra vez. */
export const MENSAJE_EN_VERIFICACION =
  'Estamos confirmando tu pago con el banco. No pagues de nuevo: si el cobro salió, tu compra se activa sola. Vuelve a esta pantalla en unos minutos para ver el resultado.'

/** Lo que queda escrito en el intento (lo lee el equipo en la Conciliación). */
export const MOTIVO_COBRO_SIN_RESPUESTA =
  'El cobro quedó sin respuesta clara de la pasarela: no se sabe si salió. No se repite hasta comprobarlo.'

/** Ventana en la que un intento `CREADO` se considera «en vuelo» (el cobro sigue viajando). */
export const COBRO_WEB_EN_VUELO_MS = 2 * 60 * 1000

/** Días que un cobro en duda sigue bloqueando otro cobro del mismo producto y a la vista en la Conciliación. */
export const COBRO_WEB_DUDOSO_DIAS = 14

/** «Este pago ya se procesó» (manual §9.2): no dice que NO se cobró. */
const CODIGOS_SIN_VEREDICTO: ReadonlySet<string> = new Set(['94'])

/**
 * Estados 4xx que no prueban que la pasarela descartó el cobro: un tiempo de
 * espera agotado, un conflicto (¿duplicado de uno que sí pasó?) o un límite.
 */
const HTTP_4XX_SIN_VEREDICTO: ReadonlySet<number> = new Set([408, 409, 425, 429])

export interface CobroWebParaClasificar {
  aprobada: boolean
  /** La pasarela dijo que la tarjeta aún no está activada (CS012 / PR001): respuesta explícita, sin cobro. */
  requiereActivacion: boolean
  /** Código de respuesta del emisor (`'51'`, `'05'`…), o cadena vacía. */
  codigo: string
  /** Estado HTTP de la llamada (`crudo._http`). 0 / null = sin respuesta. */
  httpStatus: number | null | undefined
  /** La respuesta guardada como evidencia (ya sin datos sensibles). */
  crudo: unknown
}

/**
 * ¿Este resultado deja el cobro en duda? `true` solo cuando nadie dijo qué pasó.
 *
 * El orden va de lo más fiable a lo menos: primero lo que CardNET afirmó
 * (aprobó, pidió activar), después si hubo respuesta, y al final lo que la
 * respuesta dice.
 */
export function cobroWebQuedoEnDuda(c: CobroWebParaClasificar): boolean {
  if (c.aprobada) return false
  if (c.requiereActivacion) return false

  const status = typeof c.httpStatus === 'number' ? c.httpStatus : 0
  // Sin respuesta, o el servidor de la pasarela falló a medias: pudo cobrar.
  if (status === 0 || status >= 500) return true

  const raw = c.crudo && typeof c.crudo === 'object' && !Array.isArray(c.crudo) ? (c.crudo as Record<string, unknown>) : {}
  const { datos, errores } = desenvolverRespuesta(raw)
  const tx = (datos.Transaction && typeof datos.Transaction === 'object' ? datos.Transaction : {}) as Record<string, unknown>
  const estadoTx = Number(tx.TransactionStatusId ?? datos.TransactionStatusId ?? tx.TransactionStatus ?? NaN)
  // «Pendiente» y «preautorizada» no son un no: el dinero puede terminar saliendo.
  if (estadoTx === TRANSACTION_STATUS.PENDIENTE || estadoTx === TRANSACTION_STATUS.PREAUTORIZADA) return true

  const codigo = c.codigo.trim()
  if (CODIGOS_SIN_VEREDICTO.has(codigo)) return true
  // El banco contestó con un código: es un rechazo de verdad.
  if (codigo) return false
  // CardNET explicó el fallo con sus propios errores: no procesó el cobro.
  if (errores.length > 0) return false
  // La transacción llegó a un final «rechazada» aunque no traiga código.
  if (estadoTx === TRANSACTION_STATUS.RECHAZADA) return false
  // La pasarela rechazó la petición sin procesarla (400, 401, 403, 404, 422…).
  if (status >= 400 && status < 500) return HTTP_4XX_SIN_VEREDICTO.has(status)
  // Un 2xx/3xx que no dice ni sí ni no: es el caso que NO puede tratarse como rechazo.
  return true
}

/** Lo mínimo de un intento para decidir si bloquea otro cobro del mismo producto. */
export interface IntentoWebPrevio {
  estado: string
  createdAt: Date
}

export type SituacionDeIntentoPrevio =
  /** El cobro anterior sigue viajando: no se cobra encima. */
  | 'en_vuelo'
  /** El cobro anterior quedó sin resultado: hay que preguntarle a CardNET antes de cobrar otra vez. */
  | 'en_duda'

/**
 * Qué significa un intento web anterior SIN cerrar para un cobro nuevo.
 *
 * `CREADO` reciente es un cobro en curso (doble clic, dos pestañas). `CREADO`
 * viejo es un proceso que murió esperando a la pasarela —la plataforma corta la
 * función por tiempo— y es tan dudoso como uno marcado así: la petición pudo
 * haber llegado.
 */
export function situacionDeIntentoPrevio(i: IntentoWebPrevio, ahora: Date): SituacionDeIntentoPrevio {
  if (i.estado === 'CREADO' && ahora.getTime() - i.createdAt.getTime() < COBRO_WEB_EN_VUELO_MS) return 'en_vuelo'
  return 'en_duda'
}
