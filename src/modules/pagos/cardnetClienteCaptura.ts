import 'server-only'
import type { PerfilPagoCardnet } from '@/lib/payments/cardnet-tokens-core'
import { cobrarConCredencialGuardada, cobrarConToken, consultarClienteCardnet } from '@/lib/payments/cardnet-tokens'
import { conEmpresa } from '@/lib/tenant'
import { tarjetaCardnetVencida } from '@/modules/pagos/cardnet-expiracion'
import {
  CARDNET_SESSION_STATES,
  purchaseDecision,
  seleccionarPerfilNuevo,
} from '@/modules/pagos/cardnetClientCore'
import {
  ACTIVATION_CLAIM_STALE_MS,
  PROFILE_WAIT_MS,
  fail,
  ownRecord,
  requestIp,
  success,
  type CardnetReply,
} from '@/modules/pagos/cardnetClienteShared'
import {
  createOrReadIntent,
  loadSession,
  claimStaleActivation,
  setSessionState,
  setActivationClaimState,
  claimProfileCheck,
  expireConsumedWithoutProfile,
  type LoadedCardnetSession,
} from '@/modules/pagos/cardnetClienteSesionStore'
import {
  associateApprovedCard,
  finishApproval,
  interpretPurchase,
  profileForSession,
  searchPurchase,
} from '@/modules/pagos/cardnetClienteCompra'
import { empresaSuspendida, MENSAJE_NEGOCIO_SUSPENDIDO } from '@/modules/empresas/suspension'

export async function getProfileForCharge(
  session: LoadedCardnetSession
): Promise<PerfilPagoCardnet | null> {
  if (!session.customerId || !session.paymentProfileId) return null
  if (session.capturadoAt === null) {
    const card = await conEmpresa(session.companyId, (tx) =>
      tx.tarjetaTokenizada.findFirst({
        where: {
          companyId: session.companyId,
          clienteId: session.clienteId,
          customerId: session.customerId!,
          paymentProfileId: session.paymentProfileId!,
          proveedorCuenta: 'CARDNET',
          activa: true,
          eliminacionPendiente: false,
        },
        select: { vencMes: true, vencAnio: true },
      })
    ).catch(() => null)
    if (!card || tarjetaCardnetVencida(card.vencMes, card.vencAnio)) return null
  }
  const customer = await consultarClienteCardnet(session.customerId).catch(() => null)
  if (
    !customer ||
    customer.email?.trim().toLowerCase() !== session.cliente.email.trim().toLowerCase()
  ) return null
  const profile = profileForSession(customer.perfiles, session.paymentProfileId)
  return profile?.token ? profile : null
}

export async function chargeWithProfile(
  session: LoadedCardnetSession,
  profile: PerfilPagoCardnet,
  request: Request
): Promise<CardnetReply> {
  // Una sesión abierta antes de la suspensión tampoco cobra. Lo ya aprobado sí se termina de entregar.
  if (session.purchaseIntent?.estado !== 'APROBADO' && (await empresaSuspendida(session.companyId))) {
    return fail(409, MENSAJE_NEGOCIO_SUSPENDIDO)
  }
  const intent = await createOrReadIntent(session)
  if (!intent?.cardnetUniqueId || !profile.token) return success(202, { status: 'pending' })
  const purchaseSession = await loadSession(session.id, session.authSubject)
  if (
    !purchaseSession ||
    purchaseSession.estado !== CARDNET_SESSION_STATES.PURCHASE_PENDING ||
    purchaseSession.purchaseIntent?.id !== intent.id ||
    !purchaseSession.purchaseIntent
  ) return success(202, { status: 'pending' })
  const currentIntent = purchaseSession.purchaseIntent
  if (!currentIntent.cardnetUniqueId) return success(202, { status: 'pending' })
  if (currentIntent.estado === 'APROBADO') {
    return finishApproval(purchaseSession, currentIntent.id, currentIntent.autorizacion, null)
  }
  if (currentIntent.estado === 'RECHAZADO') return success(200, { status: 'declined' })
  if (currentIntent.estado === 'EXPIRADO') return success(200, { status: 'expired' })
  if (currentIntent.estado !== 'CREADO' && currentIntent.estado !== 'REDIRIGIDO') {
    return success(202, { status: 'pending' })
  }
  const ip = requestIp(request)
  const savedCardCheckout = purchaseSession.capturadoAt === null
  const charge = savedCardCheckout
    ? await cobrarConCredencialGuardada({
        customerId: purchaseSession.customerId!,
        paymentProfileId: purchaseSession.paymentProfileId,
        token: profile.token,
        pesos: Number(purchaseSession.monto),
        orden: currentIntent.id,
        clienteIp: ip,
        purchaseUniqueId: currentIntent.cardnetUniqueId,
      }).catch(() => null)
    : await cobrarConToken({
        trxToken: profile.token,
        pesos: Number(purchaseSession.monto),
        orden: currentIntent.id,
        clienteIp: ip,
        customerId: purchaseSession.customerId ?? undefined,
        purchaseUniqueId: currentIntent.cardnetUniqueId,
      }).catch(() => null)
  if (!charge) {
    const latest = await loadSession(purchaseSession.id, purchaseSession.authSubject)
    if (!latest) return success(202, { status: 'pending' })
    const reconciled = await searchPurchase(latest)
    return interpretPurchase(latest, currentIntent.id, reconciled.decision, reconciled.payload)
  }
  const http = ownRecord(charge.crudo)?._http
  const httpStatus = typeof http === 'number' ? http : 0
  const decision = purchaseDecision(httpStatus, charge.crudo)
  if (decision.kind === 'ambiguous' || decision.kind === 'pending') {
    const latest = await loadSession(purchaseSession.id, purchaseSession.authSubject)
    if (!latest) return success(202, { status: 'pending' })
    const reconciled = await searchPurchase(latest)
    return interpretPurchase(latest, currentIntent.id, reconciled.decision, reconciled.payload)
  }
  return interpretPurchase(purchaseSession, currentIntent.id, decision, charge.crudo)
}

