import { urlsTokens } from './cardnet-tokens-core'

/**
 * CardNET · LECTURA DEL PAYLOAD DEL WIDGET — núcleo puro.
 *
 * Cuando el cliente termina de digitar su tarjeta, el widget `PWCheckout`
 * dispara `tokenCreated` con un objeto Token. De ahí sale el único dato que
 * permite cobrar. Si esta lectura falla, el cobro NO se intenta: no queda
 * rastro en la base (el intento se registra recién al ir a cobrar) y el
 * cliente ve un error que no dice nada.
 *
 * Vivía dentro del componente React y por eso nunca tuvo pruebas — con una
 * lista de nombres a la que le faltaba justo el bueno. Aquí sí se puede
 * probar contra lo que dice el manual.
 *
 * Referencia: MANUAL TÉCNICO DE TOKENIZACIÓN v1.7 §7.1 (Objeto Token).
 */

/**
 * Nombres posibles del token, en orden de preferencia.
 *
 * `TokenId` es EL nombre documentado: el §7.1 define el objeto Token con el
 * campo `TokenId` («Es el token generado») y el ejemplo oficial del §3.3 lo
 * lee así — `document.getElementById("PWTokenAux").value = token.TokenId`.
 * Las demás grafías se conservan por si una versión del widget difiere.
 */
export const CLAVES_TOKEN = [
  'TokenId',
  'tokenId',
  'Token',
  'token',
  'TrxToken',
  'trxToken',
  'PWToken',
] as const

/** Envoltorios donde algunos proveedores esconden el payload real. */
export const CLAVES_ANIDADAS = ['data', 'Data', 'detail', 'payload', 'Response', 'response'] as const

/**
 * Largo mínimo para creer que algo es un token. Los tokens reales son largos
 * (`OT_01_kYv0qTHck…`, `CT__ESaYPfpM3YF…`); un valor corto en un campo llamado
 * «token» es casi siempre un id numérico o una bandera, y cobrarle a CardNET
 * con eso solo produce un rechazo confuso.
 */
const LARGO_MINIMO = 8

/**
 * Extrae el token del payload de `tokenCreated`: string, JSON en string,
 * objeto plano u objeto anidado.
 */
export function tokenDe(data: unknown, nivel = 0): string {
  if (typeof data === 'string') {
    const s = data.trim()
    if ((s.startsWith('{') || s.startsWith('[')) && nivel < 3) {
      try {
        return tokenDe(JSON.parse(s), nivel + 1)
      } catch {
        return ''
      }
    }
    // En el primer nivel (callback directo del SDK) un string ES el token.
    return nivel === 0 ? s : ''
  }
  if (data && typeof data === 'object' && nivel < 4) {
    const o = data as Record<string, unknown>
    for (const k of CLAVES_TOKEN) {
      const v = o[k]
      if (typeof v === 'string' && v.trim().length > LARGO_MINIMO) return v.trim()
    }
    for (const k of CLAVES_ANIDADAS) {
      if (o[k]) {
        const t = tokenDe(o[k], nivel + 1)
        if (t) return t
      }
    }
  }
  return ''
}

/** Referencias reutilizables de la tarjeta, para la renovación automática. */
export interface RefsTarjeta {
  customerId: string | null
  paymentProfileId: string | null
  token: string | null
  marca: string | null
  ultimos4: string | null
}

/**
 * Saca del payload lo que hace falta para volver a cobrar más adelante.
 *
 * Los nombres salen del objeto Token del manual §7.1: `TokenId`, `Brand`,
 * `Last4`. NUNCA incluye número de tarjeta ni CVV — el widget tampoco los
 * entrega, y este sistema no debe poder llegar a ellos ni por accidente.
 */
export function refsGuardado(data: unknown): RefsTarjeta {
  const o = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>
  const capas = [o, ...CLAVES_ANIDADAS.map((k) => o[k])].filter(
    (c): c is Record<string, unknown> => Boolean(c) && typeof c === 'object'
  )
  const g = (...ks: string[]) => {
    for (const capa of capas) {
      for (const k of ks) {
        const v = capa[k]
        if (typeof v === 'string' && v) return v
        if (typeof v === 'number') return String(v)
      }
    }
    return null
  }
  return {
    customerId: g('CustomerId', 'customerId'),
    paymentProfileId: g('PaymentProfileId', 'paymentProfileId', 'ProfileId'),
    token: g(...CLAVES_TOKEN),
    marca: g('Brand', 'CardBrand', 'marca'),
    ultimos4: g('Last4', 'LastFour', 'ultimos4'),
  }
}

/**
 * Texto seguro para las propiedades visuales del widget.
 *
 * El widget arrastra los valores de `SetProperties` a la URL de la ventana de
 * captura (`Capture/?key=…&name=…`). Si uno lleva `&`, `?` o `#`, parte la
 * consulta y CardNET recibe una URL rota: responde 500 y la ventana muestra
 * `INTERNAL_SERVER_ERROR`, sin ninguna pista de que la culpa es un carácter en
 * el nombre del comercio.
 *
 * Nos pasó con «CARTOWN Wash & Detailing».
 *
 * Se limpia aquí y no se confía en que el widget escape: no lo hace, y el
 * síntoma es carísimo de rastrear. Los acentos sí se conservan —son legítimos
 * en un nombre y no rompen la URL— pero el texto se acota, porque un valor
 * larguísimo también puede tumbar la petición.
 */
