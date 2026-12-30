import { NextResponse, type NextRequest } from 'next/server'
import {
  procesarNotificacionCardnet,
  validarAutorizacionWebhook,
} from '@/modules/pagos/cardnetWebhook'
import { logErrorBd } from '@/lib/prisma-errors'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

/**
 * WEBHOOK OFICIAL DE CARDNET (v1.9 cap. 10).
 *
 * · Valida `Authorization: Basic {PrivateAccountKey}` en tiempo constante (401 si falla).
 * · Idempotente por `NotificationId` (`cardnet_webhook_eventos`).
 * · Responde únicamente con código HTTP 200 al procesar o descartar un duplicado.
 */
export async function POST(req: NextRequest) {
  if (!validarAutorizacionWebhook(req.headers.get('authorization'))) {
    return new NextResponse(null, { status: 401 })
  }

  let cuerpo: unknown
  try {
    cuerpo = await req.json()
  } catch {
    return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 })
  }

  try {
    const res = await procesarNotificacionCardnet(cuerpo)
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: 400 })
    }
    return new NextResponse(null, { status: 200 })
  } catch (e) {
    logErrorBd('pagos:cardnet-webhook:route', e, {})
    return new NextResponse(null, { status: 500 })
  }
}
