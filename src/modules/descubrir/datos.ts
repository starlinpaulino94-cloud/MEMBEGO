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
import { buscarExcursionesCliente } from '@/modules/excursiones/catalogo/cliente-queries'
import type { ProductoDelInicio } from '@/modules/home/inicio-nuevo'
import { cargarProductos } from '@/modules/home/inicio-nuevo-datos'
import { aTarjetaDeDescuento, excursionComoProducto, hayMasPedidos, type NombreConFoto, type TarjetaDeDescuento } from './reglas'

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
  /** «Popular ahora»: lo que más se ha pedido. Vacío cuando no hay pedidos suficientes. */
  readonly populares: readonly NombreConFoto[]
}

const MAX_POPULARES = 10

async function leerVocabulario(): Promise<Vocabulario> {
  // Sin este conteo el buscador sigue sugiriendo productos y negocios: solo falta «Popular ahora».
  const pedidos: Record<string, number> = await leerPedidosPorProducto().catch(() => ({}))
  const populares = hayMasPedidos(pedidos) ? Object.keys(pedidos).slice(0, MAX_POPULARES * 2) : []
  const porId = new Map((populares.length > 0 ? await itemsDelInicio(undefined, { ids: populares }) : []).map((i) => [i.id, i]))
  const [productos, negocios, categorias] = await Promise.all([
    nombresPublicados(),
    getCompaniesPublic({ limit: 100 }),
    getCategoriesPublic(),
  ])
  return {
    productos,
    negocios: negocios.map((n) => ({ nombre: n.name, href: `/cliente/empresas/${n.slug}`, logo: n.logoUrl, ciudad: n.ciudad })),
    categorias: categorias.map((c) => c.name),
    populares: populares.flatMap((id) => porId.get(id) ?? []).slice(0, MAX_POPULARES).map((i) => ({ nombre: i.name.split(',')[0].toLowerCase(), imagen: i.imageUrl })),
  }
}

const DIAS_DE_PEDIDOS = 90

/** Cuántos pedidos distintos lleva cada producto en los últimos 90 días, de más a menos. Los cancelados y devueltos no cuentan. */
export async function leerPedidosPorProducto(): Promise<Record<string, number>> {
  const desde = new Date(Date.now() - DIAS_DE_PEDIDOS * 24 * 3_600_000)
  const filas = await sinEmpresa('explorar: lo más pedido entre todos los negocios (solo conteos)', (tx) =>
    tx.$queryRaw<{ id: string; pedidos: number }[]>`
      SELECT v."catalogItemId" AS id, COUNT(DISTINCT l."orderId")::int AS pedidos
      FROM "membego_order_lines" l
      JOIN "membego_orders" o ON o."id" = l."orderId"
      JOIN "catalog_variants" v ON v."id" = l."catalogVariantId"
      WHERE o."createdAt" >= ${desde} AND o."status" NOT IN ('CANCELLED', 'REFUNDED')
      GROUP BY v."catalogItemId"
      ORDER BY pedidos DESC, v."catalogItemId" ASC
      LIMIT 200`
  )
  return Object.fromEntries(filas.map((f) => [f.id, f.pedidos]))
}

export function pedidosPorProducto(): Promise<Record<string, number>> {
  return cacheProtegida(leerPedidosPorProducto, ['explorar-mas-pedidos'], { revalidate: 900, siFalla: () => ({}) })()
}

/** Las excursiones con salidas por delante, como tarjetas de producto, con las categorías de su negocio. */
async function leerExcursiones(): Promise<ProductoDelInicio[]> {
  const excursiones = await buscarExcursionesCliente({})
  const slugs = [...new Set(excursiones.flatMap((e) => e.empresa?.slug ?? []))]
  if (slugs.length === 0) return []
  const empresas = await sinEmpresa('explorar: categorías de los negocios con excursiones', (tx) =>
    tx.company.findMany({
      where: { slug: { in: slugs }, isPublished: true, isActive: true, esDemo: false },
      select: { slug: true, categories: { select: { category: { select: { slug: true, active: true } } } } },
    })
  )
  const porSlug = new Map(empresas.map((c) => [c.slug, c.categories.filter((x) => x.category.active).map((x) => x.category.slug)]))
  return excursiones.flatMap((e) => {
    const categorias = porSlug.get(e.empresa?.slug ?? '')
    return (categorias && excursionComoProducto(e, categorias)) || []
  })
}

export function excursionesDeExplorar(): Promise<ProductoDelInicio[]> {
  return cacheProtegida(leerExcursiones, ['explorar-excursiones'], { revalidate: 300, tags: [MARKETPLACE_TAG], siFalla: () => [] })()
}

export function vocabularioDelBuscador(): Promise<Vocabulario> {
  return cacheProtegida(leerVocabulario, ['buscador-vocabulario'], {
    revalidate: 300,
    tags: [MARKETPLACE_TAG],
    siFalla: () => ({ productos: [], negocios: [], categorias: [], populares: [] }),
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
  readonly id: string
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
        id: true, name: true, slug: true, logoUrl: true, colorPrimario: true, ciudad: true, averageRating: true,
        categories: { select: { category: { select: { slug: true, active: true } } } },
      },
    })
  ).catch(() => null)
  if (!c) return null
  return {
    id: c.id,
    nombre: c.name,
    slug: c.slug,
    logo: c.logoUrl,
    color: c.colorPrimario,
    ciudad: c.ciudad,
    nota: c.averageRating != null && Number(c.averageRating) > 0 ? Number(c.averageRating) : null,
    categorias: c.categories.filter((x) => x.category.active).map((x) => x.category.slug),
  }
}

