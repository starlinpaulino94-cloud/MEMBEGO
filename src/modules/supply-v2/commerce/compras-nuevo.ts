import type { SupplyV2CustomerOrderStatus, SupplyV2EntitlementStatus } from '@prisma/client'
import type { CompraCliente } from './queries'

/**
 * «COMPRAS MEMBEGO» DEL DISEÑO NUEVO · qué filas salen y cómo se llama cada estado. Puro.
 *
 * La demo enseña una fila por beneficio. Una compra pagada da una por cada uno; la que no se ha pagado (o se canceló) todavía no dio
 * ninguno y sale una sola vez, con el estado del pago.
 */
export type Tono = 'espera' | 'va' | 'bien' | 'mal' | undefined
interface Sello {
  readonly texto: string
  readonly tono: Tono
}

export const SELLO_DE_BENEFICIO: Record<SupplyV2EntitlementStatus, Sello> = {
  ACTIVE: { texto: 'Activa', tono: 'bien' },
  REDEEMED: { texto: 'Usada', tono: 'bien' },
  EXPIRED: { texto: 'Vencida', tono: undefined },
  CANCELLED: { texto: 'Cancelada', tono: 'mal' },
}

export const SELLO_DE_COMPRA: Record<SupplyV2CustomerOrderStatus, Sello> = {
  PENDING: { texto: 'Pendiente de pago', tono: 'espera' },
  AWAITING_PAYMENT: { texto: 'En revisión', tono: 'espera' },
  PAID: { texto: 'Pagada', tono: 'bien' },
  CANCELLED: { texto: 'Cancelada', tono: 'mal' },
  EXPIRED: { texto: 'Vencida', tono: undefined },
  REFUNDED: { texto: 'Reembolsada', tono: 'mal' },
}

export interface FilaDeCompra {
  readonly llave: string
  readonly compraId: string
  readonly titulo: string
  readonly negocio: string
  readonly precio: string
  readonly moneda: string
  readonly imagen: string | null
  readonly sello: Sello
  readonly esBeneficio: boolean
}

/** Cómo se llama la compra entera: el plan de la membresía o lo que lleva. */
export function presentarCompra(c: CompraCliente): { titulo: string; negocio: string; imagen: string | null } {
  if (c.membresia) return { titulo: c.membresia.plan, negocio: c.membresia.negocio ?? c.membresia.programa, imagen: null }
  const [primera] = c.lineas
  return {
    titulo: c.lineas.map((l) => (l.quantity > 1 ? `${l.quantity} × ${l.titulo}` : l.titulo)).join(', ') || c.number,
    negocio: [...new Set(c.lineas.map((l) => l.proveedor))].join(', ') || 'Membego',
    imagen: primera?.imagen ?? c.derechos.find((d) => d.imagen)?.imagen ?? null,
  }
}

export function filasDeCompras(compras: readonly CompraCliente[]): FilaDeCompra[] {
  return compras.flatMap((c): FilaDeCompra[] => {
    const { titulo, negocio, imagen } = presentarCompra(c)
    if (c.derechos.length === 0) {
      return [{ llave: c.id, compraId: c.id, titulo, negocio, precio: c.total, moneda: c.currency, imagen, sello: SELLO_DE_COMPRA[c.status], esBeneficio: false }]
    }
    return c.derechos.map((d) => ({
      llave: d.id,
      compraId: c.id,
      titulo: d.producto,
      negocio: d.proveedor,
      precio: d.precio,
      moneda: c.currency,
      imagen: d.imagen ?? imagen,
      sello: SELLO_DE_BENEFICIO[d.status as SupplyV2EntitlementStatus],
      esBeneficio: true,
    }))
  })
}
