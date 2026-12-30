import 'server-only'
import { conEmpresa } from '@/lib/tenant'
import { logErrorBd } from '@/lib/prisma-errors'
import { tieneCapacidad } from '@/modules/capacidades/resolver'
import { esEmpresaDemo } from '@/modules/demo'
import {
  getTokensConfig,
  cardnetTokensConfigurado,
  cobrarConToken,
  consultarClienteCardnet,
  activarPerfilCardnet,
  usarPurchase3ds,
} from '@/lib/payments/cardnet-tokens'
import {
  iniciarCobroCon3DS,
  type DeviceDataNavegador,
} from '@/modules/pagos/cardnet3dsToken'
import {
  MENSAJE_ACTIVACION_PENDIENTE,
  mismoPerfilCardnet,
  perfilPendienteDeActivar,
  type PerfilPagoCardnet,
} from '@/lib/payments/cardnet-tokens-core'
import { crearIntento, confirmarIntento } from '@/modules/pagos/intentos'
import { montoDeObjetivo, type ObjetivoPago } from '@/modules/pagos/cardnet3ds'
import { cardnetDisponible } from '@/modules/pagos/cardnetTokenGate'
import { customerIdGuardadoUtilizable } from '@/lib/payments/cardnet-customer-guardado'
import { stablePurchaseId } from '@/modules/pagos/cardnetClientCore'
import { MENSAJE_EN_VERIFICACION, cobroWebQuedoEnDuda } from '@/modules/pagos/cobroWebPolitica'
import { marcarCobroWebEnDuda } from '@/modules/pagos/cobroWebDudosoStore'
import { conciliarCobroWebEnDuda, revisarCobroWebPrevio } from '@/modules/pagos/cobroWebDudoso'

/**
 * ORQUESTACIÓN DEL COBRO CON TARJETA HOSPEDADA (CardNET Tokenización).
 *
 * El navegador abre el iframe de CardNET, el cliente digita la tarjeta ALLÁ, y
 * nos devuelve un TOKEN. Este módulo recibe ese token y cobra. La tarjeta nunca
 * llega aquí — por eso este flujo es mucho más simple y seguro que el directo
 * (`cardnet3ds.ts`): no hay 3DS que orquestar (lo hace el iframe), no hay PAN.
 *
 * GARANTÍAS (las mismas del flujo directo):
 *  1. EL MONTO SALE DE LA BASE, NUNCA DEL NAVEGADOR (`montoDeObjetivo`).
 *  2. SOLO CARTOWN: capacidad `PAGO_CARDNET` + no empresa demo.
 *  3. IDEMPOTENCIA: activa una sola vez (`confirmarIntento`).
 *  4. EL TOKEN NO SE GUARDA (en Fase 1). Se usa para el cobro y se descarta.
 */

export type CobroTokenResultado =
  | { estado: 'aprobado'; compraId: string | null; membershipId: string | null; perfil?: PerfilCobrado | null }
  /** Respuesta HTTP 201 de `Purchase3DS` (v1.9 §8.4): redirigir ventana completa al banco. */
  | { estado: 'reto_3ds'; challengeUrl: string; challengeToken: string; intentoId: string }
  | { estado: 'pendiente_activacion'; motivo: string; ultimos4: string | null }
  | { estado: 'en_verificacion'; motivo: string }
  | { estado: 'rechazado'; motivo: string }
  | { estado: 'error'; motivo: string }

/** Lo que lee quien ya pagó y todavía espera su producto. Tampoco invita a pagar otra vez. */
const MENSAJE_PAGO_RECIBIDO =
  'Ya recibimos tu pago y estamos activando tu compra. No pagues de nuevo. Si en unos minutos no la ves activa, escríbele al negocio.'

/** ¿Puede esta empresa cobrar con tarjeta hospedada ahora mismo? */
export async function puedeCobrarToken(companyId: string): Promise<boolean> {
  const credencialesCompletas = cardnetTokensConfigurado()
  if (!credencialesCompletas) return false
  const [capacidad, demo] = await Promise.all([
    tieneCapacidad(companyId, 'PAGO_CARDNET').catch(() => false),
    esEmpresaDemo(companyId),
  ])
  return cardnetDisponible({
    capacidadActiva: capacidad,
    credencialesCompletas,
    empresaDemo: demo,
  })
}

/**
 * Resuelve el `PaymentProfile` del cliente en CardNET para completar trazabilidad
 * (`marca`, `bin`, `ultimos4`, `vencMes`, `vencAnio`) y referencias de guardado.
 */
async function resolverPerfilPorToken(input: {
  companyId: string
  clienteId: string
  emailCliente?: string | null
  customerId?: string | null
  trxToken: string
}): Promise<PerfilCobrado | null> {
  const cliente = await conEmpresa(input.companyId, (tx) =>
    tx.cliente.findUnique({
      where: { id: input.clienteId },
      select: { email: true, cardnetCustomerId: true },
    })
  ).catch(() => null)
  const resolvedCustomerId =
    input.customerId?.trim() || customerIdGuardadoUtilizable(cliente?.cardnetCustomerId)
  if (!resolvedCustomerId) return null

  const consulta = await consultarClienteCardnet(resolvedCustomerId).catch(() => null)
  if (!consulta) return null

  const emailEsperado = (input.emailCliente ?? cliente?.email ?? '').trim().toLowerCase()
  if (
    emailEsperado &&
    (!consulta.email || consulta.email.trim().toLowerCase() !== emailEsperado)
  ) {
    return null
  }

  const porToken = consulta.perfiles.find((p) => p.token && p.token === input.trxToken)
  const habilitados = consulta.perfiles.filter((p) => p.habilitado && p.token)
  const elegido = porToken ?? habilitados[habilitados.length - 1] ?? null
  if (!elegido) return null

  return {
    customerId: resolvedCustomerId,
    paymentProfileId: elegido.paymentProfileId,
    token: elegido.token,
    marca: elegido.marca,
    bin: elegido.bin ?? null,
    ultimos4: elegido.ultimos4,
    vencMes: elegido.vencMes,
    vencAnio: elegido.vencAnio,
  }
}

