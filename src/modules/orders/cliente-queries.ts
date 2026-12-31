import type { MembegoOrderStatus, MembegoPaymentMethod } from '@prisma/client'
import { sinEmpresa } from '@/lib/tenant'
import { toQrDataUrl } from '@/lib/qr'
import { urlImagenCatalogo } from '@/modules/catalog/formato'
import { ESTADOS_CANCELABLES_POR_CLIENTE, ESTADOS_CONFIRMABLES, ESTADOS_CON_TRANSFERENCIA_PENDIENTE, qrDePedidoVencido } from './domain'

/**
 * COMMERCE CORE · pedidos — lecturas del CLIENTE (Fase 3).
 *
 * Una persona tiene una ficha de `Cliente` POR EMPRESA, y sus pedidos cuelgan de
 * ellas: por eso se lee con `sinEmpresa` (cruza empresas) y lo único que acota
 * la consulta son los ids de SUS fichas, que salen de la sesión
 * (`misClienteIds`) y nunca de lo que mande el navegador. Un pedido ajeno
 * responde «no existe», igual que uno inexistente.
 */

export interface FilaMiPedido {
  id: string
  code: string
  status: MembegoOrderStatus
  total: string
  currency: string
  createdAt: Date
  empresaNombre: string
  resumen: string
  /** El monto cambió o aún no lo confirmó: lo primero que la persona debería ver. */
  requiereConfirmacion: boolean
  /** La tienda cambió el total y la persona todavía no lo aceptó. */
  montoCambiado: boolean
  /** La foto de lo primero que lleva. */
  imagen: string | null
  itemIds: string[]
}

const MAX_LISTA = 100

/** De una línea, su producto y la primera foto. */
const PRODUCTO_CON_FOTO = { select: { id: true, images: { take: 1, orderBy: { position: 'asc' }, select: { path: true, variantesBase: true } } } } as const
type FotoDeProducto = Parameters<typeof urlImagenCatalogo>[0]
const fotoDe = (item: { images: FotoDeProducto[] } | undefined): string | null => (item?.images[0] ? urlImagenCatalogo(item.images[0], 'tarjeta') : null)
const primeraFoto = (lineas: readonly { variant: { item: { images: FotoDeProducto[] } } }[]): string | null => fotoDe(lineas.find((l) => l.variant.item.images[0])?.variant.item)

const dos = (d: { toFixed(n: number): string }) => d.toFixed(2)

function resumir(lineas: { description: string; quantity: number }[]): string {
  if (lineas.length === 0) return 'Sin líneas'
  const p = lineas[0]
  const base = p.quantity > 1 ? `${p.quantity} × ${p.description}` : p.description
  return lineas.length > 1 ? `${base} y ${lineas.length - 1} más` : base
}

