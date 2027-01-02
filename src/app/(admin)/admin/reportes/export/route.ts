import { NextResponse, type NextRequest } from 'next/server'
import { getUser } from '@/lib/auth'
import { requireSection, puedeFuncion } from '@/lib/auth/guards'
import { ADMIN_ROLES } from '@/types'
import { conEmpresa } from '@/lib/tenant'
import { zonaSegura } from '@/lib/zona-horaria'
import { armarCsvBloques, respuestaCsv } from '@/lib/csv'
import { armarXlsxBloques, pideXlsx, respuestaXlsx } from '@/lib/xlsx'
import { leerRango } from '@/modules/reportes/rango'
import { getReporte, reporteToBloques } from '@/modules/reportes/queries'
import { getSucursales } from '@/modules/admin/reportes/contexto'
import { getDinero } from '@/modules/admin/reportes/dinero'
import { redisenoEncendido } from '@/modules/rediseno/interruptor'

export const dynamic = 'force-dynamic'

/**
 * CSV del reporte con EL MISMO rango que la pantalla (viaja por query string),
 * y el mismo aislamiento por empresa. Si la exportación usara otro corte de
 * fechas que la vista, el archivo y la pantalla dirían cosas distintas.
 *
 * Desde M129 salen los SEIS bloques del reporte y no solo la serie diaria: el
 * archivo traía una sexta parte de lo que la pantalla enseñaba, sin ninguna
 * señal de que faltara el resto.
 */
export async function GET(req: NextRequest) {
  const user = await getUser()
  if (!user || !ADMIN_ROLES.includes(user.metadata.role)) {
    return NextResponse.json({ error: 'No autorizado.' }, { status: 403 })
  }
  // Descargar es su propio permiso. Ver una cifra en pantalla y llevársela en
  // un archivo que sale de la oficina no son la misma decisión.
  if (!(await requireSection('reportes', 'exportar'))) {
    return NextResponse.json({ error: 'No autorizado.' }, { status: 403 })
  }
  const companyId = user.metadata.companyId as string | undefined
  if (!companyId) {
    return NextResponse.json({ error: 'Tu cuenta no está vinculada a una empresa.' }, { status: 400 })
  }

  const empresa = await conEmpresa(companyId, (tx) =>
    tx.company.findUnique({ where: { id: companyId }, select: { name: true, zonaHoraria: true } })
  ).catch(() => null)
  const timeZone = zonaSegura(empresa?.zonaHoraria)

  const sp = Object.fromEntries(req.nextUrl.searchParams.entries())
  const rango = leerRango(sp, timeZone)
  // El mismo filtro que la pantalla. Si esto se olvidara, el archivo traería
  // las cifras que la vista oculta — y nadie se enteraría, porque el fallo no
  // se ve: se descarga.
  const verFinancieros = await puedeFuncion('reportes', 'ver_financieros')
  // La pantalla nueva filtra por sucursal y cuenta cada cobro una sola vez: su archivo tiene que decir lo mismo.
  const nuevo = await redisenoEncendido(user.email)
  const sucursal = nuevo && sp.incluye !== 'todo' ? (await getSucursales(companyId)).find((s) => s.id === sp.sucursal) : undefined
  const permisos = { verFinancieros }
  const reporte = await getReporte(companyId, rango, timeZone, { ...permisos, sucursalId: sucursal?.id })
  if (nuevo && verFinancieros) {
    const d = await getDinero(companyId, rango, { sucursalId: sucursal?.id })
    Object.assign(reporte, { ingresosCaja: d.caja, ingresosMembresias: d.membresias })
  }

  const bloques = reporteToBloques(reporte, {
    empresa: empresa?.name ?? 'Mi negocio',
    desdeDia: rango.desdeDia,
    hastaDia: rango.hastaDia,
    dias: rango.dias,
  })
  if (sucursal) bloques[0].filas.push(['Filtro por sucursal', sucursal.nombre])
  const nombre = `reporte-${rango.desdeDia}_${rango.hastaDia}`

  // El MISMO reporte, en un libro de Excel con una hoja por bloque.
  // El CSV no se toca: quien ya automatizó una descarga sigue igual.
  if (pideXlsx(req.nextUrl.searchParams)) {
    return respuestaXlsx(await armarXlsxBloques(bloques), nombre, { fechar: false })
  }

  return respuestaCsv(armarCsvBloques(bloques), nombre, { fechar: false })
}