/**
 * Cobra un objetivo (membresía o compra) con el token del iframe. Registra el
 * intento, cobra, y activa el producto si aprobó — todo con el monto de la base.
 */
export async function cobrarObjetivoConToken(input: {
  objetivo: ObjetivoPago
  trxToken: string
  clienteIp: string
  userAgent?: string | null
  acceptHeader?: string | null
  deviceData?: DeviceDataNavegador | null
  /** Trazabilidad de la tarjeta usada cuando el llamador ya consultó el perfil (v1.9 §7.2.1). */
  tarjeta?: { marca?: string | null; bin?: string | null; ultimos4?: string | null } | null
  customerId?: string | null
  emailCliente?: string | null
  guardarTarjeta?: boolean
  paymentProfileId?: string | null
  perfilResuelto?: PerfilCobrado | null
}): Promise<CobroTokenResultado> {
  if (!getTokensConfig() || !(await puedeCobrarToken(input.objetivo.companyId))) {
    return { estado: 'error', motivo: 'El pago con tarjeta no está disponible.' }
  }
  if (!input.trxToken || input.trxToken.length < 8) {
    return { estado: 'error', motivo: 'No se recibió una tarjeta válida. Intenta de nuevo.' }
  }

  const perfilEfectivo =
    input.perfilResuelto ??
    (!input.tarjeta || input.guardarTarjeta
      ? await resolverPerfilPorToken({
          companyId: input.objetivo.companyId,
          clienteId: input.objetivo.clienteId,
          emailCliente: input.emailCliente,
          customerId: input.customerId,
          trxToken: input.trxToken,
        }).catch(() => null)
      : null)
  const tarjetaEfectiva =
    input.tarjeta ??
    (perfilEfectivo
      ? {
          marca: perfilEfectivo.marca,
          bin: perfilEfectivo.bin ?? null,
          ultimos4: perfilEfectivo.ultimos4,
        }
      : null)
  const customerIdEfectivo = input.customerId?.trim() || perfilEfectivo?.customerId || null
  const paymentProfileIdEfectivo = input.paymentProfileId ?? perfilEfectivo?.paymentProfileId ?? null

  // v1.9 cap. 8: si `CARDNET_TOKENS_USAR_3DS="true"` y el navegador envió `DeviceData`, cobrar por `Purchase3DS`.
  if (usarPurchase3ds() && input.deviceData) {
    const res3ds = await iniciarCobroCon3DS({
      objetivo: input.objetivo,
      trxToken: input.trxToken,
      clienteIp: input.clienteIp,
      userAgent: input.userAgent,
      acceptHeader: input.acceptHeader,
      deviceData: input.deviceData,
      customerId: customerIdEfectivo,
      tarjeta: tarjetaEfectiva,
      guardarTarjeta: input.guardarTarjeta === true,
      paymentProfileId: paymentProfileIdEfectivo,
    })
    if (res3ds.estado === 'aprobado') {
      return { ...res3ds, perfil: perfilEfectivo }
    }
    return res3ds
  }

  // LA PUERTA. Antes de pedir dinero: ¿hay un cobro anterior de este mismo
  // producto en curso, en duda o cobrado sin entregar? Va ANTES de calcular el
  // monto: si CardNET acaba de confirmar el cobro anterior, el producto ya está
  // entregado y «no hay nada que pagar» se leería como un rechazo.
  const customerId = customerIdEfectivo
  const puerta = await revisarCobroWebPrevio(input.objetivo, { customerId })
  if (puerta.paso === 'no_disponible') {
    return { estado: 'error', motivo: 'No se pudo comprobar el estado de tu pago. Intenta de nuevo en un momento.' }
  }
  if (puerta.paso === 'en_verificacion') return { estado: 'en_verificacion', motivo: MENSAJE_EN_VERIFICACION }
  if (puerta.paso === 'ya_cobrado') {
    if (puerta.entregaPendiente) return { estado: 'en_verificacion', motivo: MENSAJE_PAGO_RECIBIDO }
    return {
      estado: 'aprobado',
      compraId: input.objetivo.compraId ?? null,
      membershipId: input.objetivo.membershipId ?? null,
      perfil: perfilEfectivo,
    }
  }

  const monto = await montoDeObjetivo(input.objetivo)
  if (!monto.ok) return { estado: 'rechazado', motivo: monto.motivo }
  if (monto.pesos <= 0) return { estado: 'error', motivo: 'El monto a pagar no es válido.' }

  const purchaseUniqueId = stablePurchaseId()
  const intento = await crearIntento({
    companyId: input.objetivo.companyId,
    clienteId: input.objetivo.clienteId,
    proveedor: 'CARDNET',
    membershipId: input.objetivo.membershipId ?? null,
    compraId: input.objetivo.compraId ?? null,
    planDestinoId: monto.planDestinoId ?? null,
    monto: monto.pesos,
    moneda: 'DOP',
    ipAddress: input.clienteIp,
    userAgent: input.userAgent ?? null,
    canal: 'WEB',
    // Con este identificador se le puede preguntar a CardNET por ESTE cobro si
    // la respuesta no llega. También es lo que distingue un cobro con token de
    // los demás intentos web (ver `cobroWebDudosoStore.ts`).
    cardnetUniqueId: purchaseUniqueId,
    tarjeta: tarjetaEfectiva,
  })

  let cobro: Awaited<ReturnType<typeof cobrarConToken>> | null = null
  try {
    cobro = await cobrarConToken({
      trxToken: input.trxToken,
      pesos: monto.pesos,
      orden: intento.id,
      clienteIp: input.clienteIp,
      userAgent: input.userAgent,
      purchaseUniqueId,
      ...(customerId ? { customerId } : {}),
    })
  } catch (e) {
    // La llamada reventó a medias: la petición pudo haber llegado a CardNET.
    logErrorBd('pagos:cardnet-token:cobrar', e, { intentoId: intento.id })
  }

  // SIN RESPUESTA NO ES UN RECHAZO. Antes este final se guardaba como
  // «rechazado» y la pantalla decía «intenta de nuevo»: si el banco sí había
  // cobrado, el segundo intento era un segundo cargo. Ahora el intento queda en
  // duda, se le pregunta a CardNET en el momento, y mientras no conteste claro
  // no se vuelve a cobrar este producto (la puerta de arriba).
  const httpDelCobro = cobro ? (cobro.crudo as Record<string, unknown>)._http : null
  const enDuda =
    !cobro ||
    cobroWebQuedoEnDuda({
      aprobada: cobro.aprobada,
      requiereActivacion: cobro.requiereActivacion,
      codigo: cobro.codigo,
      httpStatus: typeof httpDelCobro === 'number' ? httpDelCobro : null,
      crudo: cobro.crudo,
    })
  if (enDuda) {
    const marcado = await marcarCobroWebEnDuda(input.objetivo.companyId, intento.id, cobro?.crudo ?? null)
    if (!marcado) {
      // No se pudo dejar constancia. El intento sigue `CREADO` y eso también
      // bloquea otro cobro (ver `situacionDeIntentoPrevio`), pero hay que saberlo.
      logErrorBd(
        'pagos:cardnet-token:cobro-en-duda-sin-marcar',
        new Error('Un cobro web quedó sin respuesta y no se pudo marcar en duda.'),
        { intentoId: intento.id }
      )
    }
    const conciliado = await conciliarCobroWebEnDuda(intento.id, { customerId }).catch((e) => {
      logErrorBd('pagos:cardnet-token:conciliar', e, { intentoId: intento.id })
      return 'sigue_dudosa' as const
    })
    if (conciliado === 'aprobada') {
      return {
        estado: 'aprobado',
        compraId: input.objetivo.compraId ?? null,
        membershipId: input.objetivo.membershipId ?? null,
      }
    }
    if (conciliado === 'rechazada') {
      return { estado: 'rechazado', motivo: 'La tarjeta fue rechazada.' }
    }
    return { estado: 'en_verificacion', motivo: MENSAJE_EN_VERIFICACION }
  }
  if (!cobro) return { estado: 'en_verificacion', motivo: MENSAJE_EN_VERIFICACION }

  const res = await confirmarIntento(intento.id, {
    aprobada: cobro.aprobada,
    autorizacion: cobro.autorizacion,
    motivo: cobro.motivo,
    crudo: cobro.crudo,
    cardnetPurchaseId: cobro.purchaseId ?? null,
    cardnetTransactionId: cobro.transactionId ?? null,
    tarjeta: tarjetaEfectiva,
    threeDS: cobro.threeDS ?? null,
  })

  if (res.ok) {
    return { estado: 'aprobado', compraId: res.compraId, membershipId: res.membershipId, perfil: perfilEfectivo }
  }
  // SEGUNDA fuente de la pantalla de activación, y la más fiable.
  //
  // Hasta aquí, esa pantalla se abría SOLO si el listado de perfiles traía
  // `Enabled: false`. Ese campo puede no venir, y cuando no viene se asume
  // habilitado (a propósito: un campo ausente no debe bloquear un cobro que sí
  // habría pasado). Entonces se intentaba cobrar, CardNET respondía CS012, y
  // al cliente le salía «no se pudo procesar el pago» — un callejón sin salida
  // con el código de activación ya en su app del banco y ningún lugar donde
  // escribirlo. El error CS012 no es un campo opcional: es la respuesta
  // explícita del servicio a esa pregunta exacta.
  if (cobro.requiereActivacion) {
    return {
      estado: 'pendiente_activacion',
      motivo: MENSAJE_ACTIVACION_PENDIENTE,
      ultimos4: null,
    }
  }
  if (res.estado === 'RECHAZADO') {
    return { estado: 'rechazado', motivo: cobro.motivo ?? 'La tarjeta fue rechazada.' }
  }
  return { estado: 'error', motivo: res.motivo }
}

