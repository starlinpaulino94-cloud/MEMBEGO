import { notFound, redirect } from 'next/navigation'
import { conEmpresa } from '@/lib/tenant'
import { requireRole } from '@/lib/auth/guards'
import { ADMIN_ROLES } from '@/types'
import { requireCompanyContext } from '@/lib/auth/company-context'
import { CampanaForm } from '@/components/admin/CampanaForm'
import { CambiarGrupo, EliminarGrupo } from '@/components/admin/marketing/CampanasQueAgrupan'
import { PantallaDeGrupos } from '@/components/admin/marketing/ListaDeCampanas'
import { redisenoEncendido } from '@/modules/rediseno/interruptor'
import Link from 'next/link'
import { PageHeader } from '@/components/ui/page-header'

export const dynamic = 'force-dynamic'

export default async function EditarCampanaPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<Record<string, string | undefined>>
}) {
  const user = await requireRole(ADMIN_ROLES)
  const companyId = await requireCompanyContext(user)
  const { id } = await params

  const campana = await conEmpresa(companyId,
    (tx) => tx.campana.findUnique({ where: { id } })
  )
  const nuevo = await redisenoEncendido(user.email)
  const { ver } = await searchParams
  // Se acaba de eliminar desde aquí: a la lista, no a «no encontramos esta página».
  if (!campana && nuevo && ver === 'eliminar') redirect('/admin/campanas/nueva')
  if (!campana) notFound()
  if (companyId && campana.companyId !== companyId) notFound()
  if (nuevo) {
    if (ver === 'eliminar') return <EliminarGrupo id={campana.id} nombre={campana.nombre} />
    if (ver === 'pausar' || ver === 'activar') return <CambiarGrupo c={campana} />
    return <PantallaDeGrupos companyId={companyId} c={campana} />
  }

  return (
    <div className="mx-auto w-full max-w-[720px] space-y-6">
      <PageHeader
        variant="formulario"
        className="mb-0 sm:mb-0"
        back={
          <Link href="/admin/campanas" className="text-muted-foreground hover:text-foreground">
            ‹ Campañas
          </Link>
        }
        title="Editar campaña"
        description={campana.nombre}
      />
      <CampanaForm
        existing={{
          id: campana.id,
          nombre: campana.nombre,
          descripcion: campana.descripcion,
          fechaInicio: campana.fechaInicio,
          fechaFin: campana.fechaFin,
          activo: campana.activo,
        }}
      />
    </div>
  )
}

