/**
 * CardNET Tokenización (PÁGINA HOSPEDADA) — lógica pura, sin I/O.
 *
 * A diferencia de `cardnet-core.ts` (integración DIRECTA 3DS, donde la tarjeta
 * pasa por nuestro servidor), aquí el cliente digita la tarjeta en un IFRAME de
 * CardNET y solo nos llega un TOKEN. Nuestro servidor nunca ve el número de
 * tarjeta. Es el modelo de menor alcance PCI (SAQ A) — ver docs/PAGOS-CARDNET.md.
 *
 * Este archivo NO importa `server-only`: lo cargan las pruebas
 * (tests/cardnet-tokens.test.ts) y solo tiene funciones puras.
 */

export type AmbienteTokens = 'pruebas' | 'produccion'

/**
 * POR QUÉ FALLÓ EL PROVEEDOR — y por qué la diferencia importa tanto.
 *
 * `denegado` es cuando el proveedor contesta 401 o 403: no nos deja pasar. Las
 * llaves pueden estar perfectas y aun así pasar —una lista blanca de IP que no
 * incluye la nuestra, unas credenciales de producción todavía sin habilitar— y
 * lo que NO va a pasar es que se arregle solo entre un intento y el siguiente.
 *
 * Todo lo demás (`transitorio`) sí puede: un 500 del proveedor, un corte de
 * red, un tiempo agotado.
 *
 * La diferencia no es cosmética: decide qué se le dice a quien está pagando.
 * Ante un `transitorio`, «intenta de nuevo» es un consejo útil. Ante un
 * `denegado`, es mandar a alguien a repetir cien veces algo que ninguna de las
 * cien veces va a funcionar, en la pantalla donde iba a gastar su dinero.
 */
export type FalloProveedor = 'denegado' | 'transitorio'

export function clasificarFalloProveedor(status: number): FalloProveedor {
  return status === 401 || status === 403 ? 'denegado' : 'transitorio'
}

/**
 * QUÉ AMBIENTE PIDE LA VARIABLE — y por qué esto no era una comparación simple.
 *
 * Antes era `env === 'produccion' ? 'produccion' : 'pruebas'`. Cualquier otro
 * valor caía en pruebas EN SILENCIO: `production` en inglés, `Producción` con
 * tilde, `PRODUCCION` en mayúsculas, un espacio de más. Y el síntoma de caer en
 * pruebas con llaves de producción no dice nada de la causa — la API de
 * laboratorio responde 401 a esas llaves, el registro del Customer falla y la
 * pantalla enseña «No se pudo iniciar la ventana de pago».
 *
 * Un despliegue de producción que se comporta como uno de prueba por una tilde
 * es un fallo que puede durar días. Se aceptan las grafías que una persona
 * escribe de verdad, y `reconocido` deja constancia de si el valor se entendió:
 * quien lo escribió mal merece saberlo, no que se le adivine mal en silencio.
 *
 * Deliberadamente NO se acepta cualquier cosa que empiece por «prod»: entre
 * ignorar un valor raro y mandar cobros de verdad a producción por un valor que
 * nadie escribió, se falla del lado de pruebas.
 */
const AMBIENTES_PRODUCCION = new Set(['produccion', 'production', 'prod'])

export function normalizarAmbiente(valor: string | undefined | null): {
  ambiente: AmbienteTokens
  /** false = había un valor y no se entendió (se cayó a pruebas). */
  reconocido: boolean
} {
  const limpio = (valor ?? '')
    .trim()
    .toLowerCase()
    // Quita las tildes: «producción» y «produccion» son la misma palabra.
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
  if (!limpio) return { ambiente: 'pruebas', reconocido: true }
  if (AMBIENTES_PRODUCCION.has(limpio)) return { ambiente: 'produccion', reconocido: true }
  if (limpio === 'pruebas' || limpio === 'lab' || limpio === 'test' || limpio === 'sandbox') {
    return { ambiente: 'pruebas', reconocido: true }
  }
  return { ambiente: 'pruebas', reconocido: false }
}

/**
 * URLs del servicio de tokens por ambiente — MANUAL TÉCNICO v1.7 §11.
 *
 *   · Pruebas:    https://lab.cardnet.com.do/servicios/tokens/v1
 *   · Producción: https://servicios.cardnet.com.do/servicios/tokens/v1
 *
 * y bajo esa base: `/api/{objeto}`, `/Capture`, `/Scripts/PWCheckout.js`.
 *
 * ANTES la API apuntaba a `gtp-seglan.com`, que no aparece en ninguna página
 * del manual. La API y la ventana de captura van aquí, en cardnet.com.do.
 *
 * El SCRIPT del widget es la excepción y va en el middleware: ver
 * `scriptWidget`, que explica por qué.
 */
export function urlsTokens(ambiente: AmbienteTokens): {
  /** Base de la API REST (Customer, Purchase, …). Lleva Authorization: Basic. */
  api: string
  /** URL del iframe de captura de tarjeta (se abre en el navegador). */
  capture: string
  /** Script del checkout hospedado (PWCheckout.js) que carga el navegador. */
  script: string
} {
  return {
    api: `${baseDe(ambiente)}/api`,
    capture: `${baseDe(ambiente)}/Capture/`,
    script: scriptWidget(ambiente),
  }
}

function baseDe(ambiente: AmbienteTokens): string {
  return ambiente === 'produccion'
    ? 'https://servicios.cardnet.com.do/servicios/tokens/v1'
    : 'https://labservicios.cardnet.com.do/servicios/tokens/v1'
}

/**
 * De dónde se carga `PWCheckout.js`.
 *
 * OJO: NO es el mismo host que la API ni que la ventana de captura. El propio
 * widget lo exige y lo dice en la consola del navegador si se sirve desde otro
 * lado:
 *
 *   «El componente PWCheckout.js debe ser cargado desde la URL
 *    https://tr-tsp-test.gtp-seglan.com/tr-tsp-mw-cardnet/v1… No puede ser
 *    descargado o importado desde un servidor propio o dominio de terceros
 *    distinto.»
 *
 * `gtp-seglan` es el middleware autorizado de CardNET, así que esto no
 * contradice el §3.1 del manual («la librería debe importarse desde la URL
 * pública alojada en CARDNET, no desde un servidor propio o un tercero NO
 * autorizado»): es el host que la propia plataforma señala.
 *
 * Yo había derivado el script del `CaptureURL` suponiendo que SDK e iframe
 * debían compartir origen. El mensaje del widget dice lo contrario, y manda el
 * widget.
 */