/** Lo que la pantalla de pago necesita saber al abrirse sobre un cobro anterior de ese producto. */
export type EstadoDeCobroPrevio =
  | { estado: 'libre' }
  | { estado: 'en_verificacion'; motivo: string }
  | { estado: 'aprobado'; compraId: string | null; membershipId: string | null }

/**
 * ¿HAY UN COBRO ANTERIOR DE ESTE PRODUCTO SIN CERRAR? Lo pregunta la pantalla de
 * pago al abrirse (y el botón «Comprobar ahora»), para no ofrecerle «Pagar» a
 * quien tiene un cobro en verificación. Pasa por la MISMA puerta que el cobro:
 * si el anterior está en duda, aquí es donde se le vuelve a preguntar a CardNET.
 *
 * No mueve dinero. Si la lectura falla contesta `libre`: la pantalla sigue como
 * siempre y la puerta del cobro —que sí se cierra ante la duda— sigue ahí.
 */
export async function estadoDeCobroWebPrevio(objetivo: ObjetivoPago): Promise<EstadoDeCobroPrevio> {
  if (!getTokensConfig()) return { estado: 'libre' }
  const puerta = await revisarCobroWebPrevio(objetivo)
  if (puerta.paso === 'en_verificacion') return { estado: 'en_verificacion', motivo: MENSAJE_EN_VERIFICACION }
  if (puerta.paso === 'ya_cobrado') {
    if (puerta.entregaPendiente) return { estado: 'en_verificacion', motivo: MENSAJE_PAGO_RECIBIDO }
    return { estado: 'aprobado', compraId: objetivo.compraId ?? null, membershipId: objetivo.membershipId ?? null }
  }
  return { estado: 'libre' }
}

