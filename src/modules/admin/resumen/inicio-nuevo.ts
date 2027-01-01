import 'server-only'
import type { MembegoOrderStatus } from '@prisma/client'
import { conEmpresa, type Tx } from '@/lib/tenant'
import { urlImagenCatalogo } from '@/modules/catalog/formato'
import { ESTADOS_VIVOS } from '@/modules/deals/domain'
import { disponible, estadoDeStock } from '@/modules/inventory/domain'
import { cobrosEntre, totalCobrado } from '@/modules/reportes/finanzas'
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

export interface PedidoPorAtender {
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

export interface ExtrasDelInicio {
  dinero?: { hoy: number; mes: number; horas: number[] }
  pedidos?: { abiertos: number; filas: PedidoPorAtender[] }
  existencias?: { total: number; primeros: { nombre: string; quedan: number }[] }
  paraOfertar?: { itemId: string; nombre: string; imagen: string | null } | null
  proximaCita?: Date | null
}

const ABIERTOS: MembegoOrderStatus[] = ['AWAITING_MERCHANT', 'IN_PROGRESS', 'READY']
const FILAS_DE_PEDIDOS = 4
const FOTO = { images: { take: 1, orderBy: { position: 'asc' as const }, select: { path: true, variantesBase: true } } }
const fotoDe = (item: { images: { path: string; variantesBase: string | null }[] } | undefined) => (item?.images[0] ? urlImagenCatalogo(item.images[0], 'tarjeta') : null)

async function pedidosPorAtender(tx: Tx, companyId: string): Promise<NonNullable<ExtrasDelInicio['pedidos']>> {
  const where = { companyId, status: { in: ABIERTOS } }
  const abiertos = await tx.membegoOrder.count({ where })
  if (abiertos === 0) return { abiertos, filas: [] }
  const filas = await tx.membegoOrder.findMany({
    where,
    select: {
      id: true,
      code: true,
      status: true,
      createdAt: true,
      total: true,
      currency: true,
      customer: { select: { nombre: true } },
      location: { select: { nombre: true } },
      lines: { select: { description: true, variant: { select: { item: { select: FOTO } } } }, orderBy: { createdAt: 'asc' } },
    },
    // Primero los que esperan respuesta y, dentro de cada estado, el más viejo: así nadie se queda olvidado debajo.
    orderBy: [{ status: 'asc' }, { createdAt: 'asc' }],
    take: FILAS_DE_PEDIDOS,
  })
  return {
    abiertos,
    filas: filas.map((p) => ({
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
    })),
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
