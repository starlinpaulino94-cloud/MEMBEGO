import 'server-only'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'
import { conEmpresa, sinEmpresa } from '@/lib/tenant'
import { logErrorBd } from '@/lib/prisma-errors'
import { appUrl } from '@/lib/site'
import {
  activarPerfilCardnet,
  cobrarConPurchase3DS,
  consultarClienteCardnet,
  consultarCompraPorId,
  getTokensConfig,
  indicadorReto3ds,
  type CustomerInfo3DS,
  type DeviceData3DS,
} from '@/lib/payments/cardnet-tokens'
import { tarjetaCardnetVencida } from '@/modules/pagos/cardnet-expiracion'
import { customerIdGuardadoUtilizable } from '@/lib/payments/cardnet-customer-guardado'
import { resolveTarget } from '@/modules/pagos/cardnetClienteObjetivo'
import { guardarTarjeta } from '@/modules/pagos/cardnetTokenGuardado'
import { TEXTO_VERSION_GUARDAR_WEB } from '@/modules/pagos/consentimientosCore'
import type { SessionUser } from '@/types'
import {
  esIpValida,
  interpretarCompraToken,
  referenciaCobro,
  sinSensibles,
} from '@/lib/payments/cardnet-tokens-core'
import { crearIntento, confirmarIntento } from '@/modules/pagos/intentos'
import { montoDeObjetivo, type ObjetivoPago } from '@/modules/pagos/cardnet3ds'
import { stablePurchaseId } from '@/modules/pagos/cardnetClientCore'
import { MENSAJE_EN_VERIFICACION, cobroWebQuedoEnDuda } from '@/modules/pagos/cobroWebPolitica'
import { marcarCobroWebEnDuda } from '@/modules/pagos/cobroWebDudosoStore'
import { conciliarCobroWebEnDuda, revisarCobroWebPrevio } from '@/modules/pagos/cobroWebDudoso'
import { MENSAJE_ACTIVACION_PENDIENTE } from '@/lib/payments/cardnet-tokens-core'

/**
 * ORQUESTACIÓN DE COMPRAS CON 3D SECURE (`POST /v1/api/Purchase3DS`, CardNET v1.9 cap. 8).
 *
 * · Recolecta `DeviceData` del navegador (completando `BrowserIP` y `BrowserAcceptHeader` en servidor).
 * · Firma el `UrlRedirect` con HMAC-SHA256 (30 min) para poder verificar el retorno `POST` cross-site
 *   del banco sin depender de cookies `SameSite=Lax`.
 * · Nunca guarda `BrowserChallengeToken` en base de datos (§13.5).
 * · Nunca confía en `transStatus`/`paymentStatus` del navegador: siempre consulta
 *   `GET /v1/api/purchase/{purchaseId}` server-to-server (§8.5).
 */

const ESTADO_TTL_MS = 30 * 60_000
const DOMINIO_FIRMA = 'membego-cardnet-3ds-v1'

export const deviceDataNavegadorSchema = z.object({
  BrowserUserAgent: z.string().trim().min(1).max(512),
  BrowserLanguage: z.string().trim().min(1).max(32).default('es'),
  BrowserColorDepth: z.string().trim().min(1).max(8).default('24'),
  BrowserScreenHeight: z.string().trim().min(1).max(8).default('1080'),
  BrowserScreenWidth: z.string().trim().min(1).max(8).default('1920'),
  BrowserTZ: z.string().trim().min(1).max(8).default('240'),
  BrowserJavaEnabled: z.boolean().default(false),
  BrowserJavascriptEnabled: z.boolean().default(true),
  DeviceChannel: z.literal('BRW').default('BRW'),
})

export type DeviceDataNavegador = z.infer<typeof deviceDataNavegadorSchema>

function claveFirma3DS(): Buffer | null {
  const priv = getTokensConfig()?.privateKey
  if (!priv) return null
  return createHmac('sha256', priv).update(DOMINIO_FIRMA).digest()
}

export function firmarEstado3DS(intentoId: string, ahora = Date.now(), secretOverride?: string): string | null {
  const key = secretOverride
    ? createHmac('sha256', secretOverride).update(DOMINIO_FIRMA).digest()
    : claveFirma3DS()
  if (!key) return null
  const exp = ahora + ESTADO_TTL_MS
  const payload = Buffer.from(`${intentoId}.${exp}`, 'utf8').toString('base64url')
  const sig = createHmac('sha256', key).update(payload).digest('base64url')
  return `${payload}.${sig}`
}

