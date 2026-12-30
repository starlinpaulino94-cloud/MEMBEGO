import { NextResponse, type NextRequest } from 'next/server'
import { getUser } from '@/lib/auth'
import { FULL_ADMIN_ROLES } from '@/types'
import { getClientIdentifier, paymentLimiter } from '@/lib/rate-limit'
import {
  anularCobroCardnet,
  devolverCobroCardnet,
  listarDevolucionesDeIntento,
} from '@/modules/pagos/cardnetPostventa'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

/**
 * POSTVENTA CARDNET v1.9 (cap. 9):
 *  · GET  ?intentoId=...  → historial de `pago_devoluciones` del cobro.
 *  · POST { intentoId, accion: 'anular' | 'devolver', montoPesos?, motivo }
 */
export async function GET(req: NextRequest) {
  const user = await getUser()
  if (!user || !FULL_ADMIN_ROLES.includes(user.metadata.role) || !user.metadata.companyId) {
    return NextResponse.json({ ok: false, error: 'No autorizado.' }, { status: 401 })
  }
  const intentoId = req.nextUrl.searchParams.get('intentoId')?.trim()
  if (!intentoId) {
    return NextResponse.json({ ok: false, error: 'Falta intentoId.' }, { status: 400 })
  }
  const devoluciones = await listarDevolucionesDeIntento(user.metadata.companyId, intentoId)
  return NextResponse.json({ ok: true, devoluciones })
}

export async function POST(req: NextRequest) {
  const id = getClientIdentifier(req)
  if (!(await paymentLimiter(id))) {
    return NextResponse.json({ ok: false, error: 'Demasiados intentos. Espera un momento.' }, { status: 429 })
  }
  const user = await getUser()
  if (!user || !FULL_ADMIN_ROLES.includes(user.metadata.role) || !user.metadata.companyId) {
    return NextResponse.json({ ok: false, error: 'No autorizado.' }, { status: 401 })
  }
  let cuerpo: Record<string, unknown>
  try {
    cuerpo = (await req.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ ok: false, error: 'Solicitud ilegible.' }, { status: 400 })
  }

  const intentoId = typeof cuerpo.intentoId === 'string' ? cuerpo.intentoId.trim() : ''
  const accion = typeof cuerpo.accion === 'string' ? cuerpo.accion.trim() : ''
  const motivo = typeof cuerpo.motivo === 'string' ? cuerpo.motivo : ''
  const montoPesos = typeof cuerpo.montoPesos === 'number' ? cuerpo.montoPesos : undefined
  if (!intentoId) {
    return NextResponse.json({ ok: false, error: 'Falta intentoId.' }, { status: 400 })
  }

  const actor = {
    userId: user.metadata.dbUserId ?? null,
    ipAddress: id,
    userAgent: req.headers.get('user-agent'),
  }

  const res =
    accion === 'anular'
      ? await anularCobroCardnet({ companyId: user.metadata.companyId, intentoId, motivo, actor })
      : accion === 'devolver'
        ? await devolverCobroCardnet({ companyId: user.metadata.companyId, intentoId, montoPesos, motivo, actor })
        : { ok: false as const, error: 'Acción inválida. Usa "anular" o "devolver".' }

  return NextResponse.json(res, { status: res.ok ? 200 : 400 })
}