export function scriptWidget(ambiente: AmbienteTokens): string {
  const base =
    ambiente === 'produccion'
      ? 'https://tr-tsp.gtp-seglan.com/tr-tsp-mw-cardnet/v1'
      : 'https://tr-tsp-test.gtp-seglan.com/tr-tsp-mw-cardnet/v1'
  return `${base}/Scripts/PWCheckout.js`
}

/**
 * Bases CANDIDATAS de la API REST, en orden de preferencia.
 *
 * La primera es la del manual (§11); la segunda, el alias que usan el Postman
 * y el HTML de ejemplo que entregó CardNET — ambos responden. Se prueban en
 * orden y se usa el primero que conteste. `CARDNET_TOKENS_API_BASE` permite
 * fijarlo a mano si CardNET mueve el servicio.
 */
export function apiCandidatos(ambiente: AmbienteTokens): string[] {
  const fijo = process.env.CARDNET_TOKENS_API_BASE?.trim()
  if (fijo) return [fijo.replace(/\/$/, '')]
  return ambiente === 'produccion'
    ? ['https://servicios.cardnet.com.do/servicios/tokens/v1/api']
    : ['https://labservicios.cardnet.com.do/servicios/tokens/v1/api']
}

/**
 * Monto en la unidad menor (centavos) como ENTERO, que es lo que espera el
 * campo `Amount` del Purchase de CardNET (10000 = RD$100.00). Se redondea para
 * no arrastrar errores de coma flotante.
 */
export function montoEnteroMenor(pesos: number): number {
  return Math.round(pesos * 100)
}

/**
 * Las respuestas de la API de tokens vienen ENVUELTAS: `{ Response: {...},
 * Errors: [...] }` (confirmado contra el ambiente de prueba en vivo). Este
 * helper desenvuelve los datos y normaliza los errores.
 */
export function desenvolverRespuesta(json: Record<string, unknown>): {
  datos: Record<string, unknown>
  errores: { codigo: string; mensaje: string }[]
} {
  const datos = (
    json.Response && typeof json.Response === 'object' ? json.Response : json
  ) as Record<string, unknown>
  const crudos = Array.isArray(json.Errors)
    ? json.Errors
    : Array.isArray(datos.Errors)
      ? (datos.Errors as unknown[])
      : []
  const errores = crudos.map((e) => {
    const o = (e ?? {}) as Record<string, unknown>
    return { codigo: String(o.ErrorCode ?? ''), mensaje: String(o.Message ?? '') }
  })
  return { datos, errores }
}

/** Respuesta interpretada de un cobro por token. */
export interface ResultadoCompraToken {
  aprobada: boolean
  autorizacion: string | null
  /** Código crudo del emisor/plataforma, para diagnóstico. */
  codigo: string
  /** Mensaje corto para el cliente (sin filtrar detalle del banco). */
  motivo: string | null
  /**
   * El servicio dijo que la tarjeta todavía no está activada (CS012 / TK014). No es un
   * rechazo del banco: falta que el cliente teclee su código de 6 caracteres.
   */
  requiereActivacion: boolean
  /** Identificador de la compra en CardNET (v1.9 §11.5). */
  purchaseId?: string | null
  /** Identificador de la transacción en CardNET (v1.9 §11.7). */
  transactionId?: string | null
  /** Datos de autenticación 3D Secure cuando aplican (v1.9 §11.11). */
  threeDS?: { status: string | null; eci: string | null; route: string | null } | null
}

/**
 * CS012 (`PROFILE_MUST_BE_ACTIVATED_FIRST`) y TK014 (`TOKEN_PAYMENT_MEDIA_DISABLED`)
 * indican que el medio de pago existe pero no ha sido activado (manual v1.9 §6.3.3, §13.6).
 */
export function exigeActivacionPrimero(
  errores: { codigo: string; mensaje: string }[]
): boolean {
  return errores.some((e) => {
    const codigo = (e.codigo ?? '').trim().toUpperCase()
    const mensaje = (e.mensaje ?? '').trim().toUpperCase()
    return (
      codigo === 'CS012' ||
      codigo === 'TK014' ||
      mensaje.includes('PROFILE_MUST_BE_ACTIVATED') ||
      mensaje.includes('TOKEN_PAYMENT_MEDIA_DISABLED') ||
      mensaje.includes('MUST BE ACTIVATED')
    )
  })
}

/**
 * Estados finales de una transacción — MANUAL §10.6.
 *
 * `Pending` y `Preauthorized` NO son cobros: el dinero todavía no está. Si se
 * trataran como aprobados se entregaría producto sin haber cobrado.
 */
export const TRANSACTION_STATUS = {
  APROBADA: 1,
  PENDIENTE: 2,
  PREAUTORIZADA: 3,
  RECHAZADA: 4,
} as const

/**
 * PASO de `Transaction.Steps` donde de verdad se rompió el cobro.
 *
 * El Purchase no es una llamada: es una secuencia. CardNET la reporta paso a
 * paso, y el único lugar donde dice QUÉ falló es el paso que falló:
 *
 *   [{ Step: "CardNet GetIdempotencyKey",          Status: "…OK",                ResponseCode: "0" },
 *    { Step: "CardNet Authorization Without CVV",  Status: "Authorization Fail", ResponseCode: "BadRequest" }]
 *
 * El nivel de arriba solo trae `TransactionStatusId: 4` («rechazada») y ni un
 * código. Al leer únicamente ese nivel, TODO fallo —una autorización
 * malformada, un banco sin fondos, la pasarela caída— salía por la misma
 * frase: «Verifica los datos o intenta con otra tarjeta». O sea, culpando a la
 * tarjeta del cliente de problemas que no eran de su tarjeta, y tirando la
 * única pista útil que traía la respuesta. Pasó, y costó una depuración entera.
 */
