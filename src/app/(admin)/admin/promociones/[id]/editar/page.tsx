import Link from 'next/link'
import { notFound } from 'next/navigation'
import { conEmpresa } from '@/lib/tenant'
import { requireCompanyContext } from '@/lib/auth/company-context'
import { ADMIN_ROLES } from '@/types'
import { requireRole } from '@/lib/auth/guards'
import { rutaPublicaPromo } from '@/modules/promociones/slug'
import { PromocionForm } from '@/components/admin/PromocionForm'
import { audienciaDePromocion, opcionesDeAudiencia } from '@/modules/admin/audienciaPromocion'
import { PageHeader } from '@/components/ui/page-header'
import { SharePreviewCard } from '@/components/share/SharePreviewCard'

export default async function EditarPromocionPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const user = await requireRole(ADMIN_ROLES)
  const { id } = await params

  // Con el contexto del administrador: además de preparar RLS, impide abrir la
  // promoción de otra empresa acertando el identificador.
  const companyId = await requireCompanyContext(user)
  const promo = await conEmpresa(companyId,
    (tx) => tx.promocion.findUnique({ where: { id } })
  )
  if (!promo) notFound()
  if (companyId && promo.companyId !== companyId) notFound()

  // Textos de compartición guardados (para la vista previa de abajo).
  const shareRaw = (promo.shareConfig ?? {}) as { ogTitulo?: unknown; ogDescripcion?: unknown }
  const share = {
    ogTitulo: typeof shareRaw.ogTitulo === 'string' ? shareRaw.ogTitulo : '',
    ogDescripcion: typeof shareRaw.ogDescripcion === 'string' ? shareRaw.ogDescripcion : '',
  }

  const campanas = await conEmpresa(promo.companyId, (tx) =>
    tx.campana.findMany({
      where: { companyId: promo.companyId, activo: true },
      select: { id: true, nombre: true },
      orderBy: { createdAt: 'desc' },
    })
  )
  if (
    user.metadata.role !== 'SUPERADMIN' &&
    promo.companyId !== user.metadata.companyId
  ) {
    notFound()
  }

  const [opciones, audiencia] = await Promise.all([opcionesDeAudiencia(promo.companyId), audienciaDePromocion(promo.companyId, promo.id)])

  return (
    <div className="space-y-6">
      <PageHeader
        className="mb-0 sm:mb-0"
        back={
          <Link href="/admin/promociones" className="text-muted-foreground hover:text-foreground">
            ‹ Promociones
          </Link>
        }
        title="Editar promoción"
      />
      <PromocionForm
        existing={{ ...promo, precio: promo.precio != null ? Number(promo.precio) : null }}
        campanas={campanas}
        opcionesAudiencia={opciones}
        audienciaGuardada={audiencia}
        // La empresa de la PROMOCIÓN, no la de la sesión: el ámbito de la
        // página ya viene garantizado por `requireCompanyContext`, y aquí hace
        // falta un id real para construir la ruta de la imagen.
        companyId={promo.companyId}
      />

      {/* Share Engine: cómo se verá el enlace al compartirlo (tarjeta REAL). */}
      <section className="rounded-2xl border border-border/70 bg-card p-4">
        <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-muted-foreground">
          Vista previa al compartir
        </h2>
        <SharePreviewCard
          imageSrc={`${rutaPublicaPromo(promo)}/tarjeta`}
          titulo={share.ogTitulo || promo.titulo}
          descripcion={share.ogDescripcion || promo.descripcion || ''}
          urlMostrada={`membego.com${rutaPublicaPromo(promo)}`}
        />
      </section>
    </div>
  )
}