// ── Confirmación por perfil (camino oficial confirmado por CardNET) ─────────

/** Referencias del perfil cobrado, por si el cliente pidió guardar la tarjeta. */
export interface PerfilCobrado {
  customerId: string
  paymentProfileId: string | null
  token: string | null
  marca: string | null
  bin?: string | null
  ultimos4: string | null
  vencMes?: number | null
  vencAnio?: number | null
}

export type ConfirmacionPerfilResultado =
  | { estado: 'aprobado'; compraId: string | null; membershipId: string | null; perfil: PerfilCobrado }
  | { estado: 'reto_3ds'; challengeUrl: string; challengeToken: string; intentoId: string }
  | { estado: 'sin_tarjeta' }
  | { estado: 'en_proceso' }
  | { estado: 'sin_pendiente' }
  /**
   * La tarjeta se registró pero CardNET la dejó deshabilitada a la espera del
   * código de activación de 6 dígitos (§4.1.2.3). Es un estado TERMINAL del
   * sondeo: seguir esperando no la va a habilitar sola.
   */
  | { estado: 'pendiente_activacion'; motivo: string; ultimos4: string | null }
  /** El cobro quedó sin respuesta (o hay uno anterior sin cerrar): se está comprobando. Terminal para el sondeo. */
  | { estado: 'en_verificacion'; motivo: string }
  | { estado: 'rechazado'; motivo: string }
  | { estado: 'error'; motivo: string }

// Ventana en la que un intento CREADO se considera "en vuelo" y bloquea un
// segundo cobro del mismo objetivo (los dos canales — navegador y sondeo —
// pueden llegar casi a la vez).
const VENTANA_EN_VUELO_MS = 2 * 60 * 1000

/**
 * COBRA EL PENDIENTE CONSULTANDO AL PROVEEDOR (sin token del navegador).
 *
 * Camino confirmado por CardNET: tras la captura hospedada, el token queda en
 * `PaymentProfiles` al consultar el Customer. El servidor registra/consulta el
 * Customer por el email del cliente, toma el perfil MÁS RECIENTE y cobra con
 * su token por la misma tubería idempotente de siempre.
 *
 * `conteoAntes` (opcional) es cuántos perfiles tenía el Customer al abrir la
 * ventana de pago: solo se cobra si hay MÁS perfiles ahora — así, si el
 * cliente cierra la ventana sin registrar la tarjeta, un perfil viejo no se
 * cobra por accidente.
 */