export interface PasoTransaccion {
  paso: string
  estado: string
  codigo: string
  mensaje: string
}

/** Códigos de paso que significan «este paso salió bien». */
const PASO_OK = new Set(['0', '00', '000'])

/**
 * Devuelve el ÚLTIMO paso fallido de la transacción, o `null` si todos
 * pasaron. Se toma el último a propósito: los pasos son una cadena y el que la
 * corta es el que explica el rechazo.
 */
export function pasoQueFallo(transaccion: unknown): PasoTransaccion | null {
  const tx = (transaccion ?? {}) as Record<string, unknown>
  const pasos = Array.isArray(tx.Steps) ? tx.Steps : []
  let ultimo: PasoTransaccion | null = null
  for (const crudo of pasos) {
    if (!crudo || typeof crudo !== 'object') continue
    const p = crudo as Record<string, unknown>
    const t = (v: unknown) => (v == null ? '' : String(v)).trim()
    const codigo = t(p.ResponseCode)
    const estado = t(p.Status)
    const error = t(p.Error)
    const fallo =
      Boolean(error) ||
      /fail|error|reject|denied/i.test(estado) ||
      (codigo !== '' && !PASO_OK.has(codigo))
    if (!fallo) continue
    ultimo = { paso: t(p.Step), estado, codigo, mensaje: t(p.ResponseMessage) || error }
  }
  return ultimo
}

/** ¿El código es uno del emisor (§9.2), o algo técnico de la pasarela? */
function esCodigoDeEmisor(codigo: string): boolean {
  return /^\d{2,3}$/.test(codigo)
}

/**
 * Lo que se le dice al cliente cuando el fallo NO es de su tarjeta.
 *
 * «BadRequest», «Timeout» o un 500 del adquirente no son problemas del
 * cliente, y pedirle que «verifique los datos o intente con otra tarjeta» lo
 * manda a dar vueltas por algo que nunca va a poder arreglar — y encima le
 * hace dudar de su tarjeta. Lo único que de verdad necesita saber es que no se
 * le cobró.
 */
export const MENSAJE_FALLO_PASARELA =
  'El pago no se pudo completar por un problema de la pasarela, no de tu tarjeta. No se te hizo ningún cargo. Intenta de nuevo en unos minutos.'

function pasoAutorizacion(transaccion: unknown): string {
  const tx = (transaccion ?? {}) as Record<string, unknown>
  const pasos = Array.isArray(tx.Steps) ? tx.Steps : []
  let ultima = ''
  for (const crudo of pasos) {
    if (!crudo || typeof crudo !== 'object') continue
    const p = crudo as Record<string, unknown>
    const auth = p.AuthorizationCode ?? p.authorizationCode ?? p.ApprovalCode ?? p.approvalCode
    if (auth != null && String(auth).trim()) ultima = String(auth).trim()
  }
  return ultima
}

/**
 * Interpreta la respuesta del Purchase (manual v1.9 §7.2 · §11.5 · §11.7 · §12.4).
 *
 * Ante la duda NO aprueba: activar producto por una respuesta ambigua es
 * regalar mercancía, y es un error que solo se descubre cuadrando la caja.
 */
export function interpretarCompraToken(resp: unknown): ResultadoCompraToken {
  const raw = (resp ?? {}) as Record<string, unknown>
  // Las respuestas reales vienen envueltas en { Response, Errors } (confirmado
  // en vivo); las pruebas y variantes viejas pueden venir planas.
  const { datos: r, errores } = desenvolverRespuesta(raw)
  const tx = (r.Transaction && typeof r.Transaction === 'object' ? r.Transaction : {}) as Record<
    string,
    unknown
  >

  const s = (v: unknown) => (v == null ? '' : String(v)).trim()
  // El paso que cortó la cadena: la única parte de la respuesta que dice QUÉ
  // salió mal. Ver `pasoQueFallo`.
  const paso = pasoQueFallo(tx)
  // Distintos nombres posibles del código de respuesta según la versión.
  const codigo =
    s(r.ResponseCode) ||
    s(tx.ResponseCode) ||
    (paso?.codigo ?? '') ||
    s(r.IsoCode) ||
    s(r.IsoResponseCode) ||
    s(r['response-code'])
  const aprobadaBool = r.Approved === true || r.approved === true || r.IsApproved === true
  const codigoOk = codigo === '00' || codigo === '000'

  // El estado final de la transacción (§12.4). Es el dato más fiable de todos:
  // manda sobre cualquier otro indicio. Un 2 (Pending) o un 3 (Preauthorized)
  // NO son cobros — el dinero aún no está — y aprobar ahí entregaría producto
  // sin haber cobrado.
  const estadoTx = Number(
    tx.TransactionStatusId ?? r.TransactionStatusId ?? tx.TransactionStatus ?? NaN
  )
  const estadoConocido = Number.isFinite(estadoTx)
  const estadoAprueba = estadoTx === TRANSACTION_STATUS.APROBADA

  // v1.9 §11.7: la aprobación viene en `Transaction.ApprovalCode` y `Steps[].AuthorizationCode`.
  const autorizacion =
    s(tx.ApprovalCode) ||
    s(r.ApprovalCode) ||
    s(r.AuthorizationCode) ||
    s(tx.AuthorizationCode) ||
    pasoAutorizacion(tx) ||
    s(r.Authorization) ||
    s(r['approval-code']) ||
    s(r.RRN) ||
    null

  const purchaseId = s(r.PurchaseId ?? r.purchaseId) || null
  const transactionId = s(tx.TransactionID ?? tx.TransactionId ?? r.TransactionID ?? r.transactionId) || null
  const threeDsCrudo =
    r.ThreeDS && typeof r.ThreeDS === 'object'
      ? (r.ThreeDS as Record<string, unknown>)
      : r.threeDS && typeof r.threeDS === 'object'
        ? (r.threeDS as Record<string, unknown>)
        : null
  const threeDS = threeDsCrudo
    ? {
        status: s(threeDsCrudo.Status ?? threeDsCrudo.status) || null,
        eci: s(threeDsCrudo.Eci ?? threeDsCrudo.eci) || null,
        route: s(threeDsCrudo.Route ?? threeDsCrudo.route) || null,
      }
    : null

  // Con errores del proveedor NUNCA se aprueba, diga lo que diga el resto. Un
  // paso fallido tampoco puede convivir con una aprobación.
  const aprobada =
    errores.length === 0 &&
    !paso &&
    (estadoConocido
      ? estadoAprueba
      : aprobadaBool || codigoOk || Boolean(autorizacion))

  const motivo = aprobada ? null : motivoDelRechazo({ errores, estadoTx, codigo, paso, r })

  return {
    aprobada,
    autorizacion: autorizacion || null,
    // El código técnico del paso se conserva aunque no se le enseñe al
    // cliente: es lo que hay que mandarle a CardNET cuando toca reclamar.
    codigo: codigo || (aprobada ? '00' : ''),
    motivo,
    purchaseId,
    transactionId,
    threeDS,
    requiereActivacion:
      !aprobada && (exigeActivacionPrimero(errores) || motivo === MENSAJE_ACTIVACION_PENDIENTE),
  }
}