export const MAX_MAS_DE = 7
export const MAX_PARECIDOS = 10

export interface Parecidos {
  /** «Más de X»: lo demás que publica ese negocio. */
  readonly delNegocio: readonly ProductoDelInicio[]
  /** «También te puede gustar»: de otros negocios, primero lo de su misma categoría. */
  readonly otros: readonly ProductoDelInicio[]
}

/** Lo que acompaña a una ficha. Lo agotado no se recomienda. */
export async function parecidosA(itemId: string | null, negocio: Pick<NegocioDeFicha, 'slug' | 'categorias'>): Promise<Parecidos> {
  const todos = (await cargarProductos().catch(() => [])).filter((p) => p.id !== itemId && !p.agotado)
  const ajenos = todos.filter((p) => p.empresaSlug !== negocio.slug)
  const suya = (p: ProductoDelInicio) => p.categorias.some((c) => negocio.categorias.includes(c))
  return {
    delNegocio: todos.filter((p) => p.empresaSlug === negocio.slug),
    otros: [...ajenos.filter(suya), ...ajenos.filter((p) => !suya(p))].slice(0, MAX_PARECIDOS),
  }
}

/** «Parecidos a lo que guardaste»: productos de los mismos tipos de negocio que lo guardado, sin repetirlo. */
export async function parecidosALoGuardado(guardados: readonly ProductoDelInicio[]): Promise<ProductoDelInicio[]> {
  if (guardados.length === 0) return []
  const ya = new Set(guardados.map((g) => g.id))
  const [todos, empresas] = await Promise.all([
    cargarProductos().catch(() => []),
    sinEmpresa('guardados: categorías de los negocios de lo guardado', (tx) =>
      tx.company.findMany({
        where: { slug: { in: [...new Set(guardados.map((g) => g.empresaSlug))] } },
        select: { categories: { select: { category: { select: { slug: true, active: true } } } } },
      })
    ).catch(() => []),
  ])
  const candidatos = todos.filter((p) => !p.agotado && !ya.has(p.id))
  const categorias = new Set(empresas.flatMap((e) => e.categories.filter((c) => c.category.active).map((c) => c.category.slug)))
  const suyas = (p: ProductoDelInicio) => p.categorias.some((c) => categorias.has(c))
  return [...candidatos.filter(suyas), ...candidatos.filter((p) => !suyas(p))].slice(0, MAX_PARECIDOS)
}

/** «Pide otra vez»: lo que ya compró (y sigue a la venta) delante, y después lo más nuevo. */
export async function pideOtraVez(comprados: readonly string[]): Promise<ProductoDelInicio[]> {
  const [suyos, todos] = await Promise.all([comprados.length > 0 ? cargarProductos({ ids: comprados }).catch(() => []) : [], cargarProductos().catch(() => [])])
  const porId = new Map(suyos.map((p) => [p.id, p]))
  const unicos = new Map([...comprados.flatMap((id) => porId.get(id) ?? []), ...todos].map((p) => [p.id, p]))
  return [...unicos.values()].filter((p) => !p.agotado).slice(0, MAX_PARECIDOS)
}

/** «Más de X» en un pedido: lo demás que vende esa tienda, sin lo que ya va en él. */
export async function masDelNegocio(slug: string, sin: readonly string[]): Promise<ProductoDelInicio[]> {
  const todos = await cargarProductos().catch(() => [])
  return todos.filter((p) => p.empresaSlug === slug && !p.agotado && !sin.includes(p.id)).slice(0, MAX_PARECIDOS)
}

export const MAX_COMBINAN = 12

/**
 * Lo que acompaña al carrito: primero lo de las mismas tiendas, luego lo de los mismos tipos de negocio y después lo demás. Con el carrito
 * vacío, lo más pedido; si todavía no hay pedidos para decirlo, se llama «Destacado», igual que en Explorar.
 */
export async function combinanCon(enCarrito: readonly string[]): Promise<{ titulo: string; productos: ProductoDelInicio[] }> {
  const [todos, pedidos] = await Promise.all([cargarProductos().catch(() => []), pedidosPorProducto()])
  const vivos = [...todos].filter((p) => !p.agotado).sort((a, b) => (pedidos[b.id] ?? 0) - (pedidos[a.id] ?? 0))
  if (enCarrito.length === 0) return { titulo: hayMasPedidos(pedidos) ? 'Lo más pedido' : 'Destacado', productos: vivos.slice(0, MAX_COMBINAN) }
  const ya = new Set(enCarrito)
  // Lo del carrito puede no estar entre lo último publicado: se lee por su id para saber de qué tienda y tipo es.
  const mios = await cargarProductos({ ids: [...ya] }).catch(() => [])
  const tiendas = new Set(mios.map((p) => p.empresaSlug))
  const tipos = new Set(mios.flatMap((p) => p.categorias))
  const lugar = (p: ProductoDelInicio) => (tiendas.has(p.empresaSlug) ? 0 : p.categorias.some((c) => tipos.has(c)) ? 1 : 2)
  const candidatos = vivos.filter((p) => !ya.has(p.id))
  return { titulo: 'Combina con tu carrito', productos: candidatos.sort((a, b) => lugar(a) - lugar(b)).slice(0, MAX_COMBINAN) }
}
