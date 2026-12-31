import type { Prisma } from '@prisma/client'
import { sinEmpresa } from '@/lib/tenant'
import { empresasConCapacidades } from '@/modules/capacidades/resolver'
import { urlImagenCatalogo } from './formato'
import {
  aDetallePublico,
  aResumenPublico,
  normalizarBusqueda,
  type ItemPublicoDetalle,
  type ItemPublicoResumen,
  ESTADOS_VARIANTE_VISIBLES,
} from './publico-nucleo'

/**
 * COMMERCE CORE · catálogo — LECTURAS PÚBLICAS (F1.3): vitrina de la empresa,
 * detalle de un ítem y descubrimiento entre empresas.
 *
 * TRES CONDICIONES, TODAS A LA VEZ, para que algo se vea:
 *
 *  1. La empresa está publicada, activa y no es demo, Y tiene la capacidad
 *     CATALOGO_UNIFICADO. Apagar la capacidad saca el catálogo de la vitrina
 *     sin borrar nada.
 *  2. El ítem está ACTIVO y declara `availableMarketplace`. Un borrador, uno
 *     pausado o archivado, o uno solo para caja, no se publica.
 *  3. Tiene al menos una variante que se pueda enseñar.
 *
 * El proyecto de salida es `publico-nucleo.ts`: lista blanca de campos.
 */

const EMPRESA_VISIBLE = { isPublished: true, isActive: true, esDemo: false } as const

/**
 * Condición de ítem visible. La capacidad de la empresa se comprueba aparte (no es SQL).
 *
 * Un ítem puente (`source = SUPPLY`, Fase 2.5) además exige que su OFERTA esté
 * viva AHORA: activa o agotada (esa se enseña como agotada), ya empezada y sin
 * vencer. La oferta manda sobre la copia sincronizada: entre un cambio en Supply
 * y su sincronización puede pasar un rato, y una oferta pausada o vencida no
 * debe seguir enseñándose ese rato.
 */
function itemVisible(ahora: Date) {
  return {
    status: 'ACTIVE',
    capabilities: { path: ['availableMarketplace'], equals: true },
    variants: { some: { status: { in: [...ESTADOS_VARIANTE_VISIBLES] } } },
    AND: [
      {
        OR: [
          { source: 'MERCHANT' },
          {
            source: 'SUPPLY',
            supplyOffer: {
              status: { in: ['ACTIVE', 'SOLD_OUT'] },
              startsAt: { lte: ahora },
              OR: [{ endsAt: null }, { endsAt: { gt: ahora } }],
            },
          },
        ],
      },
    ],
  } satisfies Prisma.CatalogItemWhereInput
}

const INCLUIR = {
  // Supplier & Fulfillment Commerce (§12–§15): lo justo de la oferta de Membego para
  // decir quién vende (Membego), si es regalo o patrocinio, y dónde se canjea (el
  // proveedor; con enlace solo si su empresa tiene vitrina). Nunca costos ni lotes.
  supplyOffer: {
    select: {
      slug: true,
      status: true,
      priceMode: true,
      sourceType: true,
      salePrice: true,
      benefits: { where: { status: 'ACTIVE', scope: 'SPECIFIC_OFFER', funding: { in: ['MEMBEGO', 'SHARED'] } }, select: { id: true } },
      supplier: { select: { commercialName: true, company: { select: { slug: true, name: true, isPublished: true, isActive: true, esDemo: true, sucursales: { where: { activa: true }, select: { id: true, nombre: true }, orderBy: { nombre: 'asc' } } } } } },
    },
  },
  company: { select: { slug: true, name: true, sucursales: { where: { activa: true }, select: { id: true, nombre: true }, orderBy: { nombre: 'asc' } } } },
  variants: {
    orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
    // Umbral y sucursal entran para derivar «Pocas unidades» y «dónde recoger»; las cantidades NO salen (ver publico-nucleo).
    include: { inventoryLevels: { select: { onHand: true, reserved: true, lowStockThreshold: true, locationId: true, location: { select: { activa: true } } } } },
  },
  images: { orderBy: { position: 'asc' }, select: { path: true, variantesBase: true } },
} satisfies Prisma.CatalogItemInclude

export const MAX_ITEMS_PUBLICOS = 48

/**
 * De estas empresas, las que publican catálogo. LANZA si no puede saberlo: un
 * «no» inventado por un fallo se guardaría en la caché de la vitrina.
 */
