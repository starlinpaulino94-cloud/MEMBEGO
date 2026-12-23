import Link from 'next/link'
import { conEmpresa } from '@/lib/tenant'
import { requireRole } from '@/lib/auth/guards'
import { ADMIN_ROLES } from '@/types'
import { resolveCompanyId } from '@/lib/auth/company-context'
import { promocionPrefill } from '@/modules/admin/plantillas'
import { PromocionForm } from '@/components/admin/PromocionForm'
import { opcionesDeAudiencia } from '@/modules/admin/audienciaPromocion'
import { PageHeader } from '@/components/ui/page-header'
import { LayoutTemplate } from 'lucide-react'

export const dynamic = 'force-dynamic'

export default async function NuevaPromocionPage({
  searchParams,
}: {
  searchParams: Promise<{ plantilla?: string }>
}) {
  const user = await requireRole(ADMIN_ROLES)
  // Empresa activa del selector (respeta la selección del superadmin), para que
  // el selector de campañas se llene con las campañas de esa empresa.
  const companyId = await resolveCompanyId(user)
  const { plantilla } = await searchParams

  // Fase E3: al llegar desde la galería, se copia la configuración de la
  // plantilla como valores iniciales. El recurso creado es independiente.
  const prefill = plantilla ? promocionPrefill(plantilla) : null

  const campanas = companyId
    ? await conEmpresa(companyId,
      (tx) => tx.campana.findMany({
          where: { companyId, activo: true },
          select: { id: true, nombre: true },
          orderBy: { createdAt: 'desc' },
        })
    )
    : []

  const opciones = companyId ? await opcionesDeAudiencia(companyId) : null

  return (
    <div className="space-y-6">
      <PageHeader
        className="mb-0 sm:mb-0"
        back={
          <Link href="/admin/promociones" className="text-muted-foreground hover:text-foreground">
            ‹ Promociones
          </Link>
        }
        title="Nueva promoción"
        description="Al publicarla avisamos a quienes puedan verla."
      />

      {prefill && (
        <div className="flex max-w-2xl items-start gap-3 rounded-xl border border-info/30 bg-info-soft p-4 text-sm">
          <LayoutTemplate className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
          <div>
            <p className="font-medium text-info">
              Basada en la plantilla &laquo;{prefill.plantillaNombre}&raquo;
            </p>
            <p className="text-info">
              Es una copia tuya: puedes editar todos los campos antes de publicar.
              La plantilla original no se modifica.{' '}
              <Link href="/admin/promociones/plantillas" className="underline">
                Elegir otra plantilla
              </Link>
            </p>
          </div>
        </div>
      )}

      <PromocionForm campanas={campanas} prefill={prefill ?? undefined} companyId={companyId} opcionesAudiencia={opciones} />
    </div>
  )
}

