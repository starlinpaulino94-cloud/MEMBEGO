import { notFound } from 'next/navigation'
import { conEmpresa } from '@/lib/tenant'
import { requireCompanyContext } from '@/lib/auth/company-context'
import { requireRole } from '@/lib/auth/guards'
import { ADMIN_ROLES } from '@/types'
import { PageHeader } from '@/components/ui/page-header'
import { CampanaInvitacionForm } from '@/components/invitaciones/CampanaInvitacionForm'
import type { InvitaContenido } from '@/lib/invitaContenido'
import Link from 'next/link'
import { FormularioDeInvitacion } from '@/components/admin/marketing/FormularioDeInvitacion'
import { getPromocionesParaPremio, type PremioDeInvitacion } from '@/modules/admin/marketing/invitaciones'
import { redisenoEncendido } from '@/modules/rediseno/interruptor'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Editar campaña de invitación' }

export default async function EditarCampanaPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const user = await requireRole(ADMIN_ROLES)
  const { id } = await params
  const companyId = await requireCompanyContext(user)

  // Se lee CON el contexto del administrador, no a pelo por id. Además de
  // preparar RLS, cierra un hueco: hasta ahora esta pantalla abría la campaña
  // de cualquier empresa a quien acertara el identificador.
  const campana = await conEmpresa(companyId,
    (tx) => tx.campanaInvitacion.findUnique({ where: { id } })
  )
  if (!campana) notFound()
  if (companyId && campana.companyId !== companyId) notFound()
  if (await redisenoEncendido(user.email)) {
    const puestas = [campana.beneficioInvitante, campana.beneficioInvitado].map((b) => (b as PremioDeInvitacion | null)?.promocionId)
    return <FormularioDeInvitacion c={campana} companyId={companyId} promociones={await getPromocionesParaPremio(companyId, puestas)} />
  }

  // Promociones vigentes de la empresa: candidatas a beneficio digital (E8).
  const promociones = await conEmpresa(campana.companyId, (tx) =>
    tx.promocion.findMany({
      where: { companyId: campana.companyId, activo: true, archivada: false },
      select: { id: true, titulo: true },
      orderBy: { titulo: 'asc' },
    })
  )

  const existing = {
    id: campana.id,
    nombre: campana.nombre,
    titulo: campana.titulo,
    descripcion: campana.descripcion,
    textoLanding: campana.textoLanding,
    imagenUrl: campana.imagenUrl,
    bannerUrl: campana.bannerUrl,
    metaRegistros: campana.metaRegistros,
    beneficioInvitante: campana.beneficioInvitante as {
      tipo: string
      valor: string
      descripcion: string
      vigenciaDias: number
      promocionId?: string
    },
    beneficioInvitado: campana.beneficioInvitado as {
      tipo: string
      valor: string
      descripcion: string
      vigenciaDias: number
      promocionId?: string
    },
    fechaInicio: campana.fechaInicio.toISOString(),
    fechaFin: campana.fechaFin.toISOString(),
    maxPremios: campana.maxPremios,
    colorPrimario: campana.colorPrimario,
    colorSecundario: campana.colorSecundario,
    usarBanner: campana.usarBanner,
    contenido: (campana.contenido as Partial<InvitaContenido> | null) ?? null,
  }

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
        title="Editar campaña"
        description={`Editando: ${campana.nombre}`}
      />
      <CampanaInvitacionForm
        existing={existing}
        promociones={promociones}
        companyId={campana.companyId}
      />
    </div>
  )
}