function conCatalogo(companyIds: readonly string[]): Promise<Set<string>> {
  return empresasConCapacidades(companyIds, ['CATALOGO_UNIFICADO'])
}

/** ¿Esta empresa publica catálogo? */
async function empresaPublicaCatalogo(companyId: string): Promise<boolean> {
  return (await conCatalogo([companyId])).has(companyId)
}

/** Vitrina de UNA empresa. Vacía si no tiene la capacidad. */
export async function catalogoPublicoDeEmpresa(companyId: string, limite = 24): Promise<ItemPublicoResumen[]> {
  try {
    if (!(await empresaPublicaCatalogo(companyId))) return []
    const filas = await sinEmpresa('marketplace: catálogo público de una empresa', (tx) =>
      tx.catalogItem.findMany({
        where: { companyId, company: EMPRESA_VISIBLE, ...itemVisible(new Date()) },
        include: INCLUIR,
        orderBy: [{ position: 'asc' }, { publishedAt: 'desc' }, { id: 'asc' }],
        take: Math.min(Math.max(limite, 1), MAX_ITEMS_PUBLICOS),
      })
    )
    return filas.map(aResumenPublico).filter((x): x is ItemPublicoResumen => !!x)
  } catch (e) {
    console.error('[catalogoPublicoDeEmpresa]', e)
    throw e
  }
}

/** Detalle por (slug de empresa, slug de ítem). null = no existe o no es público (es lo mismo para quien mira). */
export async function itemCatalogoPublico(companySlug: string, itemSlug: string): Promise<ItemPublicoDetalle | null> {
  if (!companySlug || !itemSlug) return null
  try {
    const fila = await sinEmpresa('marketplace: detalle público de un ítem', (tx) =>
      tx.catalogItem.findFirst({
        where: { slug: itemSlug, company: { slug: companySlug, ...EMPRESA_VISIBLE }, ...itemVisible(new Date()) },
        include: { ...INCLUIR, categories: { select: { category: { select: { name: true, slug: true } } } } },
      })
    )
    if (!fila) return null
    if (!(await empresaPublicaCatalogo(fila.companyId))) return null
    return aDetallePublico(fila)
  } catch (e) {
    console.error('[itemCatalogoPublico]', e)
    throw e
  }
}

/**
 * Los ítems de una COLECCIÓN (los que un banner del Inicio enganchó), en el
 * orden pedido. Solo los de esa empresa y solo los visibles hoy: un id ajeno o
 * de un ítem pausado simplemente no sale.
 */
export async function itemsPublicosPorIds(companyId: string, ids: readonly string[]): Promise<ItemPublicoResumen[]> {
  const limpios = [...new Set(ids)].slice(0, MAX_ITEMS_PUBLICOS)
  if (limpios.length === 0) return []
  try {
    if (!(await empresaPublicaCatalogo(companyId))) return []
    const filas = await sinEmpresa('marketplace: ítems de una colección por id', (tx) =>
      tx.catalogItem.findMany({
        where: { id: { in: limpios }, companyId, company: EMPRESA_VISIBLE, ...itemVisible(new Date()) },
        include: INCLUIR,
      })
    )
    const porId = new Map(filas.map((f) => [f.id, f]))
    return limpios
      .map((id) => porId.get(id))
      .filter((f): f is NonNullable<typeof f> => !!f)
      .map(aResumenPublico)
      .filter((x): x is ItemPublicoResumen => !!x)
  } catch (e) {
    console.error('[itemsPublicosPorIds]', e)
    throw e
  }
}

/**
 * Lo que venden las EMPRESAS RELACIONADAS con una: las que comparten alguna
 * categoría de negocio (Comida, Belleza, Automotriz…), sin incluirla a ella. Si
 * no comparte categoría con nadie, se cae a las de su misma ciudad; y si
 * tampoco, a lo más reciente del marketplace. Siempre a través del mismo
 * filtro de visibilidad y de la capacidad de catálogo de cada empresa.
 */