/** Elige QUÉ se le dice al cliente, en orden de cuánta información aporta. */
function motivoDelRechazo(input: {
  errores: { codigo: string; mensaje: string }[]
  estadoTx: number
  codigo: string
  paso: PasoTransaccion | null
  r: Record<string, unknown>
}): string {
  const { errores, estadoTx, codigo, paso, r } = input
  // 1. Un error explícito del servicio (p. ej. PR001, token sin activar).
  if (errores.length > 0 && errores[0].mensaje) {
    return mensajeDeError(errores[0].codigo, errores[0].mensaje)
  }
  // 2. Estados que no son rechazos y necesitan otra explicación (§10.6).
  if (estadoTx === TRANSACTION_STATUS.PENDIENTE) {
    return 'El pago quedó pendiente de confirmación. No cierres la app; te avisaremos.'
  }
  if (estadoTx === TRANSACTION_STATUS.PREAUTORIZADA) {
    return 'El pago quedó reservado pero sin cobrar. Contacta al comercio.'
  }
  // 3. Un código del emisor (§9.2): se traduce a algo accionable.
  if (esCodigoDeEmisor(codigo)) return mensajeCompra(codigo, r)
  // 4. El paso falló con un código TÉCNICO («BadRequest», «Timeout»): el
  //    problema no es la tarjeta del cliente y no se le debe decir que lo es.
  if (paso) return MENSAJE_FALLO_PASARELA
  return mensajeCompra(codigo, r)
}

/**
 * Texto de la tarjeta que espera su código de activación (§3.1.1 operativo).
 *
 * Se comparte con `cardnetToken.ts`: al cliente le tiene que llegar lo mismo
 * llegue por donde llegue el fallo — cobrando con el token del widget, o
 * cobrando con el perfil que se consulta después.
 *
 * ────────────────────────────────────────────────────────────────────────────
 * LAS DOS FRASES QUE SE AÑADIERON, Y POR QUÉ
 *
 * El texto anterior decía dónde estaba el código —«en la descripción de ese
 * cargo»— y era cierto. Aun así, quien lo leía se quedaba esperando un SMS.
 *
 * El motivo es que el cliente ACABA de pasar por el 3DS de su banco dentro de
 * la ventana de captura, con su mensaje de verdad y su clave de verdad. Cuando
 * media pantalla después se le pide «un código», lo natural es esperar otro
 * mensaje. Y mientras espera, no mira el movimiento; y el movimiento es el
 * único sitio donde ese código existe.
 *
 * Así que ahora el texto dice las dos cosas que faltaban, las dos negativas:
 *
 *   · NO llega por mensaje. Hay que ir a mirar.
 *   · NO es inmediato: el código aparece cuando el cargo se ASIENTA, que puede
 *     ser horas. Sin esto, quien mira el banco a los treinta segundos, no ve
 *     nada y concluye que el pago se rompió.
 *
 * Lo comprobó el dueño de la plataforma sobre su propia integración: esperó un
 * mensaje que no existe. Si le pasa a quien la construyó, le pasa a cualquiera.
 *
 * AQUÍ NO VA EL EJEMPLO DEL CARGO, y no es un descuido. El ejemplo literal
 * («Cardnet:…») nombra al procesador, y para el cliente todo lo hace MembeGo
 * —lo vigila `tests/cardnet-tokens.test.ts`—. La excepción existe, pero es de
 * la PANTALLA de activación, que enseña el recuadro de «así aparece en tu app
 * del banco»: ahí el nombre no es una filtración, es lo que su banco le va a
 * mostrar, y sin él estaría buscando a ciegas. Este texto, en cambio, viaja a
 * sitios donde no hay recuadro que lo justifique.
 */
export const MENSAJE_ACTIVACION_PENDIENTE =
  'Tu tarjeta quedó registrada y falta un último paso para verificarla. ' +
  'Tu banco le hizo un cargo de RD$1.00, y el código de 6 caracteres viene dentro de la DESCRIPCIÓN de ese cargo. ' +
  'No llega por mensaje ni por correo: hay que abrirlo en el detalle del movimiento, en la app del banco. ' +
  'Puede tardar de unos minutos a varias horas en aparecer, así que si todavía no está, vuelve más tarde: tu tarjeta te sigue esperando aquí.'

/**
 * NORMALIZA lo que el cliente teclea como código de activación (§4.1.2.3).
 *
 * En el estado de cuenta el código aparece como «Cardnet:Z2R78V», y la gente
 * copia y pega la línea entera, con el prefijo, con espacios, en minúsculas.
 * Rechazar eso por formato sería castigar al que siguió las instrucciones al
 * pie de la letra. Se admite todo lo anterior y se reduce a los 6 caracteres
 * alfanuméricos en mayúsculas que CardNET espera.
 *
 * @returns el código listo para enviar, o `null` si tras limpiar no quedan
 *   exactamente 6 caracteres alfanuméricos.
 */
export function normalizarCodigoActivacion(entrada: string): string | null {
  const limpio = entrada
    .replace(/cardnet/gi, '')
    .replace(/[^a-z0-9]/gi, '')
    .toUpperCase()
  return /^[A-Z0-9]{6}$/.test(limpio) ? limpio : null
}

