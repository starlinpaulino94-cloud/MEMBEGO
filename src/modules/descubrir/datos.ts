/**
 * LO QUE EL BUSCADOR NUEVO NECESITA PARA SUGERIR: nombres de productos, negocios y categorías que hoy son públicos.
 * Se guarda en caché para todos, así que aquí no entra nada que dependa de quién mira ni de a quién va dirigido.
 */
import { cacheProtegida } from '@/lib/cache-revalidacion'
import { sinEmpresa } from '@/lib/tenant'
import { itemsDelInicio, nombresPublicados } from '@/modules/catalog/publico'
import { preciosDeTarjetasParaMi } from '@/modules/checkout/publico'
import type { OfertaPublica } from '@/modules/deals/publico-nucleo'
import { rutaDeItem } from '@/modules/comercio/rutas'
import { opcionesDePedidoPublico } from '@/modules/orders/publico'
import { MARKETPLACE_TAG } from '@/modules/marketplace/cached'
import { getCategoriesPublic, getCompaniesPublic } from '@/modules/marketplace/queries'
import { aTarjetaDeDescuento, type NombreConFoto, type TarjetaDeDescuento } from './reglas'

export interface NegocioSugerido {
  readonly nombre: string
  readonly href: string
  readonly logo: string | null
  readonly ciudad: string | null
}

export interface Vocabulario {
  readonly productos: readonly NombreConFoto[]
  readonly negocios: readonly NegocioSugerido[]
  readonly categorias: readonly string[]
}

async function leerVocabulario(): Promise<Vocabulario> {
  const [productos, negocios, categorias] = await Promise.all([
    nombresPublicados(),
    getCompaniesPublic({ limit: 100 }),
    getCategoriesPublic(),
  ])
  return {
    productos,
    negocios: negocios.map((n) => ({ nombre: n.name, href: `/cliente/empresas/${n.slug}`, logo: n.logoUrl, ciudad: n.ciudad })),
    categorias: categorias.map((c) => c.name),
  }
}

export function vocabularioDelBuscador(): Promise<Vocabulario> {
  return cacheProtegida(leerVocabulario, ['buscador-vocabulario'], {
    revalidate: 300,
    tags: [MARKETPLACE_TAG],
    siFalla: () => ({ productos: [], negocios: [], categorias: [] }),
  })()
}

/** Cada oferta que la persona puede ver, con SU precio (el mismo del carrito). Las que ya no le rebajan van al final. */
export async function tarjetasDeDescuento(ofertas: readonly OfertaPublica[]): Promise<TarjetaDeDescuento[]> {
  if (ofertas.length === 0) return []
  const porEmpresa = new Map<string, string[]>()
  for (const o of ofertas) porEmpresa.set(o.empresa.slug, [...(porEmpresa.get(o.empresa.slug) ?? []), o.varianteId])
  const [items, empresas] = await Promise.all([
    itemsDelInicio().catch(() => []),
    Promise.all(
      [...porEmpresa].map(async ([slug, ids]) => {
        const [precios, pedido] = await Promise.all([preciosDeTarjetasParaMi(slug, ids), opcionesDePedidoPublico(slug)])
        return [slug, { precios, pedido: pedido.habilitado }] as const
      })
    ),
  ])
  const porRuta = new Map(items.map((i) => [rutaDeItem('app', i.company.slug, i.slug), i]))
  const porSlug = new Map(empresas)
  const tarjetas = ofertas.map((o) => {
    const empresa = porSlug.get(o.empresa.slug)
    const item = porRuta.get(rutaDeItem('app', o.empresa.slug, o.itemSlug))
    return aTarjetaDeDescuento(o, { mio: empresa?.precios[o.varianteId], item, recibePedidos: empresa?.pedido ?? false })
  })
  return [...tarjetas.filter((t) => !t.nota), ...tarjetas.filter((t) => t.nota)]
}

export interface NegocioDeFicha {
  readonly nombre: string
  readonly slug: string
  readonly logo: string | null
  readonly color: string | null
  readonly ciudad: string | null
  readonly nota: number | null
  readonly categorias: readonly string[]
}

/** La fila del negocio en una ficha: nombre, calificación y ciudad. Solo si está en vitrina. */
export async function negocioDeFicha(slug: string): Promise<NegocioDeFicha | null> {
  const c = await sinEmpresa('ficha: el negocio que la publica (por slug)', (tx) =>
    tx.company.findFirst({
      where: { slug, isPublished: true, isActive: true },
      select: {
        name: true, slug: true, logoUrl: true, colorPrimario: true, ciudad: true, averageRating: true,
        categories: { select: { category: { select: { slug: true, active: true } } } },
      },
    })
  ).catch(() => null)
  if (!c) return null
  return {
    nombre: c.name,
    slug: c.slug,
    logo: c.logoUrl,
    color: c.colorPrimario,
    ciudad: c.ciudad,
    nota: c.averageRating != null && Number(c.averageRating) > 0 ? Number(c.averageRating) : null,
    categorias: c.categories.filter((x) => x.category.active).map((x) => x.category.slug),
  }
}

export const MAX_PARECIDOS = 7

/** «También te puede gustar»: lo del mismo negocio primero y, después, lo de su categoría. Devuelve ids de productos. */
export async function parecidosA(itemId: string, negocio: Pick<NegocioDeFicha, 'slug' | 'categorias'>): Promise<string[]> {
  const categoria = negocio.categorias[0]
  if (!categoria) return []
  const items = await itemsDelInicio(undefined, { categoriaNegocio: categoria }).catch(() => [])
  return items
    .filter((i) => i.id !== itemId)
    .sort((a, b) => Number(b.company.slug === negocio.slug) - Number(a.company.slug === negocio.slug))
    .slice(0, MAX_PARECIDOS)
    .map((i) => i.id)
}