export function verificarEstado3DS(
  token: string | null | undefined,
  ahora = Date.now(),
  secretOverride?: string
): { intentoId: string } | null {
  if (!token) return null
  const partes = token.split('.')
  if (partes.length !== 2) return null
  const [payload, sig] = partes
  const key = secretOverride
    ? createHmac('sha256', secretOverride).update(DOMINIO_FIRMA).digest()
    : claveFirma3DS()
  if (!key) return null
  const esperada = createHmac('sha256', key).update(payload).digest()
  const recibida = Buffer.from(sig, 'base64url')
  if (esperada.length !== recibida.length || !timingSafeEqual(esperada, recibida)) return null
  const decoded = Buffer.from(payload, 'base64url').toString('utf8')
  const sep = decoded.lastIndexOf('.')
  if (sep <= 0) return null
  const intentoId = decoded.slice(0, sep)
  const exp = Number(decoded.slice(sep + 1))
  if (!intentoId || !Number.isFinite(exp) || ahora > exp) return null
  return { intentoId }
}

export type Cobro3DSResultado =
  | { estado: 'aprobado'; compraId: string | null; membershipId: string | null }
  | { estado: 'reto_3ds'; challengeUrl: string; challengeToken: string; intentoId: string }
  | { estado: 'pendiente_activacion'; motivo: string; ultimos4: string | null }
  | { estado: 'en_verificacion'; motivo: string }
  | { estado: 'rechazado'; motivo: string }
  | { estado: 'error'; motivo: string }

export interface IntencionGuardado3DS {
  guardarTarjeta: boolean
  customerId: string | null
  paymentProfileId: string | null
  textoVersion: string
}

/**
 * Lee la intención no sensible de guardado de tarjeta anotada antes del redirect 3DS.
 * Nunca almacena ni lee PAN, CVV, `TrxToken` ni `BrowserChallengeToken`.
 */
export function extraerIntencionGuardado3DS(respuesta: unknown): IntencionGuardado3DS {
  if (!respuesta || typeof respuesta !== 'object' || Array.isArray(respuesta)) {
    return {
      guardarTarjeta: false,
      customerId: null,
      paymentProfileId: null,
      textoVersion: TEXTO_VERSION_GUARDAR_WEB,
    }
  }
  const r = respuesta as Record<string, unknown>
  const flag = r._guardarTarjeta === true
  const customerId = typeof r._customerId === 'string' && r._customerId.trim() ? r._customerId.trim() : null
  const paymentProfileId =
    typeof r._paymentProfileId === 'string' && r._paymentProfileId.trim()
      ? r._paymentProfileId.trim()
      : null
  const textoVersion =
    typeof r._consentimientoTexto === 'string' && r._consentimientoTexto.trim()
      ? r._consentimientoTexto.trim()
      : TEXTO_VERSION_GUARDAR_WEB
  return {
    guardarTarjeta: flag && Boolean(customerId),
    customerId,
    paymentProfileId,
    textoVersion,
  }
}

