import { redirect } from 'next/navigation'
import { AjustesNuevos, ElegirMiembro } from '@/components/admin/clientela/Ajustes'
import { Ajustar } from '@/components/admin/clientela/FormulariosDeMembresia'
import { RUTA_AJUSTES, RUTA_MIEMBROS } from '@/components/admin/clientela/rutas'
import { Exportar, POR_PAGINA } from '@/components/admin/diario/piezas'
import { requireCompanyContext } from '@/lib/auth/company-context'
import { puedeFuncion, requireRole } from '@/lib/auth/guards'
import { leerPaginacion } from '@/lib/paginacion'
import { getAjustes, getMiembro, getMiembros } from '@/modules/admin/clientela/miembros'
import { direccion, texto } from '@/modules/admin/diario/nucleo'
import { cuandoCorto } from '@/modules/orders/formato'
import { redisenoEncendido } from '@/modules/rediseno/interruptor'
import { ADMIN_ROLES } from '@/types'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Ajustar usos' }

/** La lista de ajustes solo existe en el diseño nuevo; en el de hoy se ajusta desde la fila de cada membresía. */
export default async function AjustesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireRole(ADMIN_ROLES)
  const companyId = await requireCompanyContext(user)
  if (!(await redisenoEncendido(user.email))) redirect(RUTA_MIEMBROS)
  const sp = await searchParams
  const ahora = new Date()
  const puedeAjustar = await puedeFuncion('membresias', 'ajustar_lavados')
  const filtros = { q: texto(sp.q) || undefined, motivo: texto(sp.motivo) || undefined }

  if (sp.ver === 'exportar') return <div className="emp-pantalla"><Exportar volver={direccion(RUTA_AJUSTES, filtros)} destino={`${RUTA_AJUSTES}/export`} filtros={filtros} /></div>
  if (sp.ver === 'ajustar' && puedeAjustar) {
    const elegido = texto(sp.miembro)
    const miembro = elegido ? await getMiembro(companyId, elegido) : null
    if (miembro && !miembro.m.plan.esIlimitado) return <Ajustar m={miembro.m} volver={RUTA_AJUSTES} />
    const { filas } = await getMiembros(companyId, { estado: 'ACTIVA', q: filtros.q }, leerPaginacion({}, 40), ahora)
    return <ElegirMiembro miembros={filas} q={filtros.q ?? ''} ahora={ahora} />
  }

  const paginacion = leerPaginacion(sp, POR_PAGINA)
  const datos = await getAjustes(companyId, filtros, paginacion).catch((e: unknown) => {
    console.error('[admin-ajustes] diseño nuevo', e)
    return null
  })
  return <AjustesNuevos datos={datos} filtros={filtros} paginacion={paginacion} puedeAjustar={puedeAjustar} cuando={(d) => cuandoCorto(d, ahora)} />
}