/**
 * Traduce el error del proveedor a algo que el cliente pueda ACCIONAR.
 *
 * «El token no está activo» es técnicamente exacto e inútil para quien acaba
 * de digitar su tarjeta: no dice qué es un token, ni qué hacer. Detrás de esa
 * frase está el flujo de activación del §4.1.2.3, que sí se puede explicar.
 */
function mensajeDeError(codigo: string, mensaje: string): string {
  // `PR001` es el código que devuelve el Purchase cuando el medio de pago
  // existe pero no está habilitado (confirmado en vivo, 05/08/2026). Se empareja
  // por código antes que por texto: el texto puede cambiar de redacción o de
  // idioma, el código no.
  if (codigo === 'PR001' || codigo === 'TK014' || codigo === 'CS012') return MENSAJE_ACTIVACION_PENDIENTE
  if (/token.*(no|sin).*activ|activ.*pendiente|not.*activ/i.test(mensaje)) {
    return MENSAJE_ACTIVACION_PENDIENTE
  }
  return mensaje
}

/**
 * Mensaje para el cliente cuando el cobro no pasa. Se apoya en el código si es
 * conocido; si no, un genérico que no expone detalle del emisor.
 */
function mensajeCompra(codigo: string, r: Record<string, unknown>): string {
  // Códigos de respuesta de la transacción — MANUAL §9.2. Se traducen a algo
  // que el cliente pueda ACCIONAR; el texto técnico del emisor no se muestra.
  const conocidos: Record<string, string> = {
    '05': 'Tu banco rechazó la tarjeta.',
    '14': 'El número de tarjeta no es válido.',
    '33': 'La tarjeta está vencida.',
    '39': 'El número de tarjeta no es válido.',
    '41': 'Tarjeta reportada. Contacta a tu banco.',
    '42': 'Cuenta inválida. Contacta a tu banco.',
    '43': 'Tarjeta reportada. Contacta a tu banco.',
    '51': 'Fondos insuficientes.',
    '52': 'Cuenta inválida. Contacta a tu banco.',
    '53': 'Cuenta inválida. Contacta a tu banco.',
    '54': 'La tarjeta está vencida.',
    '56': 'Cuenta inválida. Contacta a tu banco.',
    '57': 'Tu banco no permite este tipo de transacción.',
    '58': 'Tu banco no permite esta transacción.',
    '60': 'Contacta a tu banco para autorizar el pago.',
    '61': 'Superaste el límite de tu tarjeta.',
    '62': 'Tarjeta restringida por tu banco.',
    '65': 'Superaste el límite de intentos. Intenta más tarde.',
    '66': 'Contacta a tu banco para autorizar el pago.',
    '75': 'Superaste los intentos de PIN. Contacta a tu banco.',
    '78': 'Tu banco necesita activar la tarjeta primero.',
    '79': 'Tu banco rechazó el pago.',
    '81': 'PIN inválido.',
    '82': 'Tu tarjeta requiere PIN para esta compra.',
    '91': 'Tu banco no está disponible ahora. Intenta en unos minutos.',
    '94': 'Este pago ya se procesó. Revisa tus movimientos antes de reintentar.',
    '96': 'Error del sistema. Intenta de nuevo en un momento.',
    '97': 'Tu banco no está disponible ahora. Intenta más tarde.',
    '98': 'Excediste el límite de la tarjeta.',
    '99': 'El código de seguridad (CVV) no es correcto.',
  }
  if (codigo && conocidos[codigo]) return conocidos[codigo]
  const msg = (r.ResponseMessage ?? r.Message ?? '') as string
  // Solo se usa el mensaje de la plataforma si es corto y no técnico.
  if (typeof msg === 'string' && msg.length > 0 && msg.length <= 60) return msg
  return 'No se pudo procesar el pago. Verifica los datos o intenta con otra tarjeta.'
}

/**
 * Quita datos sensibles antes de loguear la respuesta como evidencia. Un token
 * de CardNET no es un número de tarjeta, pero sí permite cobrar: no debe quedar
 * en logs en claro. Enmascara cualquier clave que parezca token/tarjeta.
 */
export function sinSensibles(obj: Record<string, unknown>): Record<string, unknown> {
  const salida: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(obj)) {
    const kl = k.toLowerCase()
    if (
      kl.includes('token') ||
      kl.includes('card') ||
      kl.includes('pan') ||
      kl.includes('cvv') ||
      kl === 'acctnumber'
    ) {
      salida[k] = typeof v === 'string' && v.length > 4 ? `***${v.slice(-4)}` : '***'
    } else {
      salida[k] = sinSensiblesValor(v)
    }
  }
  return salida
}

/**
 * LAS LISTAS TAMBIÉN SE RECORREN. Antes no: `!Array.isArray(v)` las dejaba
 * pasar enteras, y la respuesta del Customer trae los tokens justo dentro de
 * una lista —`PaymentProfiles: [{ Token: "CT__…" }]`—. El resultado es que el
 * diagnóstico `?expediente=` y el `?perfiles=1` devolvían el token de la
 * tarjeta EN CLARO, y así acabó pegado en un chat. Un token de CardNET no es
 * el número de tarjeta, pero con la llave privada cobra: no puede salir de
 * aquí sin enmascarar. Se vio en producción el 06-10-2026.
 */
function sinSensiblesValor(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sinSensiblesValor)
  if (v && typeof v === 'object') return sinSensibles(v as Record<string, unknown>)
  return v
}

/** Código de moneda de la República Dominicana para el Purchase. */
export const MONEDA_DOP_TOKENS = 'DOP'

/**
 * Largo de la referencia que viaja en `Order`, `Invoice` y `UniqueID`.
 *
 * Nuestros ids son cuid de 25 caracteres. El objeto Purchase los acepta —los
 * devuelve intactos— pero el Purchase es solo el primer tramo: con esos datos
 * CardNET arma después la autorización hacia el adquirente, que es otro
 * sistema y tiene campos mucho más estrechos. Ese segundo tramo es el que
 * respondió `BadRequest`.
 *
 * Que los campos de esta familia tienen límites lo dice la propia respuesta:
 * mandamos un `UniqueID` de 25 caracteres y CardNET lo archivó como cadena
 * VACÍA, sin avisar. Doce caracteres caben en cualquier especificación de
 * adquirente conocida, y acortar no cuesta nada.
 *
 * HIPÓTESIS, no certeza: la causa del `BadRequest` la confirma CardNET con el
 * `PurchaseId`. Esto solo elimina un sospechoso que sale gratis eliminar.
 */