export async function iniciarCobroCon3DS(input: {
  objetivo: ObjetivoPago
  trxToken: string
  clienteIp: string
  userAgent?: string | null
  acceptHeader?: string | null
  deviceData: DeviceDataNavegador
  customerId?: string | null
  tarjeta?: { marca?: string | null; bin?: string | null; ultimos4?: string | null } | null
  guardarTarjeta?: boolean
  paymentProfileId?: string | null
}): Promise<Cobro3DSResultado> {
  const customerId = input.customerId?.trim() || null
  const puerta = await revisarCobroWebPrevio(input.objetivo, { customerId })
  if (puerta.paso === 'no_disponible') {
    return { estado: 'error', motivo: 'No se pudo comprobar el estado de tu pago. Intenta de nuevo en un momento.' }
  }
  if (puerta.paso === 'en_verificacion') return { estado: 'en_verificacion', motivo: MENSAJE_EN_VERIFICACION }
  if (puerta.paso === 'ya_cobrado') {
    if (puerta.entregaPendiente) {
      return { estado: 'en_verificacion', motivo: 'Ya recibimos tu pago y estamos activando tu compra. No pagues de nuevo.' }
    }
    return { estado: 'aprobado', compraId: input.objetivo.compraId ?? null, membershipId: input.objetivo.membershipId ?? null }
  }

  const monto = await montoDeObjetivo(input.objetivo)
  if (!monto.ok) return { estado: 'rechazado', motivo: monto.motivo }
  if (monto.pesos <= 0) return { estado: 'error', motivo: 'El monto a pagar no es válido.' }

  const cliente = await conEmpresa(input.objetivo.companyId, (tx) =>
    tx.cliente.findUnique({
      where: { id: input.objetivo.clienteId },
      select: { email: true, nombre: true, telefono: true, ciudad: true },
    })
  ).catch(() => null)
  if (!cliente?.email) {
    return { estado: 'error', motivo: 'Tu perfil necesita un correo válido para verificar la tarjeta con 3D Secure.' }
  }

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
    cardnetUniqueId: purchaseUniqueId,
    tarjeta: input.tarjeta ?? null,
  })

  const integratorTxId = `MBG-${referenciaCobro(intento.id)}`
  const tokenEstado = firmarEstado3DS(intento.id)
  if (!tokenEstado) {
    return { estado: 'error', motivo: 'No se pudo preparar la verificación 3D Secure.' }
  }
  await conEmpresa(input.objetivo.companyId, (tx) =>
    tx.pagoIntento.update({ where: { id: intento.id }, data: { integratorTxId } })
  ).catch(() => undefined)

  const customerInfo: CustomerInfo3DS = {
    Email: cliente.email.trim(),
    ...(cliente.telefono?.trim() ? { PhoneNumber: cliente.telefono.trim().replace(/\D+/g, '').slice(0, 20) } : {}),
    ...(cliente.nombre?.trim() ? { CardholderName: cliente.nombre.trim().slice(0, 64) } : {}),
    BillingAddress: {
      ...(cliente.ciudad?.trim() ? { City: cliente.ciudad.trim().slice(0, 40) } : {}),
      Country: '214',
    },
  }

  const deviceData: DeviceData3DS = {
    ...input.deviceData,
    BrowserIP: esIpValida(input.clienteIp) ? input.clienteIp : '127.0.0.1',
    BrowserAcceptHeader: (input.acceptHeader?.trim() || 'text/html,application/xhtml+xml,application/json').slice(0, 200),
  }

  const urlRedirect = `${appUrl()}/api/pagos/cardnet-token/3ds/retorno?s=${encodeURIComponent(tokenEstado)}`

  let respuesta3DS
  try {
    respuesta3DS = await cobrarConPurchase3DS({
      trxToken: input.trxToken,
      pesos: monto.pesos,
      orden: intento.id,
      clienteIp: input.clienteIp,
      userAgent: input.userAgent,
      customerInfo,
      deviceData,
      urlRedirect,
      integratorTxId,
      challengeInd: indicadorReto3ds(),
    })
  } catch (e) {
    logErrorBd('pagos:cardnet-3ds:iniciar', e, { intentoId: intento.id })
    await marcarCobroWebEnDuda(input.objetivo.companyId, intento.id, null)
    return { estado: 'en_verificacion', motivo: MENSAJE_EN_VERIFICACION }
  }

  if (respuesta3DS.tipo === 'reto') {
    // Nunca guardamos `BrowserChallengeToken` ni `TrxToken` en base de datos (v1.9 §13.5).
    // Solo se conserva la intención explícita de guardado con referencias no sensibles.
    await conEmpresa(input.objetivo.companyId, (tx) =>
      tx.pagoIntento.update({
        where: { id: intento.id },
        data: {
          estado: 'REDIRIGIDO',
          respuesta: {
            _http: 201,
            _flujo: '3ds_reto',
            ...(input.guardarTarjeta && customerId
              ? {
                  _guardarTarjeta: true,
                  _customerId: customerId,
                  ...(input.paymentProfileId ? { _paymentProfileId: input.paymentProfileId } : {}),
                  _consentimientoTexto: TEXTO_VERSION_GUARDAR_WEB,
                }
              : {}),
          } as never,
        },
      })
    ).catch(() => undefined)
    return {
      estado: 'reto_3ds',
      challengeUrl: respuesta3DS.challengeUrl,
      challengeToken: respuesta3DS.challengeToken,
      intentoId: intento.id,
    }
  }

  const cobro = respuesta3DS.resultado
  const httpDelCobro = (cobro.crudo as Record<string, unknown>)._http
  const enDuda = cobroWebQuedoEnDuda({
    aprobada: cobro.aprobada,
    requiereActivacion: cobro.requiereActivacion,
    codigo: cobro.codigo,
    httpStatus: typeof httpDelCobro === 'number' ? httpDelCobro : null,
    crudo: cobro.crudo,
  })
  if (enDuda) {
    await marcarCobroWebEnDuda(input.objetivo.companyId, intento.id, cobro.crudo)
    const conciliado = await conciliarCobroWebEnDuda(intento.id, { customerId }).catch(() => 'sigue_dudosa' as const)
    if (conciliado === 'aprobada') {
      return { estado: 'aprobado', compraId: input.objetivo.compraId ?? null, membershipId: input.objetivo.membershipId ?? null }
    }
    if (conciliado === 'rechazada') return { estado: 'rechazado', motivo: 'La tarjeta fue rechazada.' }
    return { estado: 'en_verificacion', motivo: MENSAJE_EN_VERIFICACION }
  }

  const res = await confirmarIntento(intento.id, {
    aprobada: cobro.aprobada,
    autorizacion: cobro.autorizacion,
    motivo: cobro.motivo,
    crudo: cobro.crudo,
    cardnetPurchaseId: cobro.purchaseId ?? null,
    cardnetTransactionId: cobro.transactionId ?? null,
    tarjeta: input.tarjeta ?? null,
    threeDS: cobro.threeDS ?? null,
  })
  if (res.ok) return { estado: 'aprobado', compraId: res.compraId, membershipId: res.membershipId }
  if (cobro.requiereActivacion) {
    return { estado: 'pendiente_activacion', motivo: MENSAJE_ACTIVACION_PENDIENTE, ultimos4: input.tarjeta?.ultimos4 ?? null }
  }
  if (res.estado === 'RECHAZADO') return { estado: 'rechazado', motivo: cobro.motivo ?? 'La tarjeta fue rechazada.' }
  return { estado: 'error', motivo: res.motivo }
}