export async function progressCapture(
  session: LoadedCardnetSession,
  request: Request
): Promise<CardnetReply> {
  if (session.estado === CARDNET_SESSION_STATES.ACTIVATION_REQUIRED) {
    return success(200, { status: 'activation_required' })
  }
  if (session.estado === CARDNET_SESSION_STATES.PURCHASE_PENDING && session.purchaseIntent) {
    if (session.purchaseIntent.estado === 'APROBADO') {
      return finishApproval(session, session.purchaseIntent.id, session.purchaseIntent.autorizacion, null)
    }
    const searched = await searchPurchase(session)
    if (searched.decision.kind !== 'pending') {
      return interpretPurchase(session, session.purchaseIntent.id, searched.decision, searched.payload)
    }
    return success(202, { status: 'pending' })
  }
  if (session.estado === CARDNET_SESSION_STATES.FULFILLMENT_PENDING) {
    if (session.purchaseIntent?.estado === 'APROBADO') {
      return finishApproval(
        session,
        session.purchaseIntent.id,
        session.purchaseIntent.autorizacion,
        null
      )
    }
    const intent = session.purchaseIntent
    if (!intent) return success(202, { status: 'pending' })
    const searched = await searchPurchase(session)
    if (searched.decision.kind === 'pending') return success(202, { status: 'pending' })
    return interpretPurchase(session, intent.id, searched.decision, searched.payload)
  }
  if (session.estado === CARDNET_SESSION_STATES.ASSOCIATION_PENDING && session.purchaseIntent) {
    const associated = await associateApprovedCard(session)
    return associated ? success(200, { status: 'approved' }) : success(202, { status: 'pending' })
  }
  if (
    session.estado === CARDNET_SESSION_STATES.PROFILE_PENDING &&
    session.capturadoAt === null &&
    session.paymentProfileId
  ) {
    const profile = await getProfileForCharge(session)
    if (!profile?.token) {
      await setSessionState(session, CARDNET_SESSION_STATES.FAILED, { reservaClienteKey: null })
      return success(200, { status: 'expired' })
    }
    if (!profile.habilitado) {
      await setSessionState(session, CARDNET_SESSION_STATES.ACTIVATION_REQUIRED)
      return success(200, { status: 'activation_required' })
    }
    return chargeWithProfile(session, profile, request)
  }
  if (session.estado === CARDNET_SESSION_STATES.ACTIVATION_PROCESSING) {
    if (Date.now() - session.updatedAt.getTime() < ACTIVATION_CLAIM_STALE_MS) {
      return success(202, { status: 'pending' })
    }
    if (!(await claimStaleActivation(session))) return success(202, { status: 'pending' })
    const claimed = await loadSession(session.id, session.authSubject)
    if (!claimed) return success(202, { status: 'pending' })
    const profile = await getProfileForCharge(claimed)
    if (!profile) {
      if (claimed.capturadoAt === null) {
        await setActivationClaimState(claimed, CARDNET_SESSION_STATES.FAILED, { reservaClienteKey: null })
        return success(200, { status: 'expired' })
      }
      return success(202, { status: 'pending' })
    }
    if (!profile.habilitado) {
      const required = await setActivationClaimState(claimed, CARDNET_SESSION_STATES.ACTIVATION_REQUIRED)
      return required ? success(200, { status: 'activation_required' }) : success(202, { status: 'pending' })
    }
    const ready = await setActivationClaimState(claimed, CARDNET_SESSION_STATES.PROFILE_PENDING)
    if (!ready) return success(202, { status: 'pending' })
    const fresh = await loadSession(claimed.id, claimed.authSubject)
    return fresh ? chargeWithProfile(fresh, profile, request) : success(202, { status: 'pending' })
  }
  if (
    session.estado !== CARDNET_SESSION_STATES.CAPTURE_CONSUMED &&
    session.estado !== CARDNET_SESSION_STATES.PROFILE_PENDING
  ) return fail(409, 'La sesión de pago ya fue procesada.')

  // Una captura consumida que lleva mucho esperando un perfil que NUNCA aparece (el aviso no era de una tarjeta, CardNET no la
  // lista) no puede quedarse reteniendo la reserva del cliente: con ella retenida no puede abrir otro pago. No hay cobro en
  // marcha (ni perfil elegido ni intento), así que expirar es seguro; si el perfil llegara después, repetir la captura crea otro.
  if (
    !session.purchaseIntentId &&
    !session.paymentProfileId &&
    session.capturadoAt &&
    Date.now() - session.capturadoAt.getTime() >= PROFILE_WAIT_MS
  ) {
    const expired = await expireConsumedWithoutProfile(session)
    if (expired) {
      console.warn('[pagos:cardnet-cliente] captura consumida sin perfil de CardNET: se libera la reserva', {
        sessionId: session.id,
        clienteId: session.clienteId,
        esperaMs: Date.now() - session.capturadoAt.getTime(),
      })
      return success(200, { status: 'expired' })
    }
    return success(202, { status: 'pending' })
  }

  if (!(await claimProfileCheck(session))) return success(202, { status: 'pending' })
  const claimed = await loadSession(session.id, session.authSubject)
  if (!claimed?.customerId) return success(202, { status: 'pending' })
  const customer = await consultarClienteCardnet(claimed.customerId).catch(() => null)
  if (
    !customer ||
    customer.email?.trim().toLowerCase() !== claimed.cliente.email.trim().toLowerCase()
  ) return waitForProfile(claimed)
  const profile = seleccionarPerfilNuevo(customer.perfiles, baselineFromJson(claimed.perfilBase))
  if (profile.kind !== 'selected') return waitForProfile(claimed)
  return advanceWithProfile(claimed, profile.perfil, request)
}