export const MAX_TEXTO_WIDGET = 60

export function textoSeguroWidget(valor: string | null | undefined, reserva = ''): string {
  const v = (valor ?? '').replace(/[&?#=+%]/g, ' ').replace(/\s+/g, ' ').trim()
  return (v || reserva).slice(0, MAX_TEXTO_WIDGET).trim()
}

/**
 * URL de imagen aceptable para el widget. Una URL con `&` (típico en enlaces
 * con parámetros) rompería la consulta igual que el nombre; ante la duda, se
 * omite la imagen — perder el logo es mejor que perder el pago.
 */
export function imagenSeguraWidget(url: string | null | undefined): string | null {
  const v = (url ?? '').trim()
  if (!v || !/^https:\/\//i.test(v)) return null
  return /[&?#]/.test(v) ? null : v
}

export interface SesionMensajeCardnet {
  readonly captureUrl: string
  readonly publicKey: string
  readonly uniqueId: string
}

export interface IframeMensajeCardnet {
  readonly src: string
  readonly contentWindow: unknown
}

function urlDeCapturaPermitida(url: URL): boolean {
  if (url.protocol !== 'https:' || url.username || url.password || url.hash || url.search) return false
  return (['pruebas', 'produccion'] as const).some((ambiente) => {
    const permitida = new URL(urlsTokens(ambiente).capture)
    const actualPath = url.pathname.endsWith('/') ? url.pathname : `${url.pathname}/`
    const permitidaPath = permitida.pathname.endsWith('/') ? permitida.pathname : `${permitida.pathname}/`
    return url.origin === permitida.origin && actualPath === permitidaPath
  })
}

export function esMensajeCapturaCardnetConfiable(
  event: { readonly origin: string; readonly source: unknown },
  session: SesionMensajeCardnet | null,
  iframes: readonly IframeMensajeCardnet[]
): boolean {
  if (!session || !event.source || !session.publicKey || !session.uniqueId) return false
  try {
    const capture = new URL(session.captureUrl)
    if (!urlDeCapturaPermitida(capture)) return false

    return iframes.some((frame) => {
      if (!frame.contentWindow || frame.contentWindow !== event.source) return false
      const iframe = new URL(frame.src)
      if (
        iframe.protocol !== 'https:' ||
        iframe.origin !== capture.origin ||
        iframe.pathname !== capture.pathname ||
        iframe.username ||
        iframe.password ||
        iframe.hash ||
        event.origin !== iframe.origin
      ) return false
      const params = [...iframe.searchParams.entries()]
      const widgetParameterNames = new Set([
        'key', 'session_id', 'name', 'email', 'image', 'button_label', 'description',
        'currency', 'lang', 'form_id', 'checkout_card', 'autoSubmit', 'empty',
      ])
      return (
        params.every(([key]) => widgetParameterNames.has(key)) &&
        iframe.searchParams.getAll('key').length === 1 &&
        iframe.searchParams.get('key') === session.publicKey &&
        iframe.searchParams.getAll('session_id').length === 1 &&
        iframe.searchParams.get('session_id') === session.uniqueId
      )
    })
  } catch {
    return false
  }
}

/** Cuánto se espera a que la ventana de CardNET aparezca en pantalla antes de darla por no abierta. */
export const ESPERA_MAXIMA_VENTANA_MS = 20_000

/**
 * Qué pasa con la ventana de CardNET en este instante.
 *
 *  - `abierta`: se ve.
 *  - `cerrada`: se vio y ya no está — hay que preguntar al servidor si quedó una tarjeta.
 *  - `no_abrio`: se le pidió al widget que abriera y pasado el plazo no apareció nada.
 *  - `esperando`: todavía puede aparecer (o aún no se le pidió abrir: la sesión sigue en camino).
 *
 * Antes solo existían las tres situaciones de «todavía no», «abierta» y «cerrada»: una ventana que nunca llegaba a
 * dibujarse dejaba la pantalla cargando para siempre, con el botón de pagar deshabilitado.
 */
export function situacionDeLaVentana(input: {
  readonly visible: boolean
  readonly vistaAntes: boolean
  /** Milisegundos desde que se le pidió al widget abrir, o `null` si todavía no se le pidió. */
  readonly desdeQueSePidioMs: number | null
}): 'abierta' | 'cerrada' | 'no_abrio' | 'esperando' {
  if (input.visible) return 'abierta'
  if (input.vistaAntes) return 'cerrada'
  if (input.desdeQueSePidioMs !== null && input.desdeQueSePidioMs >= ESPERA_MAXIMA_VENTANA_MS) return 'no_abrio'
  return 'esperando'
}