/**
 * Procesa el retorno del banco emisor (`UrlRedirect`, v1.9 §8.5).
 * Ignora `transStatus` y `paymentStatus` del navegador: consulta `GET /v1/api/purchase/{id}` en servidor.
 */
export async function resolverRetorno3DS(input: {
  tokenFirmado: string | null | undefined
  purchaseId: string | null | undefined
}): Promise<{
  ok: boolean
  estado: 'aprobado' | 'rechazado' | 'pendiente' | 'invalido'
  intentoId?: string
  membershipId?: string | null
  compraId?: string | null
}> {
  const verificado = verificarEstado3DS(input.tokenFirmado)
  if (!verificado) return { ok: false, estado: 'invalido' }

  const intento = await sinEmpresa('pagos: localizar intento al retornar de reto 3DS', (tx) =>
    tx.pagoIntento.findUnique({
      where: { id: verificado.intentoId },
      select: {
        id: true,
        companyId: true,
        clienteId: true,
        estado: true,
        membershipId: true,
        compraId: true,
        cardnetPurchaseId: true,
        activadoAt: true,
        respuesta: true,
        ipAddress: true,
        userAgent: true,
        tarjetaUltimos4: true,
      },
    })
  )
  if (!intento) return { ok: false, estado: 'invalido' }
  if (intento.estado === 'APROBADO' || intento.activadoAt) {
    return { ok: true, estado: 'aprobado', intentoId: intento.id, membershipId: intento.membershipId, compraId: intento.compraId }
  }

  // Leer la intención ANTES de `confirmarIntento`, que sobreescribe `respuesta`.
  const intencionGuardado = extraerIntencionGuardado3DS(intento.respuesta)

  const purchaseId = (input.purchaseId ?? intento.cardnetPurchaseId ?? '').trim()
  if (!purchaseId || !/^\d+$/.test(purchaseId)) {
    return { ok: false, estado: 'pendiente', intentoId: intento.id, membershipId: intento.membershipId, compraId: intento.compraId }
  }

  // Persistir PurchaseId recibido en el retorno (v1.9 §8.4: el HTTP 201 no lo trae).
  await conEmpresa(intento.companyId, (tx) =>
    tx.pagoIntento.update({ where: { id: intento.id }, data: { cardnetPurchaseId: purchaseId } })
  ).catch(() => undefined)

  const consulta = await consultarCompraPorId(purchaseId).catch(() => null)
  if (!consulta?.ok) {
    return { ok: false, estado: 'pendiente', intentoId: intento.id, membershipId: intento.membershipId, compraId: intento.compraId }
  }

  const interpretado = interpretarCompraToken(consulta.json)
  const responseObj =
    consulta.json.Response && typeof consulta.json.Response === 'object'
      ? (consulta.json.Response as Record<string, unknown>)
      : consulta.json
  const rawAmount = Number(responseObj.Amount ?? NaN)
  const montoCobrado = Number.isFinite(rawAmount) ? rawAmount / 100 : null

  const res = await confirmarIntento(intento.id, {
    aprobada: interpretado.aprobada,
    autorizacion: interpretado.autorizacion,
    motivo: interpretado.motivo,
    crudo: { _http: consulta.status, _origen: '3ds_retorno', ...sinSensibles(consulta.json) },
    montoCobrado,
    cardnetPurchaseId: interpretado.purchaseId ?? purchaseId,
    cardnetTransactionId: interpretado.transactionId ?? null,
    threeDS: interpretado.threeDS ?? null,
  })

  if (res.ok) {
    if (intencionGuardado.guardarTarjeta && intencionGuardado.customerId && intento.clienteId) {
      try {
        const cliente = await conEmpresa(intento.companyId, (tx) =>
          tx.cliente.findUnique({
            where: { id: intento.clienteId! },
            select: { email: true },
          })
        )
        const customer = await consultarClienteCardnet(intencionGuardado.customerId)
        const emailCoincide =
          Boolean(cliente?.email) &&
          Boolean(customer.email) &&
          customer.email!.trim().toLowerCase() === cliente!.email.trim().toLowerCase()
        if (emailCoincide) {
          const candidatos = customer.perfiles.filter(
            (p) => p.token && p.habilitado && !tarjetaCardnetVencida(p.vencMes, p.vencAnio)
          )
          const porPerfilId = intencionGuardado.paymentProfileId
            ? candidatos.find((p) => p.paymentProfileId === intencionGuardado.paymentProfileId)
            : undefined
          const porUltimos4 =
            !porPerfilId && intento.tarjetaUltimos4
              ? [...candidatos].reverse().find((p) => p.ultimos4 === intento.tarjetaUltimos4)
              : undefined
          const perfil = porPerfilId ?? porUltimos4 ?? candidatos[candidatos.length - 1] ?? null
          if (perfil?.paymentProfileId && perfil.token) {
            await guardarTarjeta({
              companyId: intento.companyId,
              clienteId: intento.clienteId,
              customerId: intencionGuardado.customerId,
              paymentProfileId: perfil.paymentProfileId,
              token: perfil.token,
              marca: perfil.marca,
              ultimos4: perfil.ultimos4,
              vencMes: perfil.vencMes,
              vencAnio: perfil.vencAnio,
              consentimiento: {
                textoVersion: intencionGuardado.textoVersion,
                ip: intento.ipAddress,
                userAgent: intento.userAgent,
              },
            })
          }
        }
      } catch (e) {
        // Best-effort: el cobro ya aprobó y jamás se revierte ni bloquea el retorno.
        logErrorBd('pagos:cardnet-3ds:guardarTarjeta', e, { intentoId: intento.id })
      }
    }
    return { ok: true, estado: 'aprobado', intentoId: intento.id, membershipId: res.membershipId, compraId: res.compraId }
  }
  if (res.estado === 'RECHAZADO') {
    return { ok: false, estado: 'rechazado', intentoId: intento.id, membershipId: intento.membershipId, compraId: intento.compraId }
  }
  return { ok: false, estado: 'pendiente', intentoId: intento.id, membershipId: intento.membershipId, compraId: intento.compraId }
}