export async function misPedidos(clienteIds: readonly string[]): Promise<FilaMiPedido[]> {
  if (clienteIds.length === 0) return []
  const filas = await sinEmpresa('pedidos: mis pedidos (todas mis fichas)', (tx) =>
    tx.membegoOrder.findMany({
      where: { customerId: { in: [...clienteIds] } },
      select: {
        id: true,
        code: true,
        status: true,
        total: true,
        adjustment: true,
        currency: true,
        createdAt: true,
        company: { select: { name: true } },
        lines: { select: { description: true, quantity: true, variant: { select: { item: PRODUCTO_CON_FOTO } } }, orderBy: { createdAt: 'asc' } },
        confirmation: { select: { confirmedTotal: true } },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: MAX_LISTA,
    })
  )
  return filas.map((p) => {
    const requiereConfirmacion = ESTADOS_CONFIRMABLES.includes(p.status) && p.status !== 'COMPLETED' && !(p.confirmation && p.confirmation.confirmedTotal.equals(p.total))
    return {
      id: p.id,
      code: p.code,
      status: p.status,
      total: dos(p.total),
      currency: p.currency,
      createdAt: p.createdAt,
      empresaNombre: p.company.name,
      resumen: resumir(p.lines),
      requiereConfirmacion,
      montoCambiado: requiereConfirmacion && !p.adjustment.isZero(),
      imagen: primeraFoto(p.lines),
      itemIds: [...new Set(p.lines.map((l) => l.variant.item.id))],
    }
  })
}

export interface PedidoRecienHecho {
  id: string
  status: MembegoOrderStatus
  total: string
  currency: string
  createdAt: Date
  empresaNombre: string
  /** La foto de lo primero que lleva. */
  imagen: string | null
  itemIds: string[]
}

/** Los pedidos que se acaban de hacer, para «Pedido enviado». Un id ajeno o inventado simplemente no sale. */
export async function pedidosRecienHechos(clienteIds: readonly string[], ids: readonly string[]): Promise<PedidoRecienHecho[]> {
  if (clienteIds.length === 0 || ids.length === 0) return []
  const filas = await sinEmpresa('pedidos: los que acabo de hacer (todas mis fichas)', (tx) =>
    tx.membegoOrder.findMany({
      where: { id: { in: [...ids] }, customerId: { in: [...clienteIds] } },
      select: {
        id: true,
        status: true,
        total: true,
        currency: true,
        createdAt: true,
        company: { select: { name: true } },
        lines: { select: { variant: { select: { item: PRODUCTO_CON_FOTO } } }, orderBy: { createdAt: 'asc' } },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    })
  )
  return filas.map((p) => ({
    id: p.id,
    status: p.status,
    total: dos(p.total),
    currency: p.currency,
    createdAt: p.createdAt,
    empresaNombre: p.company.name,
    imagen: primeraFoto(p.lines),
    itemIds: [...new Set(p.lines.map((l) => l.variant.item.id))],
  }))
}

export interface DetalleMiPedido {
  id: string
  code: string
  status: MembegoOrderStatus
  currency: string
  subtotal: string
  discount: string
  adjustment: string
  adjustmentReason: string | null
  tax: string
  total: string
  notes: string | null
  /** Cómo dijo que pagaría (la intención anotada al pedir); `null` si no lo dijo. NO prueba ningún pago. */
  metodoPago: MembegoPaymentMethod | null
  /** ¿La empresa ya registró el pago de este pedido? */
  pagado: boolean
  companyId: string
  cancelReason: string | null
  refundReason: string | null
  createdAt: Date
  readyAt: Date | null
  completedAt: Date | null
  qrExpiresAt: Date | null
  empresa: { name: string; slug: string; bannerUrl: string | null }
  sucursal: { nombre: string; direccion: string | null; telefono: string | null }
  lineas: { id: string; description: string; quantity: number; unitPrice: string; discount: string; lineTotal: string; itemId: string; nombre: string; opcion: string | null; imagen: string | null }[]
  /** Lo que ya confirmó y si sigue siendo el monto vigente. */
  confirmacion: { confirmedTotal: string; vigente: boolean } | null
  /** QR como imagen (data URL) — solo si el pedido está LISTO y el QR no venció. */
  qrImagen: string | null
  qrVencido: boolean
  /** Si el pedido lleva ofertas (el cupón de una, o un carrito con varias): cuáles y hasta cuándo valen (la que antes vence). */
  oferta: { titulo: string; venceEl: Date; estado: string; cupon: boolean } | null
  /** Dijo que pagaría por transferencia y todavía no hay pago registrado. */
  porTransferir: boolean
  comprobanteEnviado: boolean
  /** Lo que la persona puede hacer ahora (decidido en el servidor). */
  puede: { confirmar: boolean; cancelar: boolean; renovarQr: boolean }
}

/** El nombre y la opción como se pidieron: salen de la línea congelada («Blusa — Talla M»), no del catálogo de hoy, que pudo cambiar. */
export function nombreYOpcion(descripcion: string, variante: { name: string; isDefault: boolean }): { nombre: string; opcion: string | null } {
  const fin = ` — ${variante.name}`
  if (!variante.name || !descripcion.endsWith(fin)) return { nombre: descripcion, opcion: null }
  // La opción única («Único») no le dice nada a la persona.
  return { nombre: descripcion.slice(0, -fin.length), opcion: variante.isDefault ? null : variante.name }
}

export async function miPedido(clienteIds: readonly string[], pedidoId: string, ahora = new Date()): Promise<DetalleMiPedido | null> {
  if (clienteIds.length === 0 || typeof pedidoId !== 'string' || pedidoId === '') return null
  const p = await sinEmpresa('pedidos: detalle de mi pedido', (tx) =>
    tx.membegoOrder.findFirst({
      where: { id: pedidoId, customerId: { in: [...clienteIds] } },
      include: {
        company: { select: { name: true, slug: true, bannerUrl: true } },
        location: { select: { nombre: true, direccion: true, telefono: true } },
        lines: { orderBy: { createdAt: 'asc' }, include: { variant: { select: { name: true, isDefault: true, item: { select: { ...PRODUCTO_CON_FOTO.select, name: true } } } } } },
        confirmation: true,
        payment: { select: { id: true } },
      },
    })
  )
  if (!p) return null
  const reclamos = await sinEmpresa('pedidos: ¿mi pedido lleva ofertas?', (tx) =>
    tx.dealClaim.findMany({ where: { orderId: p.id, companyId: p.companyId }, select: { status: true, expiresAt: true, deal: { select: { title: true } } }, orderBy: [{ expiresAt: 'asc' }, { dealId: 'asc' }] })
  )

  const vigente = !!p.confirmation && p.confirmation.confirmedTotal.equals(p.total)
  const qrVigente = p.status === 'READY' && !!p.qrToken && !qrDePedidoVencido(p.qrExpiresAt, ahora)
  return {
    id: p.id,
    code: p.code,
    status: p.status,
    currency: p.currency,
    subtotal: dos(p.subtotal),
    discount: dos(p.discount),
    adjustment: dos(p.adjustment),
    adjustmentReason: p.adjustmentReason,
    tax: dos(p.tax),
    total: dos(p.total),
    notes: p.notes,
    metodoPago: p.paymentMethod,
    pagado: !!p.payment,
    companyId: p.companyId,
    cancelReason: p.cancelReason,
    refundReason: p.refundReason,
    createdAt: p.createdAt,
    readyAt: p.readyAt,
    completedAt: p.completedAt,
    qrExpiresAt: p.qrExpiresAt,
    empresa: p.company,
    sucursal: p.location,
    lineas: p.lines.map((l) => ({ id: l.id, description: l.description, quantity: l.quantity, unitPrice: dos(l.unitPrice), discount: dos(l.discount), lineTotal: dos(l.lineTotal), itemId: l.variant.item.id, ...nombreYOpcion(l.description, l.variant), imagen: fotoDe(l.variant.item) })),
    confirmacion: p.confirmation ? { confirmedTotal: dos(p.confirmation.confirmedTotal), vigente } : null,
    qrImagen: qrVigente && p.qrToken ? await toQrDataUrl(p.qrToken, 220) : null,
    qrVencido: p.status === 'READY' && !qrVigente,
    oferta: reclamos.length > 0 ? { titulo: reclamos.map((r) => r.deal.title).join('» y «'), venceEl: reclamos[0].expiresAt, estado: reclamos[0].status, cupon: p.sourceType === 'DEAL_CLAIM' } : null,
    porTransferir: p.paymentMethod === 'TRANSFER' && !p.payment && ESTADOS_CON_TRANSFERENCIA_PENDIENTE.includes(p.status),
    comprobanteEnviado: !!p.receiptPath,
    puede: {
      confirmar: ESTADOS_CONFIRMABLES.includes(p.status) && !vigente,
      cancelar: ESTADOS_CANCELABLES_POR_CLIENTE.includes(p.status),
      renovarQr: p.status === 'READY',
    },
  }
}