export const LARGO_REFERENCIA_COBRO = 12

/**
 * Referencia corta y limpia del cobro, derivada del id del intento.
 *
 * Se toman los ÚLTIMOS caracteres, no los primeros: en un cuid el principio es
 * marca de tiempo y contador —casi idénticos entre filas creadas seguidas— y
 * el final es la parte aleatoria. Cortar por delante daría referencias que
 * chocan justo entre los cobros más cercanos en el tiempo.
 *
 * Conciliar sigue siendo directo, porque es un sufijo del id:
 *   select * from pago_intentos where id like '%' || 'l404dwib9e1k';
 */
export function referenciaCobro(id: string): string {
  const limpio = (id ?? '').replace(/[^A-Za-z0-9]/g, '')
  return limpio.slice(-LARGO_REFERENCIA_COBRO) || 'MEMBEGO'
}

// ── CustomerId atado a su cuenta de CardNET ─────────────────────────────────
//
// Un CustomerId solo vale dentro de la cuenta que lo emitió. CardNET entrega
// juegos de llaves distintos (pruebas con y sin autenticación 3DS, producción),
// y CADA JUEGO ES UNA CUENTA. Si se cambia de juego y se reutiliza el id
// guardado, la ventana de captura se abre con un `session_id` que la cuenta
// nueva no reconoce: `INTERNAL_SERVER_ERROR`, sin ninguna pista de que el
// culpable es un dato viejo en la base.
//
// Por eso el id se guarda etiquetado con la cuenta: `<huella>:<customerId>`.
// Al leerlo, si la etiqueta no corresponde a las llaves actuales, se ignora y
// se registra un Customer nuevo. Es autocurativo: cambiar de llaves no exige
// tocar la base a mano.

/**
 * Huella corta de la cuenta, derivada de LAS DOS llaves.
 *
 * Con solo la pública, la etiqueta puede mentir: el Customer lo crea la llave
 * PRIVADA, así que un par mezclado (pública de una cuenta, privada de otra)
 * guardaba un cliente de la cuenta A rotulado como de la B. Al arreglar el
 * par, la etiqueta seguía «coincidiendo» y se reutilizaba un id que la cuenta
 * buena no reconoce — `TK011 El Cliente especificado no es válido`. Pasó.
 *
 * Incluyendo ambas, cualquier cambio en cualquiera de las dos invalida la
 * etiqueta, que es exactamente lo que se quiere.
 */
function huellaCuenta(publicKey: string, privateKey: string): string {
  let h = 0
  for (const c of `${publicKey.trim()}|${privateKey.trim()}`) h = (h * 31 + c.charCodeAt(0)) | 0
  return (h >>> 0).toString(36)
}

/** Etiqueta el CustomerId con la cuenta que lo emitió, para poder guardarlo. */
export function marcarCustomerIdConCuenta(
  customerId: string,
  publicKey: string,
  privateKey: string
): string {
  return `${huellaCuenta(publicKey, privateKey)}:${customerId}`
}

/**
 * Lee el CustomerId guardado SOLO si pertenece a la cuenta vigente.
 *
 * Un valor sin etiqueta viene de antes de este cambio: no se puede saber de
 * qué cuenta es, así que se descarta. Registrar un Customer de más es barato;
 * abrir una ventana muerta cuesta una sesión de depuración.
 */
export function leerCustomerIdDeCuenta(
  guardado: string | null | undefined,
  publicKey: string,
  privateKey: string
): string | null {
  const v = guardado?.trim()
  if (!v) return null
  const sep = v.indexOf(':')
  if (sep <= 0) return null
  if (v.slice(0, sep) !== huellaCuenta(publicKey, privateKey)) return null
  return v.slice(sep + 1) || null
}

/**
 * El CustomerId guardado, PELADO, para consultarlo en CardNET o compararlo con
 * el de una tarjeta guardada. Nunca se manda al proveedor el valor de la base
 * tal cual: lleva la etiqueta de cuenta (`<huella>:<id>`) y CardNET no la
 * conoce — respondía como si el cliente no existiera.
 *
 * Tres casos:
 *  - etiquetado con la cuenta vigente → el id;
 *  - etiquetado con OTRA cuenta → null (ese Customer no existe en esta);
 *  - sin etiqueta → el valor tal cual. Es de antes de que existiera la
 *    etiqueta, y quien lo tiene así es justo el cliente que solo paga con su
 *    tarjeta guardada y nunca volvió a abrir la ventana de captura.
 *
 * Es más tolerante que `leerCustomerIdDeCuenta` a propósito. Aquella decide si
 * se ABRE una ventana de captura con el id (donde un id viejo mata la ventana
 * sin explicación) y por eso descarta lo que no puede atribuir. Esta solo lee:
 * con un id que no sirve, el proveedor responde vacío y el flujo lo trata como
 * «sin tarjeta».
 */
export function customerIdUtilizable(
  guardado: string | null | undefined,
  publicKey: string,
  privateKey: string
): string | null {
  const v = guardado?.trim()
  if (!v) return null
  if (!v.includes(':')) return v
  return leerCustomerIdDeCuenta(v, publicKey, privateKey)
}

/**
 * ¿Esto es una IP que se pueda mandar al antifraude?
 *
 * Importa porque el identificador del cliente vale la cadena `'unknown'`
 * cuando la petición no trae `x-forwarded-for`. Mandar `CustomerIP: "unknown"`
 * es un dato con formato inválido, y un rechazo por validación llega al
 * cliente con la misma cara que una tarjeta sin fondos: "declinada". Mejor
 * omitir el campo que mentir en él.
 */
export function esIpValida(valor: string): boolean {
  const v = (valor ?? '').trim()
  if (!v || v === 'unknown') return false
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(v)
  if (ipv4) return ipv4.slice(1).every((n) => Number(n) <= 255)
  // IPv6: basta con que sea plausible (hex y dos puntos); CardNET valida el resto.
  return v.includes(':') && /^[0-9a-f:.]+$/i.test(v)
}

