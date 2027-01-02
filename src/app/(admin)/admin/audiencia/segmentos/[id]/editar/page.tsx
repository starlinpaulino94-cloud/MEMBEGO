import { notFound, redirect } from 'next/navigation'
import { ADMIN_ROLES } from '@/types'
import { requireRole } from '@/lib/auth/guards'
import { SegmentoServicio } from '@/modules/geo/segmentacion/segmentos'
import { opcionesConstructor } from '@/modules/geo/segmentacion/catalogos'
import SegmentoBuilder from '@/components/audiencia/SegmentoBuilder'
import { PageHeader } from '@/components/ui/page-header'
import { SinEmpresaActiva } from '@/components/admin/SinEmpresaActiva'
import Link from 'next/link'
import { FichaDeSegmento } from '@/components/admin/clientela/FichaDeSegmento'
import { CambiarSegmento, esPasoDelSegmento } from '@/components/admin/clientela/Segmentos'
import { cuandoCorto } from '@/modules/orders/formato'
import { redisenoEncendido } from '@/modules/rediseno/interruptor'

export const dynamic = 'force-dynamic'

interface Props {
  params: Promise<{ id: string }>
  searchParams: Promise<Record<string, string | undefined>>
}

export default async function EditarSegmentoPage({ params, searchParams }: Props) {
  const { id } = await params
  const user = await requireRole(ADMIN_ROLES)
  const companyId = user.metadata.companyId
  if (!companyId) return <SinEmpresaActiva seccion="el constructor de segmentos" />

  const [segmento, opciones] = await Promise.all([
    SegmentoServicio.obtener(companyId, id),
    opcionesConstructor(companyId),
  ])
  const nuevo = await redisenoEncendido(user.email)
  const { ver } = await searchParams
  // Se acaba de eliminar desde aquí: a la lista, no a «no encontramos esta página».
  if (!segmento && nuevo && ver === 'eliminar') redirect('/admin/audiencia/segmentos')
  if (!segmento) notFound()
  if (nuevo) {
    if (esPasoDelSegmento(ver)) return <CambiarSegmento s={segmento} paso={ver} />
    const ahora = new Date()
    return <FichaDeSegmento s={segmento} opciones={opciones} cuando={(d) => cuandoCorto(d, ahora)} />
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <PageHeader
        className="mb-0 sm:mb-0"
        back={
          <Link href="/admin/audiencia/segmentos" className="text-muted-foreground hover:text-foreground">
            ‹ Segmentos
          </Link>
        }
        title={`Editar · ${segmento.nombre}`}
        description="Cambia las condiciones y vuelve a estimar la audiencia."
      />
      <SegmentoBuilder
        segmentoId={segmento.id}
        initial={segmento.raiz}
        initialNombre={segmento.nombre}
        initialDescripcion={segmento.descripcion ?? ''}
        opciones={opciones}
      />
    </div>
  )
}
