import type { CatalogItemStatus, CatalogItemType, Prisma } from '@prisma/client'
import type { Tx } from '@/lib/tenant'
import type { Paginacion } from '@/lib/paginacion'
import { texto, type Parametros } from '@/modules/admin/diario/nucleo'
import { normalizarCapacidades } from '@/modules/catalog/domain'
import { ETIQUETA_ESTADO, ETIQUETA_TIPO, urlImagenCatalogo } from '@/modules/catalog/formato'
import type { EstadoStock } from '@/modules/inventory/domain'
import { describirCambioDeCatalogo, type EntradaHistorial } from './panorama-item'
import { resumenDeStock, type ResumenStock } from './stock'

/** «PRODUCTOS» EN EL PANEL NUEVO: los publicados en su tabla y el resto aparte, con los filtros de la demo. */

export interface FiltrosDeProductos {
  q?: string
  tipo?: CatalogItemType
  estado?: CatalogItemStatus
  existencias?: EstadoStock
}

const uno = <T extends string>(valor: string, posibles: readonly string[]) => (posibles.includes(valor) ? (valor as T) : undefined)

export function leerFiltrosDeProductos(sp: Parametros): FiltrosDeProductos {
  return {
    q: texto(sp.q) || undefined,
    tipo: uno<CatalogItemType>(texto(sp.tipo), Object.keys(ETIQUETA_TIPO)),
    estado: uno<CatalogItemStatus>(texto(sp.estado), Object.keys(ETIQUETA_ESTADO)),
    existencias: uno<EstadoStock>(texto(sp.existencias), ['OK', 'BAJO', 'AGOTADO']),
  }
}

export interface FilaDeProducto {
  id: string
  nombre: string
  tipo: CatalogItemType
  estado: CatalogItemStatus
  moneda: string
  /** El más bajo entre las variantes que se venden. */
  precio: string | null
  precioAnterior: string | null
  /** Sus variantes cuestan distinto: el precio es «desde». */
  desde: boolean
  foto: string | null
  /** `null`: no lleva existencias. */
  stock: ResumenStock | null
  enMarketplace: boolean
  deSupply: boolean
}

export interface ProductosDeLaEmpresa {
  publicados: FilaDeProducto[]
  totalPublicados: number
  otros: FilaDeProducto[]
  totalOtros: number
}

/** Los que no están a la venta caben en una tarjeta; con más, se filtra por estado. */
const TOPE_OTROS = 50

const NIVELES = { where: { location: { activa: true } }, select: { onHand: true, reserved: true, lowStockThreshold: true } } as const

const FILA = {
  id: true,
  name: true,
  type: true,
  status: true,
  currency: true,
  capabilities: true,
  source: true,
  images: { orderBy: { position: 'asc' }, take: 1, select: { path: true, variantesBase: true } },
  variants: { select: { price: true, compareAtPrice: true, status: true, inventoryLevels: NIVELES } },
} satisfies Prisma.CatalogItemSelect

const ORDEN = [{ position: 'asc' }, { createdAt: 'desc' }, { id: 'asc' }] satisfies Prisma.CatalogItemOrderByWithRelationInput[]

function aFila(i: Prisma.CatalogItemGetPayload<{ select: typeof FILA }>): FilaDeProducto {
  const activas = i.variants.filter((v) => v.status === 'ACTIVE')
  const [barata, ...resto] = (activas.length > 0 ? activas : i.variants).toSorted((a, b) => a.price.comparedTo(b.price))
  const caps = normalizarCapacidades(i.type, i.capabilities)
  return {
    id: i.id,
    nombre: i.name,
    tipo: i.type,
    estado: i.status,
    moneda: i.currency,
    precio: barata?.price.toFixed(2) ?? null,
    precioAnterior: barata?.compareAtPrice?.gt(barata.price) ? barata.compareAtPrice.toFixed(2) : null,
    desde: resto.some((v) => !v.price.equals(barata!.price)),
    foto: i.images[0] ? urlImagenCatalogo(i.images[0], 'tarjeta') : null,
    stock: resumenDeStock(caps.trackInventory, i.variants.flatMap((v) => v.inventoryLevels)),
    enMarketplace: caps.availableMarketplace,
    deSupply: i.source === 'SUPPLY',
  }
}

