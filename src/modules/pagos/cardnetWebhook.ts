import 'server-only'
import { timingSafeEqual } from 'node:crypto'
import { sinEmpresa } from '@/lib/tenant'
import { esViolacionUnica, logErrorBd } from '@/lib/prisma-errors'
import {
  ambienteConfigurado,
  consultarCompraPorId,
  getTokensConfig,
} from '@/lib/payments/cardnet-tokens'
import {
  interpretarCompraToken,
  referenciaCobro,
  sinSensibles,
  urlsTokens,
} from '@/lib/payments/cardnet-tokens-core'
import { confirmarIntento } from '@/modules/pagos/intentos'

/**
 * RECEPTOR DEL WEBHOOK OFICIAL DE CARDNET (v1.9 cap. 10).
 *
 * · Autenticación: `Authorization: Basic {PrivateAccountKey}` comparada en tiempo constante.
 * · Idempotencia: `NotificationId` único en `cardnet_webhook_eventos`.
 * · Seguridad: `ResourceUrl` se valida contra el origen oficial del ambiente (anti-SSRF)
 *   y el resultado de una compra siempre se confirma consultando `GET /v1/api/purchase/{id}`.
 */

export function validarAutorizacionWebhook(
  headerAuth: string | null | undefined,
  privateKeyOverride?: string | null
): boolean {
  const key = (privateKeyOverride ?? getTokensConfig()?.privateKey ?? '').trim()
  if (!key || !headerAuth) return false
  const esperada = Buffer.from(`Basic ${key}`, 'utf8')
  const actual = Buffer.from(headerAuth.trim(), 'utf8')
  if (actual.length !== esperada.length) return false
  return timingSafeEqual(actual, esperada)
}

export function normalizarResourceType(valor: unknown): 'Purchase' | 'Customer' | 'Desconocido' {
  if (valor === 1 || valor === '1' || String(valor ?? '').trim().toLowerCase() === 'purchase') {
    return 'Purchase'
  }
  if (valor === 2 || valor === '2' || String(valor ?? '').trim().toLowerCase() === 'customer') {
    return 'Customer'
  }
  return 'Desconocido'
}

/** Anti-SSRF: acepta solo URLs HTTPS del host oficial de CardNET del ambiente configurado. */
export function esUrlRecursoCardnetValida(
  resourceUrl: string | null | undefined,
  ambiente?: 'pruebas' | 'produccion'
): boolean {
  if (!resourceUrl) return false
  try {
    const parsed = new URL(resourceUrl)
    const amb = ambiente ?? ambienteConfigurado().ambiente
    const oficial = new URL(urlsTokens(amb).api)
    return parsed.protocol === 'https:' && parsed.origin === oficial.origin
  } catch {
    return false
  }
}

function extraerPurchaseId(
  resourceObject: Record<string, unknown> | null,
  resourceUrl: string | null,
  urlValida: boolean
): string | null {
  const delObjeto = resourceObject?.PurchaseId ?? resourceObject?.purchaseId
  if (delObjeto != null && /^\d+$/.test(String(delObjeto).trim())) {
    return String(delObjeto).trim()
  }
  if (urlValida && resourceUrl) {
    const match = /\/purchase\/(\d+)\/?$/i.exec(new URL(resourceUrl).pathname)
    if (match) return match[1]
  }
  return null
}

export type ResultadoWebhookCardnet =
  | { ok: true; duplicada: boolean; estado: 'PROCESADO' | 'IGNORADO' | 'ERROR'; purchaseId?: string | null; pagoIntentoId?: string | null }
  | { ok: false; error: string }