/**
 * Cobra una tarjeta ya guardada usando `POST /v1/api/Purchase3DS` (sin re-abrir el
 * iframe de captura ni repetir el microcargo de RD$1.00). Se usa cuando la cuenta
 * de comercio exige autenticación 3DS incluso para credenciales archivadas.
 */
export async function cobrarTarjetaGuardadaCon3DS(input: {
  user: SessionUser
  membershipId?: string | null
  compraId?: string | null
  tarjetaGuardadaId: string
  clienteIp: string
  userAgent?: string | null
  acceptHeader?: string | null
  deviceData: DeviceDataNavegador
}): Promise<Cobro3DSResultado> {
  const resolution = await resolveTarget(input.user, {
    membershipId: input.membershipId ?? undefined,
    compraId: input.compraId ?? undefined,
    tarjetaGuardadaId: input.tarjetaGuardadaId,
  })
  if (resolution.kind !== 'ready') {
    return { estado: 'error', motivo: 'El objetivo de pago no está disponible.' }
  }
  const target = resolution.target
  const { puedeCobrarToken } = await import('@/modules/pagos/cardnetToken')
  if (!(await puedeCobrarToken(target.companyId).catch(() => false))) {
    return { estado: 'error', motivo: 'El pago con tarjeta no está disponible.' }
  }

  const customerIdVigente = customerIdGuardadoUtilizable(target.cardnetCustomerId)
  const card = await conEmpresa(target.companyId, (tx) =>
    tx.tarjetaTokenizada.findFirst({
      where: {
        id: input.tarjetaGuardadaId,
        companyId: target.companyId,
        clienteId: target.clienteId,
        customerId: customerIdVigente ?? undefined,
        proveedorCuenta: 'CARDNET',
        activa: true,
        eliminacionPendiente: false,
      },
      select: { id: true, customerId: true, paymentProfileId: true, vencMes: true, vencAnio: true },
    })
  ).catch(() => null)
  if (!card?.paymentProfileId || !customerIdVigente || card.customerId !== customerIdVigente) {
    return { estado: 'error', motivo: 'No se encontró la tarjeta guardada seleccionada.' }
  }
  if (tarjetaCardnetVencida(card.vencMes, card.vencAnio)) {
    return { estado: 'error', motivo: 'La tarjeta guardada está vencida. Elige otra tarjeta o agrega una nueva.' }
  }

  const customer = await consultarClienteCardnet(card.customerId).catch(() => null)
  if (
    !customer ||
    !customer.email ||
    customer.email.trim().toLowerCase() !== target.email.trim().toLowerCase()
  ) {
    return { estado: 'error', motivo: 'No se pudo verificar la tarjeta guardada en CardNET.' }
  }
  const profile = customer.perfiles.find((p) => p.paymentProfileId === card.paymentProfileId)
  if (!profile?.token) {
    return { estado: 'error', motivo: 'La tarjeta ya no está disponible en CardNET. Elige otra o agrega una nueva.' }
  }
  if (!profile.habilitado) {
    return { estado: 'pendiente_activacion', motivo: MENSAJE_ACTIVACION_PENDIENTE, ultimos4: profile.ultimos4 }
  }

  return iniciarCobroCon3DS({
    objetivo: {
      companyId: target.companyId,
      clienteId: target.clienteId,
      membershipId: target.membershipId ?? null,
      compraId: target.compraId ?? null,
    },
    trxToken: profile.token,
    clienteIp: input.clienteIp,
    userAgent: input.userAgent,
    acceptHeader: input.acceptHeader,
    deviceData: input.deviceData,
    customerId: card.customerId,
    tarjeta: { marca: profile.marca, bin: profile.bin ?? null, ultimos4: profile.ultimos4 },
    guardarTarjeta: false,
  })
}

