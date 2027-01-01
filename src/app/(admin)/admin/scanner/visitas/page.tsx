import { notFound, redirect } from 'next/navigation'
import { puedeFuncion, puedeSeccion, requireRole } from '@/lib/auth/guards'
import { requireCompanyContext } from '@/lib/auth/company-context'
import { FichaVisita, RevertirVisita, VisitasNuevas } from '@/components/admin/diario/visitas/VisitasNuevas'
import { texto } from '@/modules/admin/diario/nucleo'
import { zonaDeEmpresa } from '@/modules/empresas/hoy'
import { redisenoEncendido } from '@/modules/rediseno/interruptor'
import { fichaDeVisita, visitasDeHoy } from '@/modules/visitas/hoy'
import { GRUPOS_DE_VISITAS, sePuedeRevertir } from '@/modules/visitas/hoy-nucleo'
import { ADMIN_ROLES } from '@/types'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Visitas de hoy' }

/** Solo existe en el diseño nuevo: con él apagado, las visitas de hoy siguen al pie del escáner. */
export default async function VisitasDeHoyPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireRole(ADMIN_ROLES)
  if (!(await redisenoEncendido(user.email)) || !(await puedeSeccion('scanner'))) redirect('/admin/scanner')
  const companyId = await requireCompanyContext(user)
  const sp = await searchParams
  const [zona, puedeRevertir] = await Promise.all([zonaDeEmpresa(companyId), puedeFuncion('scanner', 'revertir')])
  const formato = new Intl.DateTimeFormat('es-DO', { timeZone: zona, timeStyle: 'short' })
  const hora = (d: Date) => formato.format(d)

  const visitId = texto(sp.visita)
  if (visitId) {
    const v = await fichaDeVisita(companyId, visitId)
    if (!v) notFound()
    return sp.ver === 'revertir' && puedeRevertir && sePuedeRevertir(v) ? <RevertirVisita v={v} /> : <FichaVisita v={v} hora={hora} puedeRevertir={puedeRevertir} />
  }

  const grupo = GRUPOS_DE_VISITAS.find((g) => g.clave === sp.grupo)?.clave ?? ''
  const [visitas, puedePedidos] = await Promise.all([
    visitasDeHoy(companyId).catch((e: unknown) => {
      console.error('[visitas-de-hoy]', e)
      return null
    }),
    puedeSeccion('pedidos-membego'),
  ])
  return <VisitasNuevas visitas={visitas} grupo={grupo} hora={hora} puedeRevertir={puedeRevertir} puedePedidos={puedePedidos} />
}