/**
 * PERFIL DE PAGO (tarjeta registrada) dentro de la consulta del Customer.
 *
 * CONFIRMADO POR CARDNET: "al consultar el cliente hay un objeto en el JSON
 * llamado PaymentProfiles donde puede encontrar el token". Este es el camino
 * OFICIAL para obtener el token tras la captura hospedada — el servidor
 * consulta al proveedor, sin depender de que el navegador reciba nada.
 */
export interface PerfilPagoCardnet {
  paymentProfileId: string | null
  token: string | null
  marca: string | null
  ultimos4: string | null
  /**
   * ¿El medio de pago está habilitado para cobrar?
   *
   * MANUAL §4.1.2.2 punto 12: «deberá verificar que el objeto PaymentProfile
   * podrá estar marcado como **deshabilitado (Enabled=false)**, por lo que
   * para que dicho perfil (Token) pueda ser utilizado, deberá ser activado».
   *
   * Con las llaves CON autenticación 3DS, la tarjeta recién capturada nace
   * `Enabled: false`: CardNET hace un microcargo de RD$1.00 y el cliente debe
   * ingresar el código de 6 dígitos que le muestra su banco (§4.1.2.3). Cobrar
   * con un perfil deshabilitado no funciona, y el fallo no dice por qué.
   *
   * Si el campo no viene, se asume habilitado: es lo que ocurre con las llaves
   * SIN autenticación, donde el token queda activo solo.
   */
  habilitado: boolean
  vencMes?: number | null
  vencAnio?: number | null
  /** Primeros 6 dígitos (v1.9 §11.2, trazabilidad de reclamos §7.2.1). */
  bin?: string | null
  /** Nombre del tarjetahabiente (v1.9 §11.2). */
  titular?: string | null
  /** Banco emisor cuando CardNET lo informa (v1.9 §11.2). */
  bancoEmisor?: string | null
  /** Identificador de marca/medio de pago (v1.9 §12.5: 1 Visa, 2 MC, 3 Amex). */
  paymentMediaId?: number | null
}

/** Saca los perfiles de pago de la respuesta de `GET /Customer/{id}`. */
/**
 * EL PERFIL QUE ESTÁ ESPERANDO SU CÓDIGO DE ACTIVACIÓN, si hay alguno.
 *
 * SOLO PUEDE SER EL ÚLTIMO DE LA LISTA. Ningún otro.
 *
 * Un Customer acumula un perfil por cada vez que se registró la tarjeta, y
 * CardNET no los limpia: un cliente de pruebas llega a tener once. El que le
 * importa al cliente es SIEMPRE el que acaba de meter —el último—, porque el
 * cargo de RD$1.00 que tiene delante en la app del banco es el de ESE perfil y
 * el código sirve solo para él.
 *
 * ESTA FUNCIÓN ELEGÍA MAL, y así se vio en producción (Customer 112001):
 *
 *     …  121136  Enabled: false   ← se intentaba activar ESTE
 *        121299  Enabled: true    ← el que el cliente acababa de registrar
 *
 * Filtraba primero los deshabilitados y tomaba el último de ESOS, así que
 * cuando el perfil nuevo ya estaba habilitado se iba a por uno viejo y
 * abandonado. El cliente tecleaba el código correcto de su tarjeta nueva y
 * CardNET lo rechazaba —con razón: era el código de otro perfil—. Mientras
 * tanto el cobro, que sí usa «el último de la lista», cobraba bien. De ahí el
 * cuadro entero: espera larga, errores incomprensibles y el pago aplicándose
 * igual.
 *
 * Si el último está habilitado, NO hay nada que activar y esta función lo dice
 * devolviendo `null`. Quien llama debe entenderlo como «la tarjeta ya está
 * lista», no como «no hay tarjeta».
 *
 * El criterio vive aquí y en un solo sitio a propósito: lo consultan la
 * activación, el aviso de «tienes una tarjeta esperando» y la sonda de
 * diagnóstico. Si cada uno eligiera por su cuenta, el aviso enseñaría los
 * últimos 4 de una tarjeta y se activaría otra — sin que ninguna pantalla lo
 * delatara.
 *
 * @returns el último perfil si está deshabilitado; `null` si no hay perfiles o
 *   si el último ya está habilitado.
 */
export function perfilPendienteDeActivar(
  perfiles: PerfilPagoCardnet[]
): PerfilPagoCardnet | null {
  const ultimo = perfiles[perfiles.length - 1]
  if (!ultimo) return null
  return ultimo.habilitado ? null : ultimo
}

/**
 * ¿SON EL MISMO PERFIL DE PAGO? Se usa para reconocer una tarjeta después de
 * una llamada que pudo haberla cambiado.
 *
 * Se compara por `PaymentProfileId` cuando los dos lo traen, y por `Token`
 * cuando no. Antes se comparaba SOLO por `PaymentProfileId`, y ese campo puede
 * venir nulo: cuando venía nulo en un lado, la tarjeta «dejaba de ser ella
 * misma» y el código concluía que había desaparecido.
 */
export function mismoPerfilCardnet(
  a: Pick<PerfilPagoCardnet, 'paymentProfileId' | 'token'>,
  b: Pick<PerfilPagoCardnet, 'paymentProfileId' | 'token'>
): boolean {
  if (a.paymentProfileId && b.paymentProfileId) {
    return a.paymentProfileId === b.paymentProfileId
  }
  if (a.token && b.token) return a.token === b.token
  return false
}