export async function cobrarPendienteConPerfil(input: {
  objetivo: ObjetivoPago
  emailCliente: string
  clienteIp: string
  userAgent?: string | null
  acceptHeader?: string | null
  deviceData?: DeviceDataNavegador | null
  conteoAntes?: number | null
  guardarTarjeta?: boolean
  /**
   * CustomerId de la sesión de captura, si el navegador lo trae. Con él la
   * consulta es un GET puro — CRÍTICO mientras la ventana está abierta: un
   * POST /customer con el mismo email genera un UniqueID nuevo e INVALIDA la
   * sesión de la ventana (la mata con INTERNAL_SERVER_ERROR). El valor no se
   * confía a ciegas: el Email del Customer debe coincidir con el del usuario.
   */
  customerId?: string | null
  /**
   * CONSULTA YA HECHA del Customer, para no repetirla.
   *
   * Una activación encadenaba CINCO llamadas a CardNET —de 20s de límite cada
   * una— y TRES eran el mismo `GET /Customer` del mismo cliente en la misma
   * petición. Eso era la espera larga que veía el cliente, y con el tope de
   * tiempo de la función también la causa de que a veces se cortara a media
   * secuencia.
   *
   * Quien ya consultó pasa el resultado aquí. La comprobación de pertenencia
   * por email NO se salta: se hace igual sobre estos datos, solo que sin
   * volver a pedirlos por la red.
   */
  consultaPrevia?: { email: string | null; perfiles: PerfilPagoCardnet[] } | null
}): Promise<ConfirmacionPerfilResultado> {
  if (!(await puedeCobrarToken(input.objetivo.companyId))) {
    return { estado: 'error', motivo: 'El pago con tarjeta no está disponible.' }
  }

  // ¿Hay un cobro de este mismo objetivo en vuelo? (doble canal / doble pestaña)
  const enVuelo = await conEmpresa(input.objetivo.companyId, (tx) =>
    tx.pagoIntento
      .findFirst({
        where: {
          proveedor: 'CARDNET',
          estado: 'CREADO',
          createdAt: { gte: new Date(Date.now() - VENTANA_EN_VUELO_MS) },
          ...(input.objetivo.membershipId ? { membershipId: input.objetivo.membershipId } : {}),
          ...(input.objetivo.compraId ? { compraId: input.objetivo.compraId } : {}),
        },
        select: { id: true },
      })
  ).catch(() => null)
  if (enVuelo) return { estado: 'en_proceso' }

  // Si ya no hay nada pendiente (p. ej. el otro canal ya cobró y activó),
  // el sondeo termina sin error y sin doble cobro.
  const monto = await montoDeObjetivo(input.objetivo)
  if (!monto.ok || monto.pesos <= 0) return { estado: 'sin_pendiente' }

  // Resolver el Customer SIN tocar la sesión de la ventana abierta: con el
  // customerId de la sesión se consulta por GET y se verifica la pertenencia
  // por email. Solo si no llegó (caso raro) se cae al POST /customer — que es
  // seguro únicamente cuando la ventana ya se cerró.
  let customerId = input.customerId?.trim() || null
  let perfiles: Awaited<ReturnType<typeof consultarClienteCardnet>>['perfiles']
  if (customerId) {
    // El `??` es la economía: si quien llama ya tiene la consulta fresca, no se
    // vuelve a pedir. La verificación de abajo corre igual.
    const consulta = input.consultaPrevia ?? (await consultarClienteCardnet(customerId))
    const emailCoincide =
      !!consulta.email &&
      consulta.email.trim().toLowerCase() === input.emailCliente.trim().toLowerCase()
    if (!emailCoincide) {
      // Customer ajeno o consulta fallida: no se cobra nada con él.
      return { estado: 'sin_tarjeta' }
    }
    perfiles = consulta.perfiles
  } else {
    // Sin customerId del navegador: se usa el guardado del cliente (§4.1.2.1).
    // NUNCA se hace POST aquí — la ventana de captura puede seguir abierta y
    // un POST emitiría un UniqueID nuevo, matándola con INTERNAL_SERVER_ERROR.
    const guardado = await conEmpresa(input.objetivo.companyId, (tx) =>
      tx.cliente
        .findUnique({
          where: { id: input.objetivo.clienteId },
          select: { cardnetCustomerId: true },
        })
        .catch(() => null)
    )
    customerId = customerIdGuardadoUtilizable(guardado?.cardnetCustomerId)
    if (!customerId) return { estado: 'sin_tarjeta' }
    perfiles = (await consultarClienteCardnet(customerId)).perfiles
  }
  const conteoAntes = Math.max(0, input.conteoAntes ?? 0)
  // Sin perfil NUEVO todavía: el cliente sigue digitando (o cerró sin terminar).
  if (perfiles.length === 0 || perfiles.length <= conteoAntes) {
    return { estado: 'sin_tarjeta' }
  }
  // El perfil recién agregado es el último de la lista (VERIFICAR-QA el orden).
  const perfil = perfiles[perfiles.length - 1]
  if (!perfil.token) return { estado: 'sin_tarjeta' }

  // MANUAL §4.1.2.2 punto 12: el PaymentProfile puede venir `Enabled: false`.
  // Con las llaves CON autenticación, la tarjeta recién capturada nace así:
  // CardNET cobra RD$1.00 y el banco le muestra al cliente un código de 6
  // dígitos que hay que ingresar para activarla (§4.1.2.3). Cobrar con un
  // perfil deshabilitado falla, y el fallo no explica por qué — por eso se
  // detecta aquí y se le dice al cliente qué tiene que hacer.
  if (!perfil.habilitado) {
    return {
      estado: 'pendiente_activacion',
      ultimos4: perfil.ultimos4,
      motivo: MENSAJE_ACTIVACION_PENDIENTE,
    }
  }

  const perfilCobrado: PerfilCobrado = {
    customerId,
    paymentProfileId: perfil.paymentProfileId,
    token: perfil.token,
    marca: perfil.marca,
    bin: perfil.bin ?? null,
    ultimos4: perfil.ultimos4,
    vencMes: perfil.vencMes,
    vencAnio: perfil.vencAnio,
  }

  const res = await cobrarObjetivoConToken({
    objetivo: input.objetivo,
    trxToken: perfil.token,
    clienteIp: input.clienteIp,
    userAgent: input.userAgent,
    acceptHeader: input.acceptHeader,
    deviceData: input.deviceData,
    tarjeta: { marca: perfil.marca, bin: perfil.bin ?? null, ultimos4: perfil.ultimos4 },
    // El token es de un perfil de ESTE Customer (verificado arriba por email o
    // leído de la ficha): la compra viaja a su nombre, como en la app.
    customerId,
    emailCliente: input.emailCliente,
    guardarTarjeta: input.guardarTarjeta === true,
    paymentProfileId: perfil.paymentProfileId,
    perfilResuelto: perfilCobrado,
  })
  if (res.estado === 'reto_3ds') {
    return res
  }
  if (res.estado === 'aprobado') {
    return {
      estado: 'aprobado',
      compraId: res.compraId,
      membershipId: res.membershipId,
      perfil: perfilCobrado,
    }
  }
  // El cobro llegó a CS012: aquí SÍ se sabe de qué tarjeta se trata, así que
  // se completan los últimos 4 antes de devolverlo (el cobro por token suelto
  // no puede saberlo).
  if (res.estado === 'pendiente_activacion') {
    return { ...res, ultimos4: res.ultimos4 ?? perfil.ultimos4 }
  }
  return res
}

