import Link from 'next/link'
import type { ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { Avatar } from '@/components/cliente/inicio-nuevo/TarjetaPortada'
import { TarjetaProducto } from '@/components/cliente/inicio-nuevo/Tarjeta'
import { SavePromoButton } from '@/components/cliente/SavePromoButton'
import { AccionObtenerOferta } from '@/components/deals/AccionObtenerOferta'
import { TarjetaOferta } from '@/components/deals/TarjetaOferta'
import type { BusinessCardData } from '@/components/marketplace/BusinessCard'
import { ExcursionCard } from '@/components/public/ExcursionCard'
import { PromotionCard } from '@/components/public/PromotionCard'
import type { BuscadorUnificadoResult } from '@/modules/cliente/actions'
import { lineaDeNegocio } from '@/modules/descubrir/reglas'
import type { ProductoDelInicio } from '@/modules/home/inicio-nuevo'
import type { PromotionPublic } from '@/modules/marketplace/types'

/** Un apartado con su «Ver todas», que lleva a la lista completa con la búsqueda puesta. */
function Apartado({ id, titulo, href, children }: { id: string; titulo: string; href: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id}>
      <div className="des-bs-cabeza">
        <h2 id={id}>{titulo}</h2>
        <Link href={href} className="ini-lnk">
          Ver todas
        </Link>
      </div>
      {children}
    </section>
  )
}

/**
 * LOS RESULTADOS, en el orden de la demo: los negocios arriba y luego los productos. La demo no dibuja ofertas, promociones,
 * excursiones ni filtros en la búsqueda; la app los tiene y se conservan debajo y al lado.
 */
export function ResultadosNuevos({
  q,
  params,
  chips,
  filtros,
  empresas,
  productos,
  ofertas,
  promociones,
  excursiones,
  guardadasIds,
}: {
  q: string
  params: Record<string, string | undefined>
  chips: ReactNode
  filtros: ReactNode
  empresas: (BusinessCardData & { colorPrimario?: string | null })[]
  productos: ProductoDelInicio[]
  ofertas: NonNullable<BuscadorUnificadoResult['ofertas']>
  promociones: BuscadorUnificadoResult['promociones']
  excursiones: BuscadorUnificadoResult['excursiones']
  guardadasIds: ReadonlySet<string>
}) {
  const conContexto = (ruta: string) => `${ruta}?${new URLSearchParams({ q, cat: params.cat ?? '', emp: params.emp ?? '' })}`
  const nada = !empresas.length && !productos.length && !ofertas.length && !promociones.length && !excursiones.length
  // La demo empieza por los resultados. Los filtros van al final y suben arriba cuando hay uno puesto, para verlo y quitarlo.
  const filtrando = ['cat', 'emp', 'fd', 'fh', 'stock'].some((k) => !!params[k])
  const controles =
    chips || filtros ? (
      <div className="des-controles">
        {chips}
        {filtros}
      </div>
    ) : null

  return (
    <div className="des-pad">
      {filtrando ? controles : null}

      {empresas.length > 0 ? (
        <Apartado id="des-negocios" titulo="Negocios" href={`/cliente/explorar?q=${encodeURIComponent(q)}`}>
          <ul className="des-negocios">
            {empresas.map((e) => (
              <li key={e.id}>
                <Link href={`/cliente/empresas/${e.slug}`} className="des-negocio">
                  <Avatar nombre={e.name} logo={e.logoUrl} color={e.colorPrimario} />
                  <span className="min-w-0 flex-1">
                    <b>{e.name}</b>
                    <span className="ini-mut">{lineaDeNegocio(e.averageRating, e.ciudad) || 'Ver la tienda'}</span>
                  </span>
                  <ChevronRight className="size-4 shrink-0" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </Apartado>
      ) : null}

      {productos.length > 0 ? (
        <section aria-labelledby="des-productos">
          <h2 id="des-productos" className="des-sec">
            {productos.length} {productos.length === 1 ? 'producto' : 'productos'}
          </h2>
          <div className="ini-mas des-sin-borde">
            {productos.map((p) => (
              <TarjetaProducto key={p.id} p={p} />
            ))}
          </div>
        </section>
      ) : null}

      {ofertas.length > 0 ? (
        <Apartado id="des-ofertas" titulo="Ofertas" href={`/cliente/explorar?ver=ofertas&q=${encodeURIComponent(q)}`}>
          <ul className="des-rejilla">
            {ofertas.map((o) => (
              <li key={o.id} className="flex">
                <TarjetaOferta oferta={o} espacio="app" accion={<AccionObtenerOferta oferta={o} retorno={`/cliente/buscar?q=${encodeURIComponent(q)}`} />} />
              </li>
            ))}
          </ul>
        </Apartado>
      ) : null}

      {promociones.length > 0 ? (
        <Apartado id="des-promociones" titulo="Promociones" href={conContexto('/cliente/promociones')}>
          <ul className="des-rejilla">
            {promociones.map((p) => (
              <li key={p.id} className="relative">
                <PromotionCard promotion={comoPublica(p)} hrefBase="/cliente/promociones" esquinaLibre />
                <SavePromoButton promocionId={p.id} guardada={guardadasIds.has(p.id)} />
              </li>
            ))}
          </ul>
        </Apartado>
      ) : null}

      {excursiones.length > 0 ? (
        <Apartado id="des-excursiones" titulo="Experiencias y excursiones" href={conContexto('/cliente/excursiones')}>
          <ul className="des-rejilla des-ancha">
            {excursiones.map((e) => (
              <li key={e.id} className="flex">
                <ExcursionCard excursion={e} espacio="app" />
              </li>
            ))}
          </ul>
        </Apartado>
      ) : null}

      {filtrando ? null : controles}

      {nada ? (
        <div className="ini-vacio">
          <h2 className="des-sec">No encontramos nada con ese nombre</h2>
          <Link href="/cliente/explorar" className="ini-pill">
            Ver categorías
          </Link>
          <Link href="/cliente/promociones" className="ini-lnk">
            Ver ofertas
          </Link>
        </div>
      ) : null}
    </div>
  )
}

function comoPublica(p: BuscadorUnificadoResult['promociones'][number]): PromotionPublic {
  return {
    id: p.id,
    titulo: p.titulo,
    slug: p.slug,
    descripcion: p.descripcion || '',
    imagenUrl: p.imagenUrl,
    tipo: p.tipo,
    descuento: p.descuento,
    codigo: p.codigo,
    vigenciaDesde: p.vigenciaDesde ? new Date(p.vigenciaDesde) : new Date(),
    vigenciaHasta: p.vigenciaHasta ? new Date(p.vigenciaHasta) : null,
    viewCount: p.viewCount || 0,
    shareCount: p.shareCount || 0,
    tags: p.tags || [],
    isFeatured: p.isFeatured || false,
    createdAt: p.createdAt ? new Date(p.createdAt) : new Date(),
    company: p.company,
  }
}
