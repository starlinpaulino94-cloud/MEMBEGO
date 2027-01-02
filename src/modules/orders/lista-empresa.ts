import type { MembegoOrderOrigin, MembegoOrderStatus, Prisma } from '@prisma/client'
import type { Tx } from '@/lib/tenant'
import { entreDias } from '@/modules/admin/diario/nucleo'
import { aFilaDePedido, SELECCION_DE_FILA, type FilaDePedido } from './fila-empresa'
import { pedidosQueDicen } from './queries'

/** «PEDIDOS» DEL PANEL NUEVO: los filtros de la demo (estado, origen y fechas), los pedidos por origen y lo que baja a Excel. */

export interface FiltrosDePedidos {
  q?: string
  /** Vacío: todos. */
  estados?: readonly MembegoOrderStatus[]
  origen?: MembegoOrderOrigin
  /** Días del negocio, «2026-12-30», los dos incluidos. */
  desde?: string
  hasta?: string
}

export function wherePedidos(companyId: string, f: FiltrosDePedidos, timeZone: string): Prisma.MembegoOrderWhereInput {
  const createdAt = entreDias(f.desde, f.hasta, timeZone)
  return {
    companyId,
    ...(f.q ? pedidosQueDicen(f.q) : {}),
    ...(f.estados?.length ? { status: { in: [...f.estados] } } : {}),
    ...(f.origen ? { origin: f.origen } : {}),
    ...(createdAt ? { createdAt } : {}),
  }
}

export interface PedidosDeLaEmpresa {
  filas: FilaDePedido[]
  total: number
  /** Cuántos llegaron por cada camino, con los mismos filtros; de más a menos. */
  porOrigen: { origen: MembegoOrderOrigin; cuantos: number }[]
}

export async function pedidosDeLaEmpresaEnTx(tx: Tx, companyId: string, f: FiltrosDePedidos, timeZone: string, pagina: { saltar: number; tomar: number }): Promise<PedidosDeLaEmpresa> {
  const where = wherePedidos(companyId, f, timeZone)
  const grupos = await tx.membegoOrder.groupBy({ by: ['origin'], where, _count: { _all: true } })
  const total = grupos.reduce((t, g) => t + g._count._all, 0)
  // Una página que ya no existe (quedaron menos con el filtro) enseña la última, no una lista vacía.
  const saltar = Math.min(pagina.saltar, Math.max(0, Math.ceil(total / pagina.tomar) - 1) * pagina.tomar)
  const filas = total
    ? await tx.membegoOrder.findMany({ where, select: SELECCION_DE_FILA, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: saltar, take: pagina.tomar })
    : []
  return {
    filas: filas.map(aFilaDePedido),
    total,
    porOrigen: grupos.map((g) => ({ origen: g.origin, cuantos: g._count._all })).sort((a, b) => b.cuantos - a.cuantos),
  }
}
