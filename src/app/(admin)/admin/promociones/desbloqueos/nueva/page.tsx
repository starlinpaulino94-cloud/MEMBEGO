import Link from 'next/link'
import { ADMIN_ROLES } from '@/types'
import { requireRole } from '@/lib/auth/guards'
import { requireCompanyContext } from '@/lib/auth/company-context'
import { promocionesParaReglas } from '@/modules/desbloqueos/queries'
import { ReglaDesbloqueoForm } from '@/components/admin/ReglaDesbloqueoForm'
import { PageHeader } from '@/components/ui/page-header'

export const dynamic = 'force-dynamic'

export default async function NuevaReglaPage() {
  const user = await requireRole(ADMIN_ROLES)
  const companyId = await requireCompanyContext(user)
  const promociones = await promocionesParaReglas(companyId)

  return (
    <div className="mx-auto w-full max-w-[720px] space-y-6">
      <PageHeader
        variant="formulario"
        className="mb-0 sm:mb-0"
        back={
          <Link href="/admin/promociones/desbloqueos" className="text-muted-foreground hover:text-foreground">
            ‹ Desbloqueos
          </Link>
        }
        title="Nueva regla de desbloqueo"
        description="Cuando un cliente hace algo con una promoción, otra se le desbloquea sola."
      />
      <ReglaDesbloqueoForm promociones={promociones} />
    </div>
  )
}