export async function catalogoDeEmpresasRelacionadas(companyId: string, limite = 12): Promise<ItemPublicoResumen[]> {
  const tope = Math.min(Math.max(limite, 1), MAX_ITEMS_PUBLICOS)
  try {
    const empresa = await sinEmpresa('marketplace: categorías y ciudad de la empresa del banner', (tx) =>
      tx.company.findUnique({
        where: { id: companyId },
        select: { ciudad: true, categories: { select: { categoryId: true } } },
      })
    )
    const categorias = empresa?.categories.map((c) => c.categoryId) ?? []
    const porAfinidad: Prisma.CompanyWhereInput[] = [
      ...(categorias.length > 0 ? [{ categories: { some: { categoryId: { in: categorias } } } }] : []),
      ...(empresa?.ciudad ? [{ ciudad: empresa.ciudad }] : []),
      {},
    ]
    for (const afinidad of porAfinidad) {
      const candidatas = await sinEmpresa('marketplace: empresas relacionadas con catálogo', (tx) =>
        tx.catalogItem.findMany({
          where: { companyId: { not: companyId }, company: { ...EMPRESA_VISIBLE, ...afinidad }, ...itemVisible(new Date()) },
          distinct: ['companyId'],
          select: { companyId: true },
          take: 24,
        })
      )
      const habilitadas = await conCatalogo(candidatas.map((c) => c.companyId))
      const permitidas = candidatas.map((c) => c.companyId).filter((id) => habilitadas.has(id))
      if (permitidas.length === 0) continue
      const filas = await sinEmpresa('marketplace: catálogo de empresas relacionadas', (tx) =>
        tx.catalogItem.findMany({
          where: { companyId: { in: permitidas }, company: EMPRESA_VISIBLE, ...itemVisible(new Date()) },
          include: INCLUIR,
          orderBy: [{ publishedAt: 'desc' }, { id: 'asc' }],
          take: tope * 2,
        })
      )
      // Que no lo acapare una sola empresa: se reparte por rondas entre las relacionadas.
      const porEmpresa = new Map<string, ItemPublicoResumen[]>()
      for (const f of filas) {
        const r = aResumenPublico(f)
        if (!r) continue
        const lista = porEmpresa.get(f.companyId) ?? []
        lista.push(r)
        porEmpresa.set(f.companyId, lista)
      }
      const salida: ItemPublicoResumen[] = []
      const colas = [...porEmpresa.values()]
      while (salida.length < tope && colas.some((c) => c.length > 0)) {
        for (const cola of colas) {
          const siguiente = cola.shift()
          if (siguiente) salida.push(siguiente)
          if (salida.length >= tope) break
        }
      }
      if (salida.length > 0) return salida
    }
    return []
  } catch (e) {
    console.error('[catalogoDeEmpresasRelacionadas]', e)
    throw e
  }
}

/** Una novedad del catálogo: el resumen público más lo que el carrusel del inicio necesita para ordenarla. */
export interface ItemDelInicio extends ItemPublicoDetalle {
  /** La variante que da el «desde»: la que se agrega al carrito desde la tarjeta. */
  varianteId: string | null
  /** Variantes a la venta: con más de una hay que elegir en la ficha. */
  opciones: number
  /** Slugs de las categorías de NEGOCIO de su empresa (los filtros del Inicio). */
  categorias: string[]
}

/**
 * Lo publicado por todas las empresas, para «Elegido para ti» y «Menos de …» del Inicio. Con filtro, lo mismo para Buscar (`q`),
 * una categoría de negocio (`categoriaNegocio`), las tiendas que sigue (`empresas`) o el historial de la persona (`ids`): siempre solo lo que hoy es público.
 */