/**
 * Activa una tarjeta guardada pendiente (`Enabled = false`) con el código de 6 dígitos
 * del banco y, al quedar habilitada, cobra el objetivo vía `Purchase3DS`.
 */
export async function activarYCobrarTarjetaGuardadaCon3DS(input: {
  user: SessionUser
  membershipId?: string | null
  compraId?: string | null
  tarjetaGuardadaId: string
  codigo: string
  clienteIp: string
  userAgent?: string | null
  acceptHeader?: string | null
  deviceData: DeviceDataNavegador
}): Promise<Cobro3DSResultado> {
  const resolution = await resolveTarget(input.user, {
    membershipId: input.membershipId ?? undefined,
    compraId: input.compraId ?? undefined,
    tarjetaGuardadaId: input.tarjetaGuardadaId,
  })
  if (resolution.kind !== 'ready') {
    return { estado: 'error', motivo: 'El objetivo de pago no está disponible.' }
  }
  const target = resolution.target
  const { puedeCobrarToken } = await import('@/modules/pagos/cardnetToken')
  if (!(await puedeCobrarToken(target.companyId).catch(() => false))) {
    return { estado: 'error', motivo: 'El pago con tarjeta no está disponible.' }
  }

  const customerIdVigente = customerIdGuardadoUtilizable(target.cardnetCustomerId)
  const card = await conEmpresa(target.companyId, (tx) =>
    tx.tarjetaTokenizada.findFirst({
      where: {
        id: input.tarjetaGuardadaId,
        companyId: target.companyId,
        clienteId: target.clienteId,
        customerId: customerIdVigente ?? undefined,
        proveedorCuenta: 'CARDNET',
        activa: true,
        eliminacionPendiente: false,
      },
      select: { id: true, customerId: true, paymentProfileId: true, vencMes: true, vencAnio: true },
    })
  ).catch(() => null)
  if (!card?.paymentProfileId || !customerIdVigente || card.customerId !== customerIdVigente) {
    return { estado: 'error', motivo: 'No se encontró la tarjeta guardada seleccionada.' }
  }
  if (tarjetaCardnetVencida(card.vencMes, card.vencAnio)) {
    return { estado: 'error', motivo: 'La tarjeta guardada está vencida. Elige otra tarjeta o agrega una nueva.' }
  }

  const customer = await consultarClienteCardnet(card.customerId).catch(() => null)
  if (
    !customer ||
    !customer.email ||
    customer.email.trim().toLowerCase() !== target.email.trim().toLowerCase()
  ) {
    return { estado: 'error', motivo: 'No se pudo verificar la tarjeta guardada en CardNET.' }
  }
  let profile = customer.perfiles.find((p) => p.paymentProfileId === card.paymentProfileId)
  if (!profile?.token) {
    return { estado: 'error', motivo: 'La tarjeta ya no está disponible en CardNET. Elige otra o agrega una nueva.' }
  }

  if (!profile.habilitado) {
    const activacion = await activarPerfilCardnet({
      customerId: card.customerId,
      token: profile.token,
      codigo: input.codigo,
    }).catch(() => null)
    const reconsulta = await consultarClienteCardnet(card.customerId).catch(() => null)
    const actualizado = reconsulta?.perfiles.find((p) => p.paymentProfileId === card.paymentProfileId)
    if (!actualizado) {
      return {
        estado: 'error',
        motivo: 'La tarjeta se eliminó tras varios intentos fallidos. Agrega una tarjeta nueva.',
      }
    }
    if ((!activacion?.ok && activacion?.errores?.length) || !actualizado.habilitado || !actualizado.token) {
      return {
        estado: 'pendiente_activacion',
        motivo: 'El código no fue aceptado. Revisa los 6 caracteres del cargo de RD$1.00 e intenta de nuevo.',
        ultimos4: actualizado.ultimos4,
      }
    }
    profile = actualizado
  }

  if (!profile.token) {
    return { estado: 'error', motivo: 'La tarjeta ya no está disponible en CardNET. Elige otra o agrega una nueva.' }
  }

  return iniciarCobroCon3DS({
    objetivo: {
      companyId: target.companyId,
      clienteId: target.clienteId,
      membershipId: target.membershipId ?? null,
      compraId: target.compraId ?? null,
    },
    trxToken: profile.token,
    clienteIp: input.clienteIp,
    userAgent: input.userAgent,
    acceptHeader: input.acceptHeader,
    deviceData: input.deviceData,
    customerId: card.customerId,
    tarjeta: { marca: profile.marca, bin: profile.bin ?? null, ultimos4: profile.ultimos4 },
    guardarTarjeta: false,
  })
}
