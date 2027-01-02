import { requireRole } from '@/lib/auth/guards'
import { conEmpresa } from '@/lib/tenant'
import { ADMIN_ROLES } from '@/types'
import { resolveCompanyId } from '@/lib/auth/company-context'
import { PageHeader } from '@/components/ui/page-header'
import { CampanaInvitacionForm } from '@/components/invitaciones/CampanaInvitacionForm'
import Link from 'next/link'
import { FormularioDeInvitacion } from '@/components/admin/marketing/FormularioDeInvitacion'
import { redisenoEncendido } from '@/modules/rediseno/interruptor'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Nueva campaña de invitación' }

export default async function NuevaCampanaInvitacionPage() {
  const user = await requireRole(ADMIN_ROLES)
  // Empresa activa del selector (respeta la selección del superadmin), para que
  // las promociones (candidatas a beneficio digital) sean las de esa empresa.
  const companyId = await resolveCompanyId(user)

  // Promociones vigentes de la empresa: candidatas a beneficio digital (E8).
  const promociones = companyId
    ? await conEmpresa(companyId,
      (tx) => tx.promocion.findMany({
          where: { companyId, activo: true, archivada: false },
          select: { id: true, titulo: true },
          orderBy: { titulo: 'asc' },
        })
    )
    : []
  if (companyId && (await redisenoEncendido(user.email))) return <FormularioDeInvitacion companyId={companyId} promociones={promociones} />

  return (
    <div className="mx-auto w-full max-w-[720px] space-y-6">
      <PageHeader
        variant="formulario"
        className="mb-0 sm:mb-0"
        back={
          <Link href="/admin/invitaciones" className="text-muted-foreground hover:text-foreground">
            ‹ Invita y Gana
          </Link>
        }
        title="Nueva campaña"
        description="Configura una campaña 'Invita y Gana' para que tus clientes traigan amigos."
      />
      <CampanaInvitacionForm promociones={promociones} companyId={companyId} />
    </div>
  )
}

