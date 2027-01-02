import 'server-only'
import type { MembegoOrderStatus } from '@prisma/client'
import { conEmpresa, type Tx } from '@/lib/tenant'
import { ESTADOS_VIVOS } from '@/modules/deals/domain'
import { aFilaDePedido, FOTO, fotoDe, SELECCION_DE_FILA, type FilaDePedido } from '@/modules/orders/fila-empresa'
import { disponible, estadoDeStock } from '@/modules/inventory/domain'
import { cobrosEntre, totalCobrado } from '@/modules/admin/reportes/dinero'
import { calendarioDelResumen } from './calendario'
import { sumarDinero, ventasPorHora } from './inicio-nuevo-nucleo'

/**
 * LO QUE EL INICIO NUEVO AÑADE AL RESUMEN (docs/rediseno · fase 6): lo vendido hoy, los pedidos por atender, lo que se agota y
 * el producto que conviene ofertar. Como en `consultas.ts`, lo que la persona no puede ver ni se consulta.
 *
 * «Vendido hoy» e «Ingresos» son el «Total cobrado» de Reportes › Finanzas, con su misma función: caja más membresías.
 */

export interface PermisosDelInicio {
  dinero: boolean
  pedidos: boolean
  inventario: boolean
  ofertar: boolean
  citas: boolean
}

export interface ExtrasDelInicio {
  dinero?: { hoy: number; mes: number; horas: number[] }
  pedidos?: { abiertos: number; filas: FilaDePedido[] }
  existencias?: { total: number; primeros: { nombre: string; quedan: number }[] }
  paraOfertar?: { itemId: string; nombre: string; imagen: string | null } | null
  proximaCita?: Date | null
}

const ABIERTOS: MembegoOrderStatus[] = ['AWAITING_MERCHANT', 'IN_PROGRESS', 'READY']
const FILAS_DE_PEDIDOS = 4

async function pedidosPorAtender(tx: Tx, companyId: string): Promise<NonNullable<ExtrasDelInicio['pedidos']>> {
  const where = { companyId, status: { in: ABIERTOS } }
  const abiertos = await tx.membegoOrder.count({ where })
  if (abiertos === 0) return { abiertos, filas: [] }
  const filas = await tx.membegoOrder.findMany({
    where,
    select: SELECCION_DE_FILA,
    // Primero los que esperan respuesta y, dentro de cada estado, el más viejo: así nadie se queda olvidado debajo.
    orderBy: [{ status: 'asc' }, { createdAt: 'asc' }],
    take: FILAS_DE_PEDIDOS,
  })
  return {
    abiertos,
    filas: filas.map(aFilaDePedido),
  }
}

/** Los mismos niveles que cuenta «Stock bajo», juntados por producto: dos sucursales del mismo café son un producto. */
async function porAgotarse(tx: Tx, companyId: string): Promise<NonNullable<ExtrasDelInicio['existencias']>> {
  const niveles = await tx.inventoryLevel.findMany({
    where: { companyId, lowStockThreshold: { gt: 0 }, location: { activa: true }, variant: { status: { not: 'DISCONTINUED' }, item: { status: { not: 'ARCHIVED' } } } },
    select: { onHand: true, reserved: true, lowStockThreshold: true, variant: { select: { item: { select: { id: true, name: true } } } } },
  })
  const productos = new Map<string, { nombre: string; quedan: number }>()
  for (const n of niveles) {
    if (estadoDeStock(n) === 'OK') continue
    const { id, name } = n.variant.item
    const quedan = Math.max(0, disponible(n))
    const previo = productos.get(id)
    if (!previo || quedan < previo.quedan) productos.set(id, { nombre: name, quedan })
  }
  const lista = [...productos.values()].sort((a, b) => a.quedan - b.quedan || a.nombre.localeCompare(b.nombre, 'es'))
  return { total: lista.length, primeros: lista.slice(0, 3) }
}

/** El producto publicado que más se ha pedido y que todavía no tiene una oferta viva; sin pedidos, el más nuevo. */
async function productoParaOfertar(tx: Tx, companyId: string): Promise<ExtrasDelInicio['paraOfertar']> {
  const item = { companyId, status: 'ACTIVE' as const, source: 'MERCHANT' as const, images: { some: {} } }
  const variante = { status: 'ACTIVE' as const, deals: { none: { status: { in: [...ESTADOS_VIVOS] } } } }
  const pedidas = await tx.membegoOrderLine.groupBy({
    by: ['catalogVariantId'],
    where: { companyId, order: { status: 'COMPLETED' }, variant: { ...variante, item } },
    _sum: { quantity: true },
    orderBy: { _sum: { quantity: 'desc' } },
    take: 1,
  })
  const mejor = await tx.catalogItem.findFirst({
    where: { ...item, variants: { some: { ...variante, ...(pedidas[0] ? { id: pedidas[0].catalogVariantId } : {}) } } },
    orderBy: { createdAt: 'desc' },
    select: { id: true, name: true, ...FOTO },
  })
  return mejor ? { itemId: mejor.id, nombre: mejor.name, imagen: fotoDe(mejor) } : null
}

export async function getExtrasDelInicio(companyId: string, timeZone: string, ve: PermisosDelInicio, ahora = new Date()): Promise<ExtrasDelInicio> {
  const c = calendarioDelResumen(ahora, timeZone)
  const extras: ExtrasDelInicio = {}
  /** Cada bloque por su lado: si uno falla, falta ese bloque y el Inicio sigue en pie. Nunca se cambia por un cero. */
  const bloque = async (quiere: boolean, nombre: string, correr: (tx: Tx) => Promise<void>) => {
    if (!quiere) return
    await conEmpresa(companyId, correr).catch((e) => console.error(`[inicio de la empresa] ${nombre}:`, e instanceof Error ? e.message : e))
  }
  await Promise.all([
    bloque(ve.dinero, 'vendido hoy', async (tx) => {
      const cobros = await cobrosEntre(tx, companyId, c.inicioHoy, c.finHoy)
      const mes = await totalCobrado(tx, companyId, c.inicioMes, c.finHoy)
      extras.dinero = { hoy: sumarDinero(cobros.map((x) => x.monto)), mes, horas: ventasPorHora(cobros, ahora, timeZone) }
    }),
    bloque(ve.pedidos, 'pedidos', async (tx) => {
      extras.pedidos = await pedidosPorAtender(tx, companyId)
    }),
    bloque(ve.inventario, 'existencias', async (tx) => {
      extras.existencias = await porAgotarse(tx, companyId)
    }),
    bloque(ve.ofertar, 'producto para ofertar', async (tx) => {
      extras.paraOfertar = await productoParaOfertar(tx, companyId)
    }),
    bloque(ve.citas, 'próxima cita', async (tx) => {
      const cita = await tx.cita.findFirst({
        where: { companyId, inicio: { gte: ahora, lt: c.finHoy }, estado: { in: ['PENDIENTE', 'CONFIRMADA'] } },
        orderBy: { inicio: 'asc' },
        select: { inicio: true },
      })
      extras.proximaCita = cita?.inicio ?? null
    }),
  ])
  return extras
}
