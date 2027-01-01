import { NextResponse, type NextRequest } from 'next/server'
import { requireSection } from '@/lib/auth/guards'
import { resolveCompanyId } from '@/lib/auth/company-context'
import { respuestaCsv, textoCsv } from '@/lib/csv'
import { zonaDeEmpresa } from '@/modules/empresas/hoy'
import { leerFiltrosDeComprobantes } from '@/modules/registros/panel-nuevo'
import { getRegistrosParaExport, registrosToCsv } from '@/modules/registros/queries'

export const dynamic = 'force-dynamic'

/** Los comprobantes que se están viendo (o todos), en un archivo que abre Excel. El mismo permiso que la pantalla. */
export async function GET(req: NextRequest) {
  const user = await requireSection('facturas')
  const companyId = user ? await resolveCompanyId(user) : null
  if (!companyId) return NextResponse.json({ error: 'No autorizado.' }, { status: 403 })

  const sp = Object.fromEntries(req.nextUrl.searchParams)
  const zona = await zonaDeEmpresa(companyId)
  const filas = await getRegistrosParaExport(companyId, leerFiltrosDeComprobantes(sp.incluye === 'todo' ? { desde: sp.desde, hasta: sp.hasta } : sp), zona)
  // El nombre y el detalle los pudo escribir un cliente.
  return respuestaCsv(registrosToCsv(filas.map((f) => ({ ...f, cliente: textoCsv(f.cliente), detalle: textoCsv(f.detalle) })), zona), 'comprobantes')
}
