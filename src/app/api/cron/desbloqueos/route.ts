import { NextResponse, type NextRequest } from 'next/server'
import { autorizarCron } from '@/lib/cron-auth'
import { detectarVencimientosSinUsar, procesarDesbloqueosPendientes } from '@/modules/desbloqueos/motor'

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
    // Primero se detectan los vencimientos sin uso (crean desbloqueos nuevos) y
    // después se entrega la cola, para que lo de hoy no espere a mañana.
    const vencimientos = await detectarVencimientosSinUsar()
    const resumen = await procesarDesbloqueosPendientes()
    return NextResponse.json({ ok: true, vencimientos, ...resumen })
  } catch (e) {
    console.error('[cron-desbloqueos]', e)
    return NextResponse.json({ ok: false, error: 'Falló el cron de desbloqueos.' }, { status: 500 })
  }
}
