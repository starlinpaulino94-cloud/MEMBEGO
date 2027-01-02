import { redirect } from 'next/navigation'
import { conEmpresa } from '@/lib/tenant'
import { requireRole } from '@/lib/auth/guards'
import { ADMIN_ROLES } from '@/types'
import { resolveCompanyId } from '@/lib/auth/company-context'
import { getRuletaPremiosAdmin } from '@/modules/engagement/ruleta'
import { COSTO_RULETA } from '@/lib/gamificacion'
import { PageHeader } from '@/components/ui/page-header'
import { SinEmpresaActiva } from '@/components/admin/SinEmpresaActiva'
import { RuletaAdmin, type PremioRow } from '@/components/gamificacion/RuletaAdmin'
import { FormularioDePremio } from '@/components/admin/marketing/FormularioDePremio'
import { CambiarPremio, RuletaNueva } from '@/components/admin/marketing/Ruleta'
import { zonaSegura } from '@/lib/zona-horaria'
import { texto } from '@/modules/admin/diario/nucleo'
import { inicioDelMes } from '@/modules/admin/marketing/nucleo'
import { getRuletaDesde } from '@/modules/admin/marketing/premios'
import { getRegionalPrefs } from '@/modules/empresas/regional'
import { redisenoEncendido } from '@/modules/rediseno/interruptor'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Ruleta de premios' }

export default async function AdminGamificacionPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireRole(ADMIN_ROLES)
  const companyId = await resolveCompanyId(user)
  if (!companyId) {
    return <SinEmpresaActiva seccion="la ruleta de premios" />
  }

  // `getRuletaPremiosAdmin` abre su propia transacción: fuera del envoltorio,
  // que anidarlas agota el pool con el pooler por delante.
  const [premiosRaw, promociones] = await Promise.all([
    getRuletaPremiosAdmin(companyId),
    conEmpresa(companyId,
      (tx) =>
        tx.promocion.findMany({
          where: { companyId, activo: true, archivada: false },
          select: { id: true, titulo: true },
          orderBy: { titulo: 'asc' },
        })
    ),
  ])

  if (await redisenoEncendido(user.email)) {
    const sp = await searchParams
    if (sp.premio === 'nuevo') return <FormularioDePremio nombre={texto(sp.nombre, 60)} promociones={promociones} />
    if (sp.premio) {
      const p = premiosRaw.find((x) => x.id === sp.premio)
      if (!p) redirect('/admin/gamificacion')
      if (sp.ver === 'eliminar' || sp.ver === (p.activo ? 'pausar' : 'reanudar')) return <CambiarPremio id={p.id} nombre={p.nombre} ver={sp.ver as 'eliminar'} />
      const puesta = p.promocion && !promociones.some((x) => x.id === p.promocionId) ? [p.promocion] : []
      return <FormularioDePremio p={p} promociones={[...puesta, ...promociones]} />
    }
    const zona = zonaSegura((await getRegionalPrefs(companyId))?.zonaHoraria)
    const mes = await getRuletaDesde(companyId, inicioDelMes(new Date(), zona)).catch((e) => {
      console.error('[admin-ruleta] mes', e)
      return null
    })
    return <RuletaNueva premios={premiosRaw} mes={mes} tabla={sp.vista === 'tabla'} />
  }

  const premios: PremioRow[] = premiosRaw.map((p) => ({
    id: p.id,
    nombre: p.nombre,
    tipo: p.tipo,
    promocionId: p.promocionId,
    promocion: p.promocion,
    probabilidad: p.probabilidad,
    color: p.color,
    activo: p.activo,
    orden: p.orden,
  }))

  return (
    <div className="space-y-6">
      <PageHeader
        title="Ruleta de premios"
        description={`Tus clientes gastan ${COSTO_RULETA} puntos por giro y pueden ganar los premios que configures aquí. Los puntos se ganan usando beneficios e invitando amigos.`}
      />
      <RuletaAdmin premios={premios} promociones={promociones} />
    </div>
  )
}