/**
 * El perfil todavía no está (CardNET tarda en listarlo, o la lectura falló): se suelta la comprobación para que el PRÓXIMO
 * sondeo vuelva a mirar de inmediato.
 *
 * Antes la sesión se quedaba en PROFILE_PENDING y `claimProfileCheck` no dejaba reintentar hasta 45 s después: el sondeo de la
 * app (18 × 2,5 s) casi se acababa antes, y el pago se quedaba en «confirmando» con la tarjeta ya registrada. Solo hay UNA
 * comprobación a la vez por sesión: el reclamo directo de CAPTURE_CONSUMED es atómico, y quien llegue entremedias ve la sesión
 * en PROFILE_PENDING y espera sin llamar a CardNET.
 */
async function waitForProfile(claimed: LoadedCardnetSession): Promise<CardnetReply> {
  await setSessionState(claimed, CARDNET_SESSION_STATES.CAPTURE_CONSUMED)
  return success(202, { status: 'pending' })
}

/**
 * Con el perfil nuevo ya identificado: lo deja anotado en la sesión y sigue al cobro (o pide el código de activación).
 * Lo comparten `progressCapture` y la reconciliación del servidor (`reconciliarCapturaAbierta`), que ya leyó el perfil y no
 * tiene por qué volver a pedírselo a CardNET.
 */
export async function advanceWithProfile(
  claimed: LoadedCardnetSession,
  perfil: PerfilPagoCardnet,
  request: Request
): Promise<CardnetReply> {
  if (!perfil.habilitado) {
    const required = await setSessionState(claimed, CARDNET_SESSION_STATES.ACTIVATION_REQUIRED, {
      paymentProfileId: perfil.paymentProfileId,
      perfilLeidoAt: new Date(),
    })
    return required ? success(200, { status: 'activation_required' }) : success(202, { status: 'pending' })
  }
  const ready = await setSessionState(claimed, CARDNET_SESSION_STATES.PROFILE_PENDING, {
    paymentProfileId: perfil.paymentProfileId,
    perfilLeidoAt: new Date(),
  })
  if (!ready) return success(202, { status: 'pending' })
  const fresh = await loadSession(claimed.id, claimed.authSubject)
  return fresh ? chargeWithProfile(fresh, perfil, request) : success(202, { status: 'pending' })
}

export function baselineFromJson(value: unknown): readonly string[] {
  if (!Array.isArray(value)) return []
  return value.filter((item): item is string => typeof item === 'string')
}
