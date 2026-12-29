import { NextResponse, type NextRequest } from 'next/server'
import { autorizarCron } from '@/lib/cron-auth'
import { barridoEntregasDePago } from '@/modules/pagos/barrido-entregas'
import { conciliarCobrosWebEnDuda } from '@/modules/pagos/cobroWebDudoso'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

/**
 * CRON DE ENTREGAS DE PAGO (pago con tarjeta → comprobante · fase 5).
 *
 * La red de seguridad de un cobro con tarjeta aprobado: reintenta la entrega de los clientes que pagaron y no recibieron,
 * repara los comprobantes que faltan de cobros ya entregados y avisa a los administradores de lo que sigue sin resolverse.
 * Ver `modules/pagos/barrido-entregas.ts`. Ninguna parte recobra dinero y todo es idempotente: correrlo dos veces seguidas no
 * duplica reintentos, comprobantes ni avisos.
 *
 * Protegido con CRON_SECRET (`autorizarCron`, igual que el resto; Vercel lo manda también en `schedules`). Corre cada
 * media hora desde `schedules` en vercel.json: los `crons` del plan actual solo admiten uno al día. El barrido respeta su
 * espaciado entre reintentos y su aviso es uno por empresa y día.
 */
export async function GET(req: NextRequest) {
  const denegado = autorizarCron(req)
  if (denegado) return denegado
  try {
    // ANTES del barrido: los cobros web que se quedaron sin respuesta de CardNET. A cada uno se le pregunta a la pasarela
    // qué pasó (`modules/pagos/cobroWebDudoso.ts`); el que CardNET confirma se entrega aquí mismo y, si su entrega
    // tropieza, el barrido de abajo lo recoge en esta misma pasada. Tampoco recobra. Si esta parte falla, el barrido corre.
    const inicio = Date.now()
    const cobrosWeb = await conciliarCobrosWebEnDuda().catch((e) => {
      console.error('[cron-entregas-pago] cobros web en duda', e)
      return null
    })
    // El barrido se queda con lo que reste del minuto de la función (su presupuesto normal son 45s).
    const resumen = await barridoEntregasDePago({ presupuestoMs: Math.max(10_000, 45_000 - (Date.now() - inicio)) })
    return NextResponse.json({ ok: true, ...resumen, cobrosWebEnDuda: cobrosWeb })
  } catch (e) {
    console.error('[cron-entregas-pago]', e)
    return NextResponse.json({ error: 'Error interno.' }, { status: 500 })
  }
}