/** El estado de las existencias sale de sumar niveles y umbrales: no es una columna, así que se calcula y se filtra por id. */
async function conEsasExistencias(tx: Tx, donde: Prisma.CatalogItemWhereInput, buscado: EstadoStock): Promise<string[]> {
  const items = await tx.catalogItem.findMany({ where: donde, select: { id: true, type: true, capabilities: true, variants: { select: { inventoryLevels: NIVELES } } } })
  return items
    .filter((i) => resumenDeStock(normalizarCapacidades(i.type, i.capabilities).trackInventory, i.variants.flatMap((v) => v.inventoryLevels))?.estado === buscado)
    .map((i) => i.id)
}

export async function productosDeLaEmpresaEnTx(tx: Tx, companyId: string, f: FiltrosDeProductos, pagina: Pick<Paginacion, 'saltar' | 'tomar'>): Promise<ProductosDeLaEmpresa> {
  const contiene = f.q ? { contains: f.q, mode: 'insensitive' as const } : undefined
  let donde: Prisma.CatalogItemWhereInput = {
    companyId,
    ...(f.tipo ? { type: f.tipo } : {}),
    ...(contiene ? { OR: [{ name: contiene }, { variants: { some: { OR: [{ sku: contiene }, { barcode: contiene }] } } }] } : {}),
  }
  if (f.existencias) donde = { companyId, id: { in: await conEsasExistencias(tx, donde, f.existencias) } }

  const quierePublicados = !f.estado || f.estado === 'ACTIVE'
  const publicados = { ...donde, status: 'ACTIVE' } satisfies Prisma.CatalogItemWhereInput
  const otros: Prisma.CatalogItemWhereInput | null = f.estado === 'ACTIVE' ? null : { ...donde, status: f.estado ?? { not: 'ACTIVE' } }
  const [filas, totalPublicados, filasOtros, totalOtros] = await Promise.all([
    quierePublicados ? tx.catalogItem.findMany({ where: publicados, orderBy: ORDEN, skip: pagina.saltar, take: pagina.tomar, select: FILA }) : [],
    quierePublicados ? tx.catalogItem.count({ where: publicados }) : 0,
    otros ? tx.catalogItem.findMany({ where: otros, orderBy: [{ status: 'asc' }, ...ORDEN], take: TOPE_OTROS, select: FILA }) : [],
    otros ? tx.catalogItem.count({ where: otros }) : 0,
  ])
  return { publicados: filas.map(aFila), totalPublicados, otros: filasOtros.map(aFila), totalOtros }
}

/** Lo que la ficha necesita además de `obtenerItemEnTx` y `panoramaDelItemEnTx`. */
export async function extrasDelProductoEnTx(tx: Tx, companyId: string, itemId: string) {
  const [usadas, conLotes] = await Promise.all([
    tx.dealClaim.groupBy({ by: ['dealId'], where: { companyId, status: 'REDEEMED', deal: { variant: { catalogItemId: itemId } } }, _count: { _all: true } }),
    tx.inventoryLotTracking.count({ where: { companyId, variant: { catalogItemId: itemId } } }),
  ])
  return { usadas: new Map(usadas.map((u) => [u.dealId, u._count._all])), conLotes: conLotes > 0 }
}

/** Dónde se pueden contar existencias. */
export function sucursalesActivasEnTx(tx: Tx, companyId: string) {
  return tx.sucursal.findMany({ where: { companyId, activa: true }, select: { id: true, nombre: true }, orderBy: [{ nombre: 'asc' }, { id: 'asc' }] })
}

/** Como lo cuenta la demo: un cambio de precio dice los dos precios, y de qué variante si hay varias. */
export function contarCambio(h: Pick<EntradaHistorial, 'accion' | 'payload'>, dinero: (monto: string) => string, variante?: string): string {
  if (h.accion === 'CATALOG_ITEM_CREATED') return 'Creado como borrador'
  const precio = (v: unknown) => (v && typeof v === 'object' && 'price' in v && typeof v.price === 'string' ? v.price : null)
  const antes = precio(h.payload.antes)
  const despues = precio(h.payload.despues)
  if (h.accion === 'CATALOG_VARIANT_CHANGED' && antes && despues && antes !== despues) return `Precio ${variante ? `de ${variante}, ` : ''}de ${dinero(antes)} a ${dinero(despues)}`
  return describirCambioDeCatalogo(h)
}
