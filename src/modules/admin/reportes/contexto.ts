import 'server-only'
import { puedeFuncion, requireSection } from '@/lib/auth/guards'
import { conEmpresa } from '@/lib/tenant'
import { formatDate, formatDateTime, formatMoneyExacto } from '@/lib/format'
import { zonaSegura } from '@/lib/zona-horaria'
import { getRegionalPrefs } from '@/modules/empresas/regional'
import { leerRango } from '@/modules/reportes/rango'
import type { Parametros } from '@/modules/admin/diario/nucleo'
import { paramsDelPeriodo, periodoPedido, uno } from './nucleo'

export type ContextoDeReporte = Awaited<ReturnType<typeof contextoDeReporte>>

/** Lo que pide todo reporte antes de empezar: el negocio, su hora, el periodo elegido y cómo se escriben el dinero y las fechas. */
export async function contextoDeReporte(companyId: string, sp: Parametros) {
  const empresa = await conEmpresa(companyId, (tx) => tx.company.findUnique({ where: { id: companyId }, select: { name: true, zonaHoraria: true } })).catch(() => null)
  const prefs = await getRegionalPrefs(companyId)
  const timeZone = zonaSegura(empresa?.zonaHoraria)
  const rango = leerRango(periodoPedido(sp), timeZone)
  const comparar = uno(sp, 'comparar') !== 'no'
  return {
    companyId,
    empresa: empresa?.name ?? 'Tu negocio',
    timeZone,
    rango,
    comparar,
    /** El periodo, escrito para viajar en los enlaces y en las descargas. */
    periodo: paramsDelPeriodo(rango, comparar),
    dinero: (n: number) => formatMoneyExacto(n, prefs),
    fecha: (d: Date) => formatDate(d, prefs, { day: 'numeric', month: 'short' }),
    fechaLarga: (d: Date) => formatDate(d, prefs, { day: 'numeric', month: 'short', year: 'numeric' }),
    fechaHora: (d: Date) => formatDate(d, prefs, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }),
    generado: formatDateTime(new Date(), prefs),
  }
}

export const getSucursales = (companyId: string): Promise<{ id: string; nombre: string }[]> =>
  conEmpresa(companyId, (tx) => tx.sucursal.findMany({ where: { companyId }, select: { id: true, nombre: true }, orderBy: { nombre: 'asc' } })).catch(() => [])

/** El equipo, nunca los clientes. Solo se pide con el permiso de ver empleados. */
export const getEquipo = (companyId: string): Promise<{ id: string; name: string }[]> =>
  conEmpresa(companyId, (tx) =>
    tx.user.findMany({ where: { role: { not: 'CLIENTE' }, OR: [{ companyId }, { empresasAcceso: { some: { companyId } } }] }, select: { id: true, name: true }, orderBy: { name: 'asc' } })
  ).catch(() => [])

/** Qué puede ver y hacer esta persona en los reportes. Lo que no puede ver no se pregunta a la base. */
export async function permisosDeReportes() {
  const [dinero, empleados, datos, exportar, clientes] = [
    await puedeFuncion('reportes', 'ver_financieros'),
    await puedeFuncion('reportes', 'ver_empleados'),
    await puedeFuncion('reportes', 'ver_datos_personales'),
    await puedeFuncion('reportes', 'exportar'),
    (await requireSection('clientes')) !== null,
  ]
  return { dinero, empleados, datos, exportar, clientes }
}