export async function procesarNotificacionCardnet(payload: unknown): Promise<ResultadoWebhookCardnet> {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { ok: false, error: 'Payload inválido.' }
  }
  const cuerpo = payload as Record<string, unknown>
  const notificationIdRaw = cuerpo.NotificationId ?? cuerpo.notificationId
  if (notificationIdRaw == null || !String(notificationIdRaw).trim()) {
    return { ok: false, error: 'Falta NotificationId.' }
  }
  const notificationId = String(notificationIdRaw).trim().slice(0, 128)
  const resourceType = normalizarResourceType(cuerpo.ResourceType ?? cuerpo.resourceType)
  const resourceUrlCruda =
    typeof (cuerpo.ResourceUrl ?? cuerpo.resourceUrl) === 'string'
      ? String(cuerpo.ResourceUrl ?? cuerpo.resourceUrl).trim()
      : null
  const urlValida = esUrlRecursoCardnetValida(resourceUrlCruda)
  const resourceUrl = urlValida ? resourceUrlCruda : null
  const resourceObject =
    cuerpo.ResourceObject && typeof cuerpo.ResourceObject === 'object' && !Array.isArray(cuerpo.ResourceObject)
      ? (cuerpo.ResourceObject as Record<string, unknown>)
      : null
  const purchaseId =
    resourceType === 'Purchase' ? extraerPurchaseId(resourceObject, resourceUrlCruda, urlValida) : null

  const saneado = sinSensibles(cuerpo)
  let eventoId: string
  try {
    const creado = await sinEmpresa('webhook cardnet: registrar evento idempotente', (tx) =>
      tx.cardnetWebhookEvento.create({
        data: {
          notificationId,
          resourceType,
          resourceUrl,
          purchaseId,
          estado: 'RECIBIDO',
          payload: saneado as never,
        },
        select: { id: true },
      })
    )
    eventoId = creado.id
  } catch (e) {
    if (esViolacionUnica(e)) {
      return { ok: true, duplicada: true, estado: 'PROCESADO', purchaseId }
    }
    throw e
  }

  const finalizar = async (
    estado: 'PROCESADO' | 'IGNORADO' | 'ERROR',
    extra?: { pagoIntentoId?: string | null; error?: string | null }
  ) => {
    await sinEmpresa('webhook cardnet: actualizar estado del evento', (tx) =>
      tx.cardnetWebhookEvento.update({
        where: { id: eventoId },
        data: {
          estado,
          pagoIntentoId: extra?.pagoIntentoId ?? null,
          error: extra?.error ?? null,
          procesadoAt: new Date(),
        },
      })
    ).catch((e) => logErrorBd('pagos:cardnet-webhook:finalizar', e, { eventoId }))
  }

  if (resourceType === 'Customer') {
    await finalizar('PROCESADO')
    return { ok: true, duplicada: false, estado: 'PROCESADO' }
  }

  if (resourceType !== 'Purchase' || !purchaseId) {
    await finalizar('IGNORADO', {
      error: resourceUrlCruda && !urlValida ? 'ResourceUrl rechazada (origen no oficial).' : 'Sin PurchaseId utilizable.',
    })
    return { ok: true, duplicada: false, estado: 'IGNORADO', purchaseId }
  }

  // v1.9 §10.2.1: nunca confiar solo en el cuerpo del webhook; consultar la compra en servidor.
  const consulta = await consultarCompraPorId(purchaseId).catch(() => null)
  if (!consulta?.ok) {
    await finalizar('ERROR', { error: `No se pudo consultar Purchase ${purchaseId} en CardNET.` })
    return { ok: true, duplicada: false, estado: 'ERROR', purchaseId }
  }

  const interpretado = interpretarCompraToken(consulta.json)
  const responseObj =
    consulta.json.Response && typeof consulta.json.Response === 'object'
      ? (consulta.json.Response as Record<string, unknown>)
      : consulta.json
  const order = String(responseObj.Order ?? responseObj.order ?? '').trim()

  const intento = await sinEmpresa('webhook cardnet: localizar intento por PurchaseId u Order', async (tx) => {
    const porPurchase = await tx.pagoIntento.findFirst({
      where: { proveedor: 'CARDNET', cardnetPurchaseId: purchaseId },
      orderBy: { createdAt: 'desc' },
      select: { id: true, estado: true, activadoAt: true },
    })
    if (porPurchase) return porPurchase
    if (!order) return null
    const candidatos = await tx.pagoIntento.findMany({
      where: { proveedor: 'CARDNET', id: { endsWith: order } },
      orderBy: { createdAt: 'desc' },
      take: 5,
      select: { id: true, estado: true, activadoAt: true },
    })
    return candidatos.find((c) => referenciaCobro(c.id) === order) ?? null
  })

  if (!intento) {
    await finalizar('IGNORADO', { error: `No se encontró PagoIntento para PurchaseId ${purchaseId}.` })
    return { ok: true, duplicada: false, estado: 'IGNORADO', purchaseId }
  }

  if (intento.estado === 'APROBADO' || intento.activadoAt) {
    await finalizar('PROCESADO', { pagoIntentoId: intento.id })
    return { ok: true, duplicada: false, estado: 'PROCESADO', purchaseId, pagoIntentoId: intento.id }
  }

  const rawAmount = Number(responseObj.Amount ?? NaN)
  const montoCobrado = Number.isFinite(rawAmount) ? rawAmount / 100 : null

  if (interpretado.aprobada || (interpretado.codigo && interpretado.codigo !== '00' && !interpretado.requiereActivacion)) {
    await confirmarIntento(intento.id, {
      aprobada: interpretado.aprobada,
      autorizacion: interpretado.autorizacion,
      motivo: interpretado.motivo,
      crudo: { _http: consulta.status, _origen: 'webhook', ...sinSensibles(consulta.json) },
      montoCobrado,
      cardnetPurchaseId: interpretado.purchaseId ?? purchaseId,
      cardnetTransactionId: interpretado.transactionId ?? null,
      threeDS: interpretado.threeDS ?? null,
    }).catch((e) => logErrorBd('pagos:cardnet-webhook:confirmar', e, { intentoId: intento.id, purchaseId }))
  }

  await finalizar('PROCESADO', { pagoIntentoId: intento.id })
  return { ok: true, duplicada: false, estado: 'PROCESADO', purchaseId, pagoIntentoId: intento.id }
}