export function extraerPerfiles(json: Record<string, unknown>): PerfilPagoCardnet[] {
  const { datos } = desenvolverRespuesta(json)
  const crudos = datos.PaymentProfiles ?? datos.paymentProfiles ?? datos.Profiles
  if (!Array.isArray(crudos)) return []
  return crudos
    .filter((p): p is Record<string, unknown> => Boolean(p) && typeof p === 'object')
    .map((p) => {
      const s = (...ks: string[]) => {
        for (const k of ks) {
          const v = p[k]
          if (typeof v === 'string' && v.trim()) return v.trim()
          if (typeof v === 'number') return String(v)
        }
        return null
      }
      // Los últimos 4 pueden venir como campo propio o dentro del número
      // enmascarado (p. ej. "411111******1111").
      const enmascarado = s('CardNumber', 'MaskedNumber', 'Number', 'CardMasked')
      const ultimos4 =
        s('LastFour', 'Last4', 'last4') ??
        (enmascarado ? enmascarado.replace(/[^0-9]/g, '').slice(-4) || null : null)
      // Solo un `false` explícito deshabilita. Un campo ausente no puede
      // bloquear un cobro que sí habría pasado.
      const enabled = p.Enabled ?? p.enabled ?? p.IsEnabled
      const expiration = s('Expiration', 'CardExpiration', 'expiration')
      const vencMesRaw = s('CardExpMonth', 'ExpirationMonth')
      const vencAnioRaw = s('CardExpYear', 'ExpirationYear')
      const expiracion = expiration?.match(/^(\d{4})(\d{2})$/)
      const vencMes = Number(vencMesRaw ?? expiracion?.[2])
      const vencAnio = Number(vencAnioRaw ?? expiracion?.[1])
      const binRaw = s('Bin', 'bin')
      const paymentMediaRaw = Number(s('PaymentMediaId', 'paymentMediaId') ?? NaN)
      return {
        paymentProfileId: s('PaymentProfileId', 'ProfileId', 'Id', 'id'),
        token: s('Token', 'TrxToken', 'PWToken', 'token'),
        marca: s('Brand', 'CardBrand', 'CardType', 'Franchise'),
        ultimos4,
        habilitado: enabled !== false && enabled !== 'false',
        vencMes: Number.isInteger(vencMes) && vencMes >= 1 && vencMes <= 12 ? vencMes : null,
        vencAnio: Number.isInteger(vencAnio) && vencAnio >= 2000 ? vencAnio : null,
        bin: binRaw && /^\d{6,8}$/.test(binRaw) ? binRaw : null,
        titular: s('CardOwner', 'Owner', 'cardOwner'),
        bancoEmisor: s('IssuerBank', 'issuerBank'),
        paymentMediaId: Number.isInteger(paymentMediaRaw) && paymentMediaRaw > 0 ? paymentMediaRaw : null,
      }
    })
    .filter((p) => Boolean(p.token || p.paymentProfileId))
}

/** Devolución normalizada de `Response.RefundList` (v1.9 §9.3, §11.9). */
export interface DevolucionCardnetItem {
  refundId: string | null
  amountCents: number | null
  status: string | null
  approvalCode: string | null
  created: string | null
}

/** Extrae y normaliza `RefundList` desde la respuesta de `refund` / `refund_settled` / `GET /purchase/{id}`. */
export function interpretarDevoluciones(json: unknown): DevolucionCardnetItem[] {
  const raw = (json && typeof json === 'object' ? json : {}) as Record<string, unknown>
  const { datos } = desenvolverRespuesta(raw)
  const lista = datos.RefundList ?? datos.refundList
  if (!Array.isArray(lista)) return []
  return lista
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
    .map((item) => {
      const s = (v: unknown) => (v == null ? '' : String(v)).trim() || null
      const amount = Number(item.Amount ?? item.amount ?? NaN)
      return {
        refundId: s(item.RefundId ?? item.refundId),
        amountCents: Number.isFinite(amount) ? Math.round(amount) : null,
        status: s(item.Status ?? item.status),
        approvalCode: s(item.ApprovalCode ?? item.approvalCode),
        created: s(item.Created ?? item.created),
      }
    })
}

/** Indica si una compra ya fue capturada tras `commit` buscando el paso `CardNet Checkout` (v1.9 §7.6.2). */
export function tienePasoCheckout(json: unknown): boolean {
  const raw = (json && typeof json === 'object' ? json : {}) as Record<string, unknown>
  const { datos } = desenvolverRespuesta(raw)
  const tx = (datos.Transaction && typeof datos.Transaction === 'object' ? datos.Transaction : {}) as Record<string, unknown>
  const pasos = Array.isArray(tx.Steps) ? tx.Steps : []
  return pasos.some((p) => {
    if (!p || typeof p !== 'object') return false
    const nombre = String((p as Record<string, unknown>).Step ?? '').trim().toLowerCase()
    return nombre.includes('cardnet checkout')
  })
}

/**
 * Variantes de MAYÚSCULA/minúscula del primer segmento de la ruta.
 *
 * El servicio no es consistente: el manual y el Postman escriben `/Customer`,
 * pero el ambiente de pruebas responde 200 a `/customer`, y la otra grafía
 * puede devolver 404. Un 404 hace que se descarte el host entero y la llamada
 * termine sin respuesta — el síntoma es un 502 nuestro con el mensaje «No se
 * pudo iniciar la ventana de pago», que no dice nada de la causa real.
 *
 * En vez de apostar por una grafía, se prueban las dos.
 */
/**
 * ¿Vale la pena repetir la llamada con la otra grafía de la ruta?
 *
 * `404` sí: la ruta no existe, así que del otro lado no se ejecutó NADA y
 * repetir es gratis.
 *
 * `0` (sin respuesta: timeout, DNS, conexión cortada) depende de qué se estaba
 * llamando. En una consulta, repetir es inofensivo. En un COBRO no: el servidor
 * puede haber recibido y procesado el Purchase y habérsele caído la respuesta
 * de vuelta — repetirlo es la receta exacta para cobrarle dos veces al cliente.
 * Ahí se prefiere quedarse sin saber antes que duplicar el cargo.
 */
export function reintentarConOtraGrafia(status: number, esCobro: boolean): boolean {
  if (status === 404) return true
  if (status === 0) return !esCobro
  return false
}

export function variantesDeRuta(path: string): string[] {
  const m = /^\/([^/]+)(.*)$/.exec(path)
  if (!m) return [path]
  const [, seg, resto] = m
  const otra =
    seg[0] === seg[0].toLowerCase()
      ? seg[0].toUpperCase() + seg.slice(1)
      : seg[0].toLowerCase() + seg.slice(1)
  return otra === seg ? [path] : [path, `/${otra}${resto}`]
}
