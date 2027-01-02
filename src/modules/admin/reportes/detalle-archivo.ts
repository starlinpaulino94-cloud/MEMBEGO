import 'server-only'
import { NextResponse, type NextRequest } from 'next/server'
import { getUser } from '@/lib/auth'
import { puedeFuncion, requireSection } from '@/lib/auth/guards'
import { armarCsv, respuestaCsv, textoCsv, TOPE_EXPORTACION } from '@/lib/csv'
import { armarXlsxBloques, pideXlsx, respuestaXlsx } from '@/lib/xlsx'
import { ADMIN_ROLES } from '@/types'
import { contextoDeReporte } from './contexto'
import { DETALLES, type QueDetalle } from './detalles'
import { ordenPedido, vistaPedida } from './nucleo'

/**
 * El archivo del detalle de un reporte: las mismas filas que la pantalla, con su filtro y su permiso. Lo que escribió una
 * persona pasa por `textoCsv`, que desarma las fórmulas de hoja de cálculo.
 */
export async function archivoDelDetalle(req: NextRequest, que: QueDetalle): Promise<Response> {
  const user = await getUser()
  if (!user || !ADMIN_ROLES.includes(user.metadata.role)) return NextResponse.json({ error: 'No autorizado.' }, { status: 403 })
  if (!(await requireSection('reportes', 'exportar'))) return NextResponse.json({ error: 'No autorizado.' }, { status: 403 })
  if (que === 'finanzas' && !(await requireSection('reportes', 'ver_financieros'))) return NextResponse.json({ error: 'No autorizado.' }, { status: 403 })
  const companyId = user.metadata.companyId
  if (!companyId) return NextResponse.json({ error: 'Tu cuenta no está vinculada a una empresa.' }, { status: 400 })

  const sp = Object.fromEntries(req.nextUrl.searchParams.entries())
  const ctx = await contextoDeReporte(companyId, sp)
  const verEmpleados = await puedeFuncion('reportes', 'ver_empleados')
  const { titulo, vistas, leer } = DETALLES[que]
  const vista = vistaPedida<string>(vistas, sp.vista ?? '')
  const todo = sp.incluye === 'todo'
  const d = await leer(
    companyId,
    ctx.rango,
    {
      vista,
      buscar: todo ? '' : (sp.q ?? '').trim().slice(0, 80),
      orden: ordenPedido(sp),
      sucursalId: todo ? undefined : sp.sucursal || undefined,
      empleadoId: todo || !verEmpleados ? undefined : sp.empleado || undefined,
      servicio: todo ? undefined : sp.servicio || undefined,
      plan: todo ? undefined : sp.plan || undefined,
      verEmpleados,
    },
    { saltar: 0, tomar: TOPE_EXPORTACION }
  )
  const columnas = d.columnas.some((c) => c.clave === 'cliente') ? d.columnas : [{ clave: 'cliente', encabezado: 'Cliente' }, ...d.columnas]
  const filas = d.filas.map((f) =>
    columnas.map((c): string | number => {
      const v = c.clave === 'cliente' ? (f.cliente?.nombre ?? null) : (f.valores[c.clave] ?? null)
      if (v === null) return ''
      if (v instanceof Date) return 'tipo' in c && c.tipo === 'fecha' ? ctx.fecha(v) : ctx.fechaHora(v)
      if (typeof v === 'number') return 'tipo' in c && c.tipo === 'dinero' ? Number(v.toFixed(2)) : v
      return textoCsv(typeof v === 'object' ? v.texto : v)
    })
  )
  const encabezados = columnas.map((c) => c.encabezado)
  const nombre = `detalle-${que}-${ctx.rango.desdeDia}-a-${ctx.rango.hastaDia}`
  if (pideXlsx(req.nextUrl.searchParams)) return respuestaXlsx(await armarXlsxBloques([{ titulo, encabezados, filas }]), nombre, { fechar: false })
  return respuestaCsv(armarCsv(encabezados, filas), nombre, { fechar: false })
}
