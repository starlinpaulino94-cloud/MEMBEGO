import { notFound, redirect } from 'next/navigation'
import { conEmpresa } from '@/lib/tenant'
import { requireRole } from '@/lib/auth/guards'
import { ADMIN_ROLES } from '@/types'
import { requireCompanyContext } from '@/lib/auth/company-context'
import { PostForm } from '@/components/admin/PostForm'
import Link from 'next/link'
import { PageHeader } from '@/components/ui/page-header'
import { FormularioDePublicacion } from '@/components/admin/marketing/FormularioDePublicacion'
import { CambiarPublicacion, EliminarPublicacion, FichaDePublicacion } from '@/components/admin/marketing/Publicaciones'
import { puedeFuncion } from '@/lib/auth/guards'
import { landingUrlFor } from '@/lib/site'
import { zonaSegura } from '@/lib/zona-horaria'
import { getCampanasParaElegir, getPublicacion } from '@/modules/admin/marketing/publicaciones'
import { hmEnTz, ymdEnTz } from '@/modules/citas/disponibilidad'
import { getRegionalPrefs } from '@/modules/empresas/regional'
import { redisenoEncendido } from '@/modules/rediseno/interruptor'

export const dynamic = 'force-dynamic'

export default async function EditarPublicacionPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<Record<string, string | undefined>>
}) {
  const user = await requireRole(ADMIN_ROLES)
  const companyId = await requireCompanyContext(user)
  const { id } = await params
  if (await redisenoEncendido(user.email)) return <DisenoNuevo companyId={companyId} id={id} ver={(await searchParams).ver} />

  const post = await conEmpresa(companyId,
    (tx) => tx.companyPost.findUnique({ where: { id } })
  )
  if (!post) notFound()

  const campanas = await conEmpresa(companyId,
    (tx) => tx.campana.findMany({
      where: { companyId: post.companyId, activo: true },
      select: { id: true, nombre: true },
      orderBy: { createdAt: 'desc' },
    })
  )
  // Aislamiento: solo la empresa dueña (o superadmin) puede editar.
  if (companyId && post.companyId !== companyId) notFound()

  return (
    <div className="mx-auto w-full max-w-[720px] space-y-6">
      <PageHeader
        variant="formulario"
        className="mb-0 sm:mb-0"
        back={
          <Link href="/admin/publicaciones" className="text-muted-foreground hover:text-foreground">
            ‹ Publicaciones
          </Link>
        }
        title="Editar publicación"
        description={post.titulo}
      />
      <PostForm
        campanas={campanas}
        existing={{
          id: post.id,
          tipo: post.tipo,
          titulo: post.titulo,
          contenido: post.contenido,
          imagenUrl: post.imagenUrl,
          fechaEvento: post.fechaEvento,
          lugar: post.lugar,
          campanaId: post.campanaId,
          activo: post.activo,
        }}
      />
    </div>
  )
}


async function DisenoNuevo({ companyId, id, ver }: { companyId: string; id: string; ver?: string }) {
  const [p, prefs, editar, eliminar] = await Promise.all([getPublicacion(companyId, id), getRegionalPrefs(companyId), puedeFuncion('publicaciones', 'editar'), puedeFuncion('publicaciones', 'eliminar')])
  // Se acaba de eliminar desde aquí: a la lista, no a «no encontramos esta página».
  if (!p && ver === 'eliminar') redirect('/admin/publicaciones')
  if (!p) notFound()
  const zona = zonaSegura(prefs?.zonaHoraria)
  if (ver === 'eliminar' && eliminar) return <EliminarPublicacion id={p.id} titulo={p.titulo} />
  if ((ver === 'ocultar' || ver === 'publicar') && editar) return <CambiarPublicacion p={p} />
  if (ver === 'editar' && editar) {
    return <FormularioDePublicacion p={p} fecha={p.fechaEvento ? { dia: ymdEnTz(p.fechaEvento, zona), hora: hmEnTz(p.fechaEvento, zona) } : undefined} companyId={companyId} campanas={await getCampanasParaElegir(companyId, p.campanaId)} />
  }
  return <FichaDePublicacion p={p} url={landingUrlFor('')} puede={{ editar, eliminar }} cuando={(d) => d.toLocaleString('es-DO', { dateStyle: 'medium', timeStyle: 'short', timeZone: zona })} />
}
