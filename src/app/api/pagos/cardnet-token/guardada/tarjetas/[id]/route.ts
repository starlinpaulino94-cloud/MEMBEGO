import { NextResponse, type NextRequest } from 'next/server'
import { getUser } from '@/lib/auth'
import { getClientIdentifier, paymentSessionLimiter } from '@/lib/rate-limit'
import { actualizarVencimientoTarjeta } from '@/modules/pagos/cardnetTokenGuardado'

export const dynamic = 'force-dynamic'

/**
 * Actualiza el vencimiento de una tarjeta guardada (`PaymentProfileUpdate`, CardNET v1.9 §6.4.1).
 */
export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const ip = getClientIdentifier(req)
  if (!(await paymentSessionLimiter(ip))) {
    return NextResponse.json({ ok: false, error: 'Demasiados intentos. Espera un momento.' }, { status: 429 })
  }
  const user = await getUser()
  if (!user || user.metadata.role !== 'CLIENTE' || !user.metadata.clienteId || !user.metadata.companyId) {
    return NextResponse.json({ ok: false, error: 'No autorizado.' }, { status: 401 })
  }
  const { id } = await context.params
  if (!id || id.length > 64) {
    return NextResponse.json({ ok: false, error: 'Tarjeta no válida.' }, { status: 400 })
  }

  let cuerpo: Record<string, unknown>
  try {
    cuerpo = (await req.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ ok: false, error: 'Solicitud ilegible.' }, { status: 400 })
  }

  const vencMes = Number(cuerpo.vencMes)
  const vencAnio = Number(cuerpo.vencAnio)
  const res = await actualizarVencimientoTarjeta({
    id,
    clienteId: user.metadata.clienteId,
    companyId: user.metadata.companyId,
    vencMes,
    vencAnio,
  })
  return NextResponse.json(res, { status: res.ok ? 200 : 400 })
}
