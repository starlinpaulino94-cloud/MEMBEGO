import { NextResponse, type NextRequest } from 'next/server'
import { getUser } from '@/lib/auth'
import { ADMIN_ROLES } from '@/types'
import { formatDate, formatMoney } from '@/lib/format'
import { respuestaCsv } from '@/lib/csv'
import { armarXlsxBloques, pideXlsx, respuestaXlsx } from '@/lib/xlsx'
import { getRegionalPrefs } from '@/modules/empresas/regional'
import { bloquesDeRetencion, getRetencion, retencionToCsv } from '@/modules/riesgo/retencion'
import { getPanelMensual } from '@/modules/riesgo/panel-mensual'

export const dynamic = 'force-dynamic'

/**
 * CSV del reporte de retención.
 *
 * Era el único reporte del panel sin ninguna forma de sacarlo. El bloque que
 * más se pide es el pasivo de servicio —usos cobrados y todavía no prestados—,
 * porque es el que hay que cruzar con la contabilidad, y hasta ahora había que
 * copiarlo a mano de la pantalla.
 */
export async function GET(req: NextRequest) {
  const user = await getUser()
  if (!user || !ADMIN_ROLES.includes(user.metadata.role)) {
    return NextResponse.json({ error: 'No autorizado.' }, { status: 403 })
  }
  const companyId = user.metadata.companyId as string | undefined
  if (!companyId) {
    return NextResponse.json({ error: 'Tu cuenta no está vinculada a una empresa.' }, { status: 400 })
  }

  const [r, prefs] = await Promise.all([getRetencion(companyId), getRegionalPrefs(companyId)])

  const panel = await getPanelMensual(companyId, prefs?.zonaHoraria ?? null)

  const datos = [r, formatMoney(r.valorPendiente, prefs), panel, (f: Date) => formatDate(f, prefs)] as const
  if (pideXlsx(req.nextUrl.searchParams)) return respuestaXlsx(await armarXlsxBloques(bloquesDeRetencion(...datos)), 'retencion')
  return respuestaCsv(retencionToCsv(...datos), 'retencion')
}
