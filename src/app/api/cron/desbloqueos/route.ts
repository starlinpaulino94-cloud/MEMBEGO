import { NextResponse, type NextRequest } from 'next/server'
import { autorizarCron } from '@/lib/cron-auth'
import { procesarDesbloqueosPendientes } from '@/modules/desbloqueos/motor'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

/**
 * Cron de reglas de desbloqueo: entrega los desbloqueos con espera cuya fecha
 * ya llegó. Idempotente (cada fila se reclama antes de entregarse). Protegido
 * con CRON_SECRET, como los demás cron.
 */
export async function GET(request: NextRequest) {
  const denegado = autorizarCron(request)
  if (denegado) return denegado
  try {
    const resumen = await procesarDesbloqueosPendientes()
    return NextResponse.json({ ok: true, ...resumen })
  } catch (e) {
    console.error('[cron-desbloqueos]', e)
    return NextResponse.json({ ok: false, error: 'Falló el cron de desbloqueos.' }, { status: 500 })
  }
}
