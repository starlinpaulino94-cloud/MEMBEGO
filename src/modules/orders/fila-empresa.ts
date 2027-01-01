import type { MembegoOrderStatus, Prisma } from '@prisma/client'
import { urlImagenCatalogo } from '@/modules/catalog/formato'

/** UN PEDIDO EN UNA FILA DEL PANEL NUEVO: lo mismo en el Inicio y en «Pedidos». */

export const FOTO = { images: { take: 1, orderBy: { position: 'asc' as const }, select: { path: true, variantesBase: true } } }
export const fotoDe = (item: { images: { path: string; variantesBase: string | null }[] } | undefined) => (item?.images[0] ? urlImagenCatalogo(item.images[0], 'tarjeta') : null)

export const SELECCION_DE_FILA = {
  id: true,
  code: true,
  status: true,
  createdAt: true,
  total: true,
  currency: true,
  customer: { select: { nombre: true } },
  location: { select: { nombre: true } },
  lines: { select: { description: true, variant: { select: { item: { select: FOTO } } } }, orderBy: { createdAt: 'asc' } },
} satisfies Prisma.MembegoOrderSelect

export interface FilaDePedido {
  id: string
  codigo: string
  estado: MembegoOrderStatus
  cuando: Date
  cliente: string
  producto: string
  imagen: string | null
  sucursal: string
  total: string
  moneda: string
}

export function aFilaDePedido(p: Prisma.MembegoOrderGetPayload<{ select: typeof SELECCION_DE_FILA }>): FilaDePedido {
  return {
    id: p.id,
    codigo: p.code,
    estado: p.status,
    cuando: p.createdAt,
    cliente: p.customer.nombre,
    producto: p.lines.length > 1 ? `${p.lines[0]!.description} y ${p.lines.length - 1} más` : (p.lines[0]?.description ?? ''),
    imagen: fotoDe(p.lines.find((l) => l.variant.item.images[0])?.variant.item),
    sucursal: p.location.nombre,
    total: p.total.toFixed(2),
    moneda: p.currency,
  }
}
