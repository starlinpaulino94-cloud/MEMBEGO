import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ImageOff } from 'lucide-react'
import { SinEmpresaActiva } from '@/components/admin/SinEmpresaActiva'
import { ListaTarjetas } from '@/components/admin/portada/ListaTarjetas'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/ui/page-header'
import { resolveCompanyId } from '@/lib/auth/company-context'
import { requireRole } from '@/lib/auth/guards'
import { conEmpresa } from '@/lib/tenant'
import { tieneCapacidad } from '@/modules/capacidades/resolver'
import { bannersAMedida } from '@/modules/home/banners-medida'
import { MAX_TARJETAS_POR_EMPRESA, tarjetaVigente } from '@/modules/home/tarjetas-portada'
import { destinosDeEmpresa, empresaDePortada } from '@/modules/home/tarjetas-portada-datos'
import { ADMIN_ROLES } from '@/types'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Tarjetas de portada' }

export default async function PortadaPage() {
  const user = await requireRole(ADMIN_ROLES)
  const companyId = await resolveCompanyId(user)
  if (!companyId) return <SinEmpresaActiva seccion="la portada de tus clientes" />
  if (!(await tieneCapacidad(companyId, 'HOME_BUILDER'))) notFound()

  const [empresa, tarjetas, banners] = await Promise.all([
    empresaDePortada(companyId),
    conEmpresa(companyId, (tx) => tx.tarjetaPortada.findMany({ where: { companyId }, orderBy: [{ orden: 'asc' }, { createdAt: 'desc' }, { id: 'asc' }] })),
    bannersAMedida(companyId),
  ])
  if (!empresa) {
    return <p className="text-small">Publica tu negocio en el marketplace para armar su portada.</p>
  }
  const destinos = await destinosDeEmpresa(empresa, 'app')
  const ahora = new Date()
  const filas = tarjetas.map((t) => ({
    id: t.id,
    titulo: t.titulo,
    linea: t.linea,
    foto: t.foto,
    activa: t.activa,
    aviso: !destinos.some((d) => d.tipo === t.destinoTipo && d.id === t.destinoId)
      ? 'No sale: a donde lleva ya no está publicado'
      : t.activa && !tarjetaVigente(t, ahora)
        ? 'No sale: está fuera de sus fechas'
        : null,
  }))

  // Lo que hoy tiene letras en la imagen no va a la portada nueva hasta que tenga una foto sin ellas.
  const conTarjeta = new Set(tarjetas.map((t) => `${t.destinoTipo}:${t.destinoId}`))
  const sinFoto = [
    ...destinos
      .filter((d) => d.tipo === 'PROMOCION' && !conTarjeta.has(`PROMOCION:${d.id}`))
      .map((d) => ({ clave: `PROMOCION:${d.id}`, titulo: d.nombre, imagen: d.imagen, href: `/admin/personalizacion/portada/nueva?destino=PROMOCION:${d.id}` })),
    ...banners.publicados
      .filter((b) => b.hero && !b.hero.portada?.foto)
      .map((b) => ({ clave: `banner-${b.indice}`, titulo: b.titulo || 'Banner del inicio', imagen: b.imagen, href: '/admin/personalizacion/portada/nueva' })),
  ]

  return (
    <div className="max-w-2xl space-y-6">
      <PageHeader
        title="Tarjetas de portada"
        description="Son las fotos grandes con las que abre el Inicio del cliente."
        action={
          filas.length < MAX_TARJETAS_POR_EMPRESA ? (
            <Button asChild>
              <Link href="/admin/personalizacion/portada/nueva">Agregar tarjeta</Link>
            </Button>
          ) : null
        }
      />
      <section className="rounded-2xl border border-border bg-card px-4 py-2">
        <ListaTarjetas filas={filas} />
      </section>

      {sinFoto.length > 0 ? (
        <section className="space-y-2 rounded-2xl border border-border bg-card p-4">
          <h2 className="flex items-center gap-2 text-h3">
            <ImageOff className="size-4" aria-hidden />
            Necesitan una foto sin letras
          </h2>
          <p className="text-small text-muted-foreground">Su imagen ya trae texto, así que no salen en la portada nueva. Sube una foto sin letras para cada una.</p>
          <ul className="divide-y divide-border">
            {sinFoto.map((s) => (
              <li key={s.clave} className="flex items-center gap-3 py-2.5">
                <span className="relative block size-12 shrink-0 overflow-hidden rounded-xl bg-muted">
                  {s.imagen ? <Image src={s.imagen} alt="" fill sizes="48px" className="object-cover" /> : null}
                </span>
                <span className="line-clamp-2 min-w-0 flex-1 text-sm font-semibold">{s.titulo}</span>
                <Button asChild size="sm" variant="secondary">
                  <Link href={s.href}>Poner foto</Link>
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  )
}