// ── Activación del perfil (llaves CON autenticación · §4.1.2.3) ─────────────

export type ActivacionResultado =
  /** Activó y además cobró el pendiente: el flujo completo en un movimiento. */
  | {
      estado: 'aprobado'
      compraId: string | null
      membershipId: string | null
      /** Referencias del perfil cobrado (para «guardar tarjeta», como en el cobro). */
      perfil: PerfilCobrado
    }
  /** Respuesta HTTP 201 de `Purchase3DS` (v1.9 §8.4): redirigir ventana completa al banco. */
  | { estado: 'reto_3ds'; challengeUrl: string; challengeToken: string; intentoId: string }
  /** Activó, pero el cobro posterior no aprobó (o no había qué cobrar). */
  | { estado: 'activada_sin_cobro'; motivo: string }
  /** Activó, y el cobro posterior quedó sin respuesta: se está comprobando. No se invita a pagar otra vez. */
  | { estado: 'en_verificacion'; motivo: string }
  /**
   * CardNET no aceptó el código. OJO: el manual da 3 intentos y al tercero
   * BORRA la tarjeta — el mensaje se lo advierte al cliente.
   */
  | { estado: 'codigo_rechazado'; motivo: string }
  /** No hay perfil pendiente de activar (ya se activó, o la tarjeta se borró). */
  | { estado: 'sin_perfil'; motivo: string }
  | { estado: 'error'; motivo: string }

/**
 * ACTIVA la tarjeta con el código del banco y, si CardNET la habilita, COBRA
 * el pendiente en el mismo movimiento — por la misma tubería idempotente de
 * siempre (`cobrarPendienteConPerfil`). El cliente teclea el código UNA vez y
 * sale con la membresía activa, no con un segundo botón que apretar.
 *
 * El customerId se resuelve con las mismas reglas de pertenencia que el cobro:
 * el de la sesión solo se usa si su email coincide con el del usuario; si no
 * llegó, se usa el guardado del cliente. Nunca se activa un Customer ajeno.
 */
