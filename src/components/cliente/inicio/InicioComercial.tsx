import Link from 'next/link'
import { Store } from 'lucide-react'
import { Fragment, type ReactNode } from 'react'
import type { TipoBloque } from '@/modules/home/esquema'
import type { InicioVista } from '@/modules/home/vista'
import { tarjetasCortas } from '@/modules/home/tarjetas-cortas'
import type { OfertaPublica } from '@/modules/deals/publico-nucleo'
import { VibeComercio } from './VibeComercio'
import { VibeCategorias } from './VibeCategorias'
import { VibeHero } from './VibeHero'
import { VibeRelacionado } from './VibeRelacionado'
import { VibeRelampago } from './VibeRelampago'
import { VibePromocionesNovedades } from './VibePromocionesNovedades'
import { VibeEmpresasScroll } from './VibeEmpresasScroll'

function assertNever(value: never): never {
  throw new TypeError(`Bloque de inicio no soportado: ${String(value)}`)
}

/**
 * Qué pinta cada bloque de los que la empresa compone:
 *
 * - HERO → banners grandes.
 * - CATEGORIAS → tarjetas pequeñas (tu negocio, la mejor oferta y categorías).
 * - DESTACADAS → negocios en círculos.
 * - MEMBRESIAS → planes en lista.
 * - EXPERIENCIAS → excursiones y relámpago.
 *
 * «Ofertas para ti» y «Con descuento hoy» no son bloques: van detrás de la
 * cabecera de banners y tarjetas.
 */
function renderBlock(tipo: TipoBloque, data: InicioVista, ofertas: readonly OfertaPublica[]): ReactNode {
  switch (tipo) {
    case 'CABECERA':
      return null
    case 'HERO':
      return <VibeHero heroes={data.heroes} categoriaActiva={data.categoriaActiva} />
    case 'CATEGORIAS':
      return (
        <VibeCategorias
          categorias={data.categorias}
          categoriaActiva={data.categoriaActiva}
          atajos={data.categoriaActiva ? [] : tarjetasCortas(data.empresasScroll, ofertas)}
        />
      )
    case 'DESTACADAS':
      return <VibeEmpresasScroll empresas={data.empresasScroll} categoriaActiva={data.categoriaActiva} />
    case 'MEMBRESIAS':
      return (
        <VibeRelacionado
          planes={data.planes}
          total={data.planesTotal}
          categoriaActiva={data.categoriaActiva}
        />
      )
    case 'BANNER_QR':
      return null
    case 'EXPERIENCIAS':
      return <VibeRelampago relampago={data.relampago} />
    default:
      return assertNever(tipo)
  }
}

/** Los banners abren la pantalla y las tarjetas pequeñas van justo debajo. */
const CABEZA: readonly TipoBloque[] = ['HERO', 'CATEGORIAS']

/**
 * La mitad COMERCIAL del Inicio: los bloques que la empresa compone y
 * publica, en el orden del diseño aprobado (2026-12-24).
 */
export function InicioComercial({ data, ofertas = [] }: { data: InicioVista; ofertas?: readonly OfertaPublica[] }) {
  const sinContenidoEnCategoria =
    Boolean(data.categoriaActiva) &&
    data.empresasScroll.length === 0 &&
    data.planes.length === 0 &&
    data.heroes.length === 0 &&
    data.promocionesNovedades.total === 0

  const categoriaNombre =
    data.categorias.find((c) => c.slug === data.categoriaActiva)?.name ?? data.categoriaActiva

  const pintar = (tipo: TipoBloque) => <Fragment key={tipo}>{renderBlock(tipo, data, ofertas)}</Fragment>

  return (
    <>
      {CABEZA.filter((t) => data.bloques.includes(t)).map(pintar)}

      {data.bloques.includes('HERO') ? (
        <VibePromocionesNovedades promociones={data.promocionesNovedades} categoriaActiva={data.categoriaActiva} />
      ) : null}
      <VibeComercio ofertas={ofertas} />

      {data.bloques.filter((t) => !CABEZA.includes(t)).map(pintar)}

      {sinContenidoEnCategoria && (
        <div className="mx-4 my-8 rounded-2xl border border-dashed border-vibe-borde bg-card/60 p-8 text-center">
          <Store className="mx-auto size-10 text-muted-foreground/60" aria-hidden />
          <h3 className="mt-3 text-h3 text-foreground">
            No hay negocios en «{categoriaNombre}» todavía
          </h3>
          <p className="mt-1 text-small text-muted-foreground">
            Pronto se sumarán más opciones y membresías en esta categoría. Mientras tanto, puedes explorar todo el catálogo.
          </p>
          <Link
            href="/cliente/inicio"
            scroll={false}
            className="mt-4 inline-flex items-center gap-2 rounded-full bg-vibe-violet px-4 py-2 text-label-sm font-bold text-white shadow-sm hover:bg-vibe-deep"
          >
            Ver todas las categorías
          </Link>
        </div>
      )}
    </>
  )
}