export async function itemsDelInicio(
  limite = MAX_ITEMS_PUBLICOS,
  filtro: { q?: string; categoriaNegocio?: string; empresas?: readonly string[]; ids?: readonly string[] } = {},
): Promise<ItemDelInicio[]> {
  const tope = Math.min(Math.max(limite, 1), MAX_ITEMS_PUBLICOS)
  const candidatas = await sinEmpresa('inicio: empresas con catálogo público', (tx) =>
    tx.catalogItem.findMany({ where: { company: EMPRESA_VISIBLE, ...itemVisible(new Date()) }, distinct: ['companyId'], select: { companyId: true } })
  )
  const permitidas = [...(await conCatalogo(candidatas.map((c) => c.companyId)))].filter((id) => !filtro.empresas || filtro.empresas.includes(id))
  if (permitidas.length === 0) return []
  const q = normalizarBusqueda(filtro.q)
  const categoria = normalizarBusqueda(filtro.categoriaNegocio)
  const filas = await sinEmpresa('inicio: productos y servicios publicados', (tx) =>
    tx.catalogItem.findMany({
      where: {
        companyId: { in: permitidas },
        company: categoria ? { ...EMPRESA_VISIBLE, categories: { some: { category: { slug: categoria, active: true } } } } : EMPRESA_VISIBLE,
        ...itemVisible(new Date()),
        // `OR` suelto, como en `catalogoPublicoGlobal`: `itemVisible` ya usa `AND` y otro `AND` aquí lo borraría.
        ...(q ? { OR: [{ name: { contains: q, mode: 'insensitive' as const } }, { description: { contains: q, mode: 'insensitive' as const } }] } : {}),
        ...(filtro.ids ? { id: { in: [...filtro.ids] } } : {}),
      },
      include: {
        ...INCLUIR,
        company: { select: { ...INCLUIR.company.select, categories: { select: { category: { select: { slug: true, active: true } } } } } },
      },
      orderBy: [{ publishedAt: { sort: 'desc', nulls: 'last' } }, { id: 'asc' }],
      take: tope,
    })
  )
  const salida: ItemDelInicio[] = []
  for (const f of filas) {
    const d = aDetallePublico(f)
    if (!d) continue
    const disponibles = d.variants.filter((v) => v.available)
    const desde = disponibles.find((v) => v.price === d.priceFrom) ?? disponibles[0] ?? null
    salida.push({ ...d, varianteId: desde?.id ?? null, opciones: disponibles.length, categorias: f.company.categories.filter((c) => c.category.active).map((c) => c.category.slug) })
  }
  return salida
}

export interface NovedadDeCatalogo {
  item: ItemPublicoResumen
  companyId: string
  /** Primera activación; si no hay, la creación. */
  publicadoEn: Date
  /** Todas las fotos del ítem (tarjeta), la portada primero. */
  imagenes: string[]
}

/**
 * Lo MÁS RECIENTE del catálogo público, de todas las empresas que lo publican,
 * para el carrusel del inicio. Mismo filtro de visibilidad y misma capacidad
 * que el resto de lecturas públicas; los ítems puente (Membego Supply) quedan
 * fuera: tienen su propio escaparate y su propio checkout.
 */
export async function novedadesDeCatalogo(limite = 30): Promise<NovedadDeCatalogo[]> {
  const tope = Math.min(Math.max(limite, 1), MAX_ITEMS_PUBLICOS)
  try {
    const candidatas = await sinEmpresa('marketplace: empresas con catálogo para novedades', (tx) =>
      tx.catalogItem.findMany({
        where: { company: EMPRESA_VISIBLE, source: 'MERCHANT', ...itemVisible(new Date()) },
        distinct: ['companyId'],
        select: { companyId: true },
      })
    )
    const permitidas = [...(await conCatalogo(candidatas.map((c) => c.companyId)))]
    if (permitidas.length === 0) return []
    const filas = await sinEmpresa('marketplace: novedades del catálogo', (tx) =>
      tx.catalogItem.findMany({
        where: { companyId: { in: permitidas }, company: EMPRESA_VISIBLE, source: 'MERCHANT', ...itemVisible(new Date()) },
        include: INCLUIR,
        orderBy: [{ publishedAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }, { id: 'asc' }],
        take: tope,
      })
    )
    const salida: NovedadDeCatalogo[] = []
    for (const f of filas) {
      const item = aResumenPublico(f)
      if (!item) continue
      salida.push({
        item,
        companyId: f.companyId,
        publicadoEn: f.publishedAt ?? f.createdAt,
        imagenes: f.images.map((i) => urlImagenCatalogo(i, 'tarjeta')).filter((u): u is string => !!u),
      })
    }
    return salida
  } catch (e) {
    console.error('[novedadesDeCatalogo]', e)
    throw e
  }
}

export interface FiltrosDescubrimiento {
  q?: string
  /** slug de una categoría de la empresa (se compara por slug, entre empresas). */
  categoria?: string
  /**
   * slug de una categoría de NEGOCIO (`BusinessCategory`, la taxonomía transversal
   * del marketplace: Comida, Belleza, Automotriz…). Los productos heredan la
   * categoría de su empresa, así que una sola taxonomía navega empresas Y productos.
   */
  categoriaNegocio?: string
  /** Solo ítems de este tipo (p. ej. SERVICE para «Servicios»). */
  tipo?: 'PHYSICAL_PRODUCT' | 'SERVICE' | 'BUNDLE' | 'MEMBERSHIP' | 'VOUCHER' | 'DIGITAL_PRODUCT' | 'GIFT_CARD'
  /** `SUPPLY` = solo las ofertas de Membego; `EMPRESAS` = solo lo que publican las empresas. */
  origen?: 'SUPPLY' | 'EMPRESAS'
  limite?: number
  pagina?: number
}

