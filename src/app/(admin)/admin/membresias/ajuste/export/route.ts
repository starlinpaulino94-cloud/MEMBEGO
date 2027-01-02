import { NextResponse, type NextRequest } from 'next/server'
import { requireSection } from '@/lib/auth/guards'
import { armarCsv, fechaCsv, respuestaCsv, textoCsv, TOPE_EXPORTACION } from '@/lib/csv'
import { conEmpresa } from '@/lib/tenant'
import { getAjustes } from '@/modules/admin/clientela/miembros'

export const dynamic = 'force-dynamic'

/** Los ajustes de usos en un archivo: lo mismo que la lista, con los mismos filtros. */
export async function GET(request: NextRequest) {
  const user = await requireSection('membresias')
  const companyId = user?.metadata.companyId
  if (!companyId) return NextResponse.json({ error: 'No autorizado.' }, { status: 403 })
  const sp = request.nextUrl.searchParams
  const empresa = await conEmpresa(companyId, (tx) => tx.company.findUnique({ where: { id: companyId }, select: { zonaHoraria: true } }))
  const { filas } = await getAjustes(companyId, { q: sp.get('q')?.trim() || undefined, motivo: sp.get('motivo')?.trim() || undefined }, { saltar: 0, tomar: TOPE_EXPORTACION })
  const cuerpo = filas.map((a) => [
    textoCsv(a.cliente),
    textoCsv(a.plan),
    a.antes ?? '',
    a.delta,
    a.despues ?? '',
    textoCsv(a.motivo),
    textoCsv(a.quien),
    fechaCsv(a.cuando, empresa?.zonaHoraria || 'America/Santo_Domingo', true),
    a.id,
  ])
  return respuestaCsv(armarCsv(['Cliente', 'Plan', 'Usos antes', 'Ajuste', 'Usos después', 'Motivo', 'Autorizado por', 'Fecha y hora', 'N.º de comprobante'], cuerpo), 'ajustes-de-usos')
}
