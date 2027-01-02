import { NextResponse, type NextRequest } from 'next/server'
import { autorizarCron } from '@/lib/cron-auth'
import { activarCampanasProgramadas } from '@/modules/geo/segmentacion/campanas'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

/**
 * CRON DE CAMPAÑAS PROGRAMADAS. Una campaña se programa con día y HORA, y el cron diario solo pasa a las 9:00 UTC: la de las
 * 3 de la tarde salía a la mañana siguiente. Este pasa cada media hora (`schedules` en vercel.json). Es idempotente: activar
 * cambia el estado y la siguiente pasada ya no la ve. El diario sigue llamando a lo mismo, como red de seguridad.
 */
export async function GET(req: NextRequest) {
  const denegado = autorizarCron(req)
  if (denegado) return denegado
  return NextResponse.json({ ok: true, ...(await activarCampanasProgramadas()) })
}