export async function activarTarjetaPendiente(input: {
  objetivo: ObjetivoPago
  emailCliente: string
  codigo: string
  clienteIp: string
  userAgent?: string | null
  acceptHeader?: string | null
  deviceData?: DeviceDataNavegador | null
  guardarTarjeta?: boolean
  customerId?: string | null
  conteoAntes?: number | null
}): Promise<ActivacionResultado> {
  if (!(await puedeCobrarToken(input.objetivo.companyId))) {
    return { estado: 'error', motivo: 'El pago con tarjeta no está disponible.' }
  }

  // Resolver el Customer con las mismas reglas de pertenencia del cobro.
  //
  // La consulta de pertenencia se REUTILIZA para leer los perfiles. Antes se
  // consultaba dos veces el mismo Customer, una detrás de otra: 20s de límite
  // desperdiciados en una secuencia que ya encadena varias llamadas y que la
  // plataforma corta por tiempo. Es el mismo dato, en la misma petición.
  let customerId = input.customerId?.trim() || null
  let consultaPrevia: Awaited<ReturnType<typeof consultarClienteCardnet>> | null = null
  if (customerId) {
    const consulta = await consultarClienteCardnet(customerId)
    const emailCoincide =
      !!consulta.email &&
      consulta.email.trim().toLowerCase() === input.emailCliente.trim().toLowerCase()
    if (emailCoincide) consultaPrevia = consulta
    else customerId = null
  }
  if (!customerId) {
    const guardado = await conEmpresa(input.objetivo.companyId, (tx) =>
      tx.cliente
        .findUnique({
          where: { id: input.objetivo.clienteId },
          select: { cardnetCustomerId: true },
        })
        .catch(() => null)
    )
    customerId = customerIdGuardadoUtilizable(guardado?.cardnetCustomerId)
  }
  if (!customerId) {
    return { estado: 'sin_perfil', motivo: 'No se encontró la tarjeta a activar. Regístrala de nuevo.' }
  }

  // El perfil a activar: el MÁS RECIENTE deshabilitado (mismo criterio que el
  // cobro usa para "el recién agregado").
  // Se GUARDA la consulta, venga de donde venga. Cuando el `customerId` sale
  // de la base (y no del navegador) esta llamada se hacía igual y su resultado
  // se tiraba, así que más abajo había que volver a pedir lo mismo.
  const consultaAntes = consultaPrevia ?? (await consultarClienteCardnet(customerId))
  const { perfiles } = consultaAntes
  const perfil = perfilPendienteDeActivar(perfiles)
  if (!perfil) {
    /**
     * NO HAY NADA QUE ACTIVAR. Eso NO es un error, y tratarlo como tal era
     * parte del problema.
     *
     * Si el Customer no tiene ningún perfil, sí falta la tarjeta. Pero si el
     * último perfil ya está HABILITADO, la tarjeta está lista —se activó en
     * otra pestaña, en un intento anterior, o nació así— y lo único que falta
     * es cobrar. Devolver «no hay ninguna tarjeta pendiente» dejaba al cliente
     * plantado delante de una tarjeta perfectamente utilizable.
     */
    const ultimo = perfiles[perfiles.length - 1]
    if (!ultimo) {
      return {
        estado: 'sin_perfil',
        motivo: 'No se encontró la tarjeta a activar. Regístrala de nuevo.',
      }
    }

    const cobroDirecto = await cobrarPendienteConPerfil({
      objetivo: input.objetivo,
      emailCliente: input.emailCliente,
      clienteIp: input.clienteIp,
      userAgent: input.userAgent,
      acceptHeader: input.acceptHeader,
      deviceData: input.deviceData,
      guardarTarjeta: input.guardarTarjeta === true,
      conteoAntes: 0,
      customerId,
      consultaPrevia: consultaAntes,
    })
    if (cobroDirecto.estado === 'reto_3ds') return cobroDirecto
    if (cobroDirecto.estado === 'aprobado') {
      return {
        estado: 'aprobado',
        compraId: cobroDirecto.compraId,
        membershipId: cobroDirecto.membershipId,
        perfil: cobroDirecto.perfil,
      }
    }
    if (cobroDirecto.estado === 'sin_pendiente') {
      return { estado: 'activada_sin_cobro', motivo: 'Tu tarjeta ya estaba lista. No había ningún pago pendiente.' }
    }
    // El cobro quedó sin respuesta: NO es «intenta pagar de nuevo».
    if (cobroDirecto.estado === 'en_verificacion') {
      return { estado: 'en_verificacion', motivo: cobroDirecto.motivo }
    }
    return {
      estado: 'activada_sin_cobro',
      motivo:
        'motivo' in cobroDirecto && cobroDirecto.motivo
          ? cobroDirecto.motivo
          : 'Tu tarjeta ya estaba lista, pero el cobro no se completó. Intenta pagar de nuevo.',
    }
  }

  // El servicio identifica el perfil por su TOKEN, no por su PaymentProfileId
  // (manual §7.5: ambos campos del objeto CustomerActivation son mandatorios).
  // Un perfil sin token no se puede activar: pedir la tarjeta de nuevo es más
  // honesto que gastarle un intento al cliente con una llamada que va a fallar.
  if (!perfil.token) {
    return {
      estado: 'sin_perfil',
      motivo: 'No se pudo identificar la tarjeta a activar. Regístrala de nuevo.',
    }
  }

  let activacion
  try {
    activacion = await activarPerfilCardnet({
      customerId,
      token: perfil.token,
      codigo: input.codigo,
    })
  } catch (e) {
    logErrorBd('pagos:cardnet-token:activar', e, { clienteId: input.objetivo.clienteId })
    return { estado: 'error', motivo: 'No se pudo completar el pago. Intenta de nuevo.' }
  }

  /**
   * La consulta POSTERIOR a la activación, si llegó a hacerse. Se guarda para
   * dársela al cobro y ahorrarle repetirla: es el mismo dato, en la misma
   * petición, y cada `GET /Customer` cuesta hasta 20 segundos de espera al
   * cliente.
   */
  let reconsulta: Awaited<ReturnType<typeof consultarClienteCardnet>> | null = null

  if (!activacion.ok) {
    // El proveedor no aceptó ESTA RESPUESTA. Sin contrato de error confirmado,
    // la verdad la da re-consultar el perfil — pero hay que leer bien lo que
    // dice, porque son TRES estados y no dos:
    //
    //   1. El perfil ya no está        → tercer fallo, CardNET la borró.
    //   2. El perfil está, deshabilitado → el código no era correcto.
    //   3. El perfil está, HABILITADO   → la activación SÍ funcionó, aunque la
    //      respuesta no viniera limpia. Aquí se sigue al cobro.
    //
    // EL FALLO QUE ESTO ARREGLA: la comprobación era
    // `some(p => !p.habilitado && p.paymentProfileId === …)`, que mezcla
    // «existe» con «sigue deshabilitado». En el caso 3 daba `false` y se le
    // decía al cliente que su tarjeta se había ELIMINADO — con la tarjeta viva
    // y activada, y sin cobrarle. Se dispara con facilidad porque el parser
    // trata un `Enabled` AUSENTE como habilitado (a propósito: un campo que no
    // viene no debe bloquear un cobro que sí habría pasado), así que bastaba
    // una respuesta sin ese campo para anunciar una tarjeta destruida.
    // El expediente crudo del `activate` fallido SE GUARDA. Antes se descartaba,
    // y sin él la única forma de saber qué respondió el proveedor era pedirle al
    // cliente que repitiera el fallo con una sonda delante. `evidencia()` ya pasa
    // por `sinSensibles`, y el código de activación no viaja en la respuesta.
    logErrorBd('pagos:cardnet-token:activate-rechazado', new Error('activate no aceptado'), {
      clienteId: input.objetivo.clienteId,
      status: activacion.status,
      errores: activacion.errores,
      crudo: activacion.crudo,
    })

    reconsulta = await consultarClienteCardnet(customerId)
    const mismo = reconsulta.perfiles.find((p) => mismoPerfilCardnet(p, perfil))

    if (!mismo) {
      return {
        estado: 'sin_perfil',
        motivo: 'La tarjeta se eliminó tras varios intentos fallidos (así opera el banco). Regístrala de nuevo para reintentar el pago.',
      }
    }

    // SI EL PROVEEDOR DIJO QUÉ FALLÓ, MANDA ESO.
    //
    // Es más fiable que deducirlo del listado de perfiles, porque `Enabled`
    // puede no venir y entonces el perfil se lee como habilitado. Sin esta
    // rama, un código rechazado con el campo ausente terminaba pareciendo una
    // activación correcta y se caía a cobrar.
    if (activacion.errores.length > 0) {
      return {
        estado: 'codigo_rechazado',
        motivo: 'El código no fue aceptado. Búscalo en la descripción del cargo de RD$1.00 en tu banco: son los 6 caracteres del final. Cuidado: al tercer intento fallido tu banco elimina la tarjeta.',
      }
    }
    if (!mismo.habilitado) {
      return {
        estado: 'codigo_rechazado',
        motivo: 'El código no fue aceptado. Búscalo en la descripción del cargo de RD$1.00 en tu banco: son los 6 caracteres del final. Cuidado: al tercer intento fallido tu banco elimina la tarjeta.',
      }
    }
    // Solo aquí: el proveedor no señaló ningún error Y el perfil aparece
    // habilitado. Se cae al cobro a propósito — el cliente puso su código bien
    // y lo que espera es que se complete el pago.
  }

  // Activada → cobrar el pendiente por la tubería de siempre. `conteoAntes: 0`
  // a propósito: la tarjeta ya existe y está habilitada; la guarda de "solo
  // cobrar perfiles nuevos" aplicaba a la ventana de captura, no aquí.
  /**
   * QUÉ CONSULTA SE LE PASA AL COBRO — y por qué no vale cualquiera.
   *
   * Si hubo reconsulta (el `activate` no vino limpio), esa es la fresca y la
   * que manda. Si el `activate` SÍ vino limpio no hay reconsulta, y la única
   * que tenemos es la de ANTES de activar, donde el perfil figura
   * deshabilitado: pasarla tal cual haría que el cobro concluyera «falta
   * activar» justo después de activar. Se corrige el único campo que la
   * activación acaba de cambiar, que es exactamente lo que el proveedor
   * confirmó al aceptar.
   *
   * Con esto la secuencia baja de CINCO llamadas encadenadas a TRES en el
   * camino bueno: consultar, activar, cobrar.
   */
  const consultaParaCobro = reconsulta ?? {
    email: consultaAntes.email,
    perfiles: consultaAntes.perfiles.map((p) =>
      mismoPerfilCardnet(p, perfil) ? { ...p, habilitado: true } : p
    ),
  }

  const cobro = await cobrarPendienteConPerfil({
    objetivo: input.objetivo,
    emailCliente: input.emailCliente,
    clienteIp: input.clienteIp,
    userAgent: input.userAgent,
    acceptHeader: input.acceptHeader,
    deviceData: input.deviceData,
    guardarTarjeta: input.guardarTarjeta === true,
    conteoAntes: 0,
    customerId,
    consultaPrevia: consultaParaCobro,
  })
  if (cobro.estado === 'reto_3ds') return cobro
  if (cobro.estado === 'aprobado') {
    return {
      estado: 'aprobado',
      compraId: cobro.compraId,
      membershipId: cobro.membershipId,
      perfil: cobro.perfil,
    }
  }
  if (cobro.estado === 'sin_pendiente') {
    return { estado: 'activada_sin_cobro', motivo: 'Tu tarjeta quedó activa. No había ningún pago pendiente.' }
  }
  // La tarjeta se activó, pero el cobro quedó sin respuesta: se está comprobando.
  // No puede salir como `activada_sin_cobro`, que le dice al cliente «toca pagar».
  if (cobro.estado === 'en_verificacion') {
    return { estado: 'en_verificacion', motivo: cobro.motivo }
  }

  /**
   * EL COBRO DICE QUE LA TARJETA SIGUE SIN ACTIVAR (CS012).
   *
   * Este caso caía en el catch-all de abajo y salía como `activada_sin_cobro`,
   * un estado cuyo nombre AFIRMA lo contrario de lo que acaba de pasar. Dos
   * consecuencias, las dos malas:
   *
   *   · Al cliente se le devolvía «tu tarjeta quedó registrada pero falta
   *     activarla» — la instrucción de hacer justo lo que acababa de hacer.
   *   · La pantalla de activación se cerraba (el componente traduce
   *     `activada_sin_cobro` a un error general), así que NO PODÍA REINTENTAR
   *     con otro código sin volver a registrar la tarjeta entera.
   *
   * Si el Purchase responde CS012, la activación no surtió efecto: es un
   * código no aceptado, y lo que corresponde es dejar al cliente en la
   * pantalla para que lo intente de nuevo.
   */
  if (cobro.estado === 'pendiente_activacion') {
    return {
      estado: 'codigo_rechazado',
      motivo: 'El código no fue aceptado. Búscalo en la descripción del cargo de RD$1.00 en tu banco: son los 6 caracteres del final. Cuidado: al tercer intento fallido tu banco elimina la tarjeta.',
    }
  }

  const motivo =
    'motivo' in cobro && cobro.motivo
      ? cobro.motivo
      : 'Tu tarjeta quedó activa, pero el cobro no se completó. Intenta pagar de nuevo.'
  return { estado: 'activada_sin_cobro', motivo }
}
