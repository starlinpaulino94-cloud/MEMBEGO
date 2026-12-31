import { NextResponse, type NextRequest } from 'next/server'
import { resolverRetorno3DS } from '@/modules/pagos/cardnet3dsToken'
import { appUrl } from '@/lib/site'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

/**
 * RETORNO DEL RETO 3D SECURE (CardNET v1.9 §8.5).
 *
 * Acepta `GET` y `POST` (el banco puede redirigir por cualquiera de los dos).
 * Ignora `transStatus` / `paymentStatus` del navegador: consulta `GET /v1/api/purchase/{id}`
 * en el servidor antes de confirmar el pago y redirige (303) al destino del cliente.
 */
async function manejarRetorno(req: NextRequest) {
  const s = req.nextUrl.searchParams.get('s')
  let purchaseId =
    req.nextUrl.searchParams.get('purchaseId') ??
    req.nextUrl.searchParams.get('PurchaseId') ??
    null

  if (!purchaseId && req.method === 'POST') {
    const contentType = req.headers.get('content-type') ?? ''
    if (contentType.includes('application/x-www-form-urlencoded') || contentType.includes('multipart/form-data')) {
      const form = await req.formData().catch(() => null)
      const val = form?.get('purchaseId') ?? form?.get('PurchaseId')
      if (typeof val === 'string') purchaseId = val
    } else if (contentType.includes('application/json')) {
      const json = (await req.json().catch(() => null)) as Record<string, unknown> | null
      const val = json?.purchaseId ?? json?.PurchaseId
      if (typeof val === 'string' || typeof val === 'number') purchaseId = String(val)
    }
  }

  const res = await resolverRetorno3DS({ tokenFirmado: s, purchaseId })
  const basePath = res.compraId
    ? '/cliente/compras'
    : res.membershipId
      ? `/membresia/${encodeURIComponent(res.membershipId)}`
      : '/mis-membresias'
  const destino = new URL(basePath, appUrl())
  destino.searchParams.set('pago3ds', res.estado)
  if (res.intentoId) destino.searchParams.set('intento', res.intentoId)

  return NextResponse.redirect(destino, 303)
}

export async function GET(req: NextRequest) {
  return manejarRetorno(req)
}

export async function POST(req: NextRequest) {
  return manejarRetorno(req)
}
