import { NextResponse, type NextRequest } from 'next/server'
import { getUser } from '@/lib/auth'
import { getClientIdentifier, paymentLimiter } from '@/lib/rate-limit'
import { usarPurchase3ds } from '@/lib/payments/cardnet-tokens'
import { normalizarCodigoActivacion } from '@/lib/payments/cardnet-tokens-core'
import {
  activarYCobrarTarjetaGuardadaCon3DS,
  deviceDataNavegadorSchema,
} from '@/modules/pagos/cardnet3dsToken'
import { activarPerfilSesionCardnet } from '@/modules/pagos/cardnetCliente'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function POST(request: NextRequest) {
  const user = await getUser()
  if (!user || user.metadata.role !== 'CLIENTE' || !user.metadata.clienteId || !user.metadata.companyId) {
    return NextResponse.json({ ok: false, error: 'No autorizado.' }, { status: 401 })
  }
  const identifier = getClientIdentifier(request)
  if (!(await paymentLimiter(identifier))) {
    return NextResponse.json({ ok: false, error: 'Demasiados intentos de activación.' }, { status: 429 })
  }
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ ok: false, error: 'La solicitud de activación no es válida.' }, { status: 400 })
  }

  if (usarPurchase3ds() && body && typeof body === 'object' && !Array.isArray(body)) {
    const rec = body as Record<string, unknown>
    const tarjetaGuardadaId = typeof rec.tarjetaGuardadaId === 'string' ? rec.tarjetaGuardadaId.trim() : ''
    const codigoRaw = typeof rec.activationCode === 'string' ? rec.activationCode : ''
    const parsedDevice = deviceDataNavegadorSchema.safeParse(rec.deviceData)
    if (tarjetaGuardadaId && parsedDevice.success) {
      const codigo = normalizarCodigoActivacion(codigoRaw)
      if (!codigo) {
        return NextResponse.json(
          { ok: false, status: 'activation_required', error: 'El código debe tener 6 letras o números.' },
          { status: 400 }
        )
      }
      const res = await activarYCobrarTarjetaGuardadaCon3DS({
        user,
        membershipId: typeof rec.membershipId === 'string' ? rec.membershipId : null,
        compraId: typeof rec.compraId === 'string' ? rec.compraId : null,
        tarjetaGuardadaId,
        codigo,
        clienteIp: identifier,
        userAgent: request.headers.get('user-agent'),
        acceptHeader: request.headers.get('accept'),
        deviceData: parsedDevice.data,
      })
      if (res.estado === 'aprobado') {
        return NextResponse.json(
          { ok: true, status: 'approved', compraId: res.compraId, membershipId: res.membershipId },
          { status: 200 }
        )
      }
      if (res.estado === 'reto_3ds') {
        return NextResponse.json(
          {
            ok: true,
            status: 'reto_3ds',
            challengeUrl: res.challengeUrl,
            challengeToken: res.challengeToken,
            intentoId: res.intentoId,
          },
          { status: 200 }
        )
      }
      if (res.estado === 'rechazado') {
        return NextResponse.json({ ok: false, status: 'declined', error: res.motivo }, { status: 200 })
      }
      if (res.estado === 'pendiente_activacion') {
        return NextResponse.json({ ok: false, status: 'activation_required', error: res.motivo }, { status: 409 })
      }
      if (res.estado === 'en_verificacion') {
        return NextResponse.json({ ok: false, status: 'en_verificacion', error: res.motivo }, { status: 409 })
      }
      return NextResponse.json({ ok: false, error: res.motivo }, { status: 400 })
    }
  }

  const reply = await activarPerfilSesionCardnet(request, user, body)
  return NextResponse.json(reply.body, { status: reply.status })
}
