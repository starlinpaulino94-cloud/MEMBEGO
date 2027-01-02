import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { ADMIN_ROLES } from '@/types'
import { requireRole } from '@/lib/auth/guards'
import { resolveCompanyId } from '@/lib/auth/company-context'
import { getGrowthAdminData, getGrowthRule } from '@/modules/growth/queries'
import { PageHeader } from '@/components/ui/page-header'
import { SinEmpresaActiva } from '@/components/admin/SinEmpresaActiva'
import { ReglaRecompensaForm } from '@/components/growth/ReglaRecompensaForm'
import { CambiarRegla, FichaDeReglaNueva, FormularioDeRegla, pasoDeRegla } from '@/components/admin/marketing/Reglas'
import { redisenoEncendido } from '@/modules/rediseno/interruptor'

export const dynamic = 'force-dynamic'

export const metadata = { title: 'Editar regla de recompensa' }

export default async function EditarReglaPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<Record<string, string | undefined>>
}) {
  const user = await requireRole(ADMIN_ROLES)
  const companyId = await resolveCompanyId(user)
  if (!companyId) return <SinEmpresaActiva seccion="tus reglas de recompensa" />

  const { id } = await params
  // La consulta filtra por empresa: una regla de otra empresa es un 404, no un
  // formulario que se pueda guardar.
  const [regla, { promos, plans, rules }] = await Promise.all([
    getGrowthRule(companyId, id),
    getGrowthAdminData(companyId),
  ])
  if (await redisenoEncendido(user.email)) {
    const { ver } = await searchParams
    const vista = rules.find((r) => r.id === id)
    if (!regla || !vista) {
      if (ver === 'eliminar') redirect('/admin/crecimiento')
      notFound()
    }
    const paso = pasoDeRegla(ver, vista.activo)
    if (paso) return <CambiarRegla tipo="regla" id={id} nombre={vista.nombre} paso={paso} />
    if (ver !== 'editar') return <FichaDeReglaNueva r={vista} />
    // Lo que ya tiene puesto se ofrece aunque esté en pausa: guardar no debe quitárselo.
    const falta = regla.recompensaPromocionId && !promos.some((p) => p.id === regla.recompensaPromocionId) ? [{ id: regla.recompensaPromocionId, titulo: vista.recompensaPromocion ?? 'La que tiene ahora' }] : []
    const plan = regla.planId && !plans.some((p) => p.id === regla.planId) ? [{ id: regla.planId, nombre: 'El plan que tiene ahora' }] : []
    return <FormularioDeRegla r={regla} promociones={[...falta, ...promos]} planes={[...plan, ...plans]} />
  }
  if (!regla) notFound()

  return (
    <div className="mx-auto w-full max-w-[720px] space-y-6">
      <PageHeader
        variant="formulario"
        className="mb-0 sm:mb-0"
        back={
          <Link href="/admin/crecimiento/recompensas" className="text-muted-foreground hover:text-foreground">
            ‹ Reglas de recompensa
          </Link>
        }
        title={regla.nombre}
        description="Los cambios aplican a las recompensas que se entreguen a partir de ahora; lo ya entregado no se toca."
      />

      <ReglaRecompensaForm promos={promos} plans={plans} regla={regla} />
    </div>
  )
}