/**
 * Descubrimiento entre empresas. Primero se averigua QUÉ empresas publican (la
 * capacidad no es una columna: sale de código), y solo entonces se pide la
 * página, para que paginar no deje huecos ni cuente ítems de empresas que no
 * deben verse.
 */
export async function catalogoPublicoGlobal(f: FiltrosDescubrimiento = {}): Promise<{ items: ItemPublicoResumen[]; hayMas: boolean }> {
  const limite = Math.min(Math.max(f.limite ?? 24, 1), MAX_ITEMS_PUBLICOS)
  const pagina = Math.max(f.pagina ?? 0, 0)
  const q = normalizarBusqueda(f.q)
  const categoria = normalizarBusqueda(f.categoria)
  const categoriaNegocio = normalizarBusqueda(f.categoriaNegocio)
  try {
    const candidatas = await sinEmpresa('marketplace: empresas con catálogo público', (tx) =>
      tx.catalogItem.findMany({
        where: { company: EMPRESA_VISIBLE, ...itemVisible(new Date()) },
        distinct: ['companyId'],
        select: { companyId: true },
      })
    )
    const permitidas = [...(await conCatalogo(candidatas.map((c) => c.companyId)))]
    if (permitidas.length === 0) return { items: [], hayMas: false }

    const filas = await sinEmpresa('marketplace: descubrimiento de catálogo', (tx) =>
      tx.catalogItem.findMany({
        where: {
          companyId: { in: permitidas },
          company: EMPRESA_VISIBLE,
          ...itemVisible(new Date()),
          ...(q ? { OR: [{ name: { contains: q, mode: 'insensitive' as const } }, { description: { contains: q, mode: 'insensitive' as const } }] } : {}),
          ...(categoria ? { categories: { some: { category: { slug: categoria } } } } : {}),
          ...(categoriaNegocio ? { company: { ...EMPRESA_VISIBLE, categories: { some: { category: { slug: categoriaNegocio, active: true } } } } } : {}),
          ...(f.tipo ? { type: f.tipo } : {}),
          ...(f.origen === 'SUPPLY' ? { source: 'SUPPLY' as const } : f.origen === 'EMPRESAS' ? { source: 'MERCHANT' as const } : {}),
        },
        include: INCLUIR,
        orderBy: [{ publishedAt: 'desc' }, { id: 'asc' }],
        take: limite + 1,
        skip: pagina * limite,
      })
    )
    const items = filas.slice(0, limite).map(aResumenPublico).filter((x): x is ItemPublicoResumen => !!x)
    return { items, hayMas: filas.length > limite }
  } catch (e) {
    console.error('[catalogoPublicoGlobal]', e)
    throw e
  }
}

/** Solo nombre y foto de lo publicado, para sugerir mientras se escribe en el buscador. */
export async function nombresPublicados(limite = 300): Promise<{ nombre: string; imagen: string | null }[]> {
  const candidatas = await sinEmpresa('buscador: empresas con catálogo público', (tx) =>
    tx.catalogItem.findMany({ where: { company: EMPRESA_VISIBLE, ...itemVisible(new Date()) }, distinct: ['companyId'], select: { companyId: true } })
  )
  const permitidas = [...(await conCatalogo(candidatas.map((c) => c.companyId)))]
  if (permitidas.length === 0) return []
  const filas = await sinEmpresa('buscador: nombres de lo publicado', (tx) =>
    tx.catalogItem.findMany({
      where: { companyId: { in: permitidas }, company: EMPRESA_VISIBLE, ...itemVisible(new Date()) },
      select: { name: true, images: { take: 1, orderBy: { position: 'asc' }, select: { path: true, variantesBase: true } } },
      orderBy: [{ publishedAt: { sort: 'desc', nulls: 'last' } }, { id: 'asc' }],
      take: limite,
    })
  )
  return filas.map((f) => ({ nombre: f.name, imagen: (f.images[0] && urlImagenCatalogo(f.images[0], 'tarjeta')) || null }))
}
