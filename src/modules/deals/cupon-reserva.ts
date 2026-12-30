/**
 * RESERVAR UN SERVICIO CON SU OFERTA (diseño nuevo): un solo botón, «Reservar por RD$680», obtiene la oferta y abre Citas con el
 * cupón puesto. El cupón es el pedido que crea «Obtener oferta»; aquí se lee el que la persona ya tiene vivo, para no pedirlo otra
 * vez al volver atrás y para que Citas sepa hasta cuándo vale.
 */
import { conEmpresa } from '@/lib/tenant'
import { FUENTE_DE_RECLAMO } from './service'

export interface CuponVivo {
  /** El pedido que lo representa: su QR es el canje. */
  readonly pedidoId: string
  readonly code: string
  readonly dealId: string
  readonly varianteId: string
  readonly opcion: string
  readonly sucursalId: string
  readonly moneda: string
  readonly precio: string
  readonly precioAntes: string
  readonly vence: Date
}

/** Los cupones que esta persona puede usar hoy en ese negocio: obtenidos, sin canjear y sin vencer. Los del carrito son de su pedido. */
export async function cuponesVivos(
  companyId: string,
  supabaseId: string,
  filtro: { varianteIds: readonly string[] } | { pedidoId: string },
  ahora = new Date(),
): Promise<CuponVivo[]> {
  const reclamos = await conEmpresa(companyId, (tx) =>
    tx.dealClaim.findMany({
      where: {
        companyId,
        status: 'CLAIMED',
        expiresAt: { gt: ahora },
        customer: { supabaseId },
        order: { sourceType: FUENTE_DE_RECLAMO, status: 'READY' },
        ...('pedidoId' in filtro ? { orderId: filtro.pedidoId } : { deal: { catalogVariantId: { in: [...filtro.varianteIds] } } }),
      },
      orderBy: [{ expiresAt: 'asc' }, { id: 'asc' }],
      select: {
        dealId: true,
        expiresAt: true,
        deal: { select: { catalogVariantId: true, variant: { select: { name: true } } } },
        order: { select: { id: true, code: true, locationId: true, currency: true, subtotal: true, total: true } },
      },
    })
  )
  return reclamos.map((r) => ({
    pedidoId: r.order.id,
    code: r.order.code,
    dealId: r.dealId,
    varianteId: r.deal.catalogVariantId,
    opcion: r.deal.variant.name,
    sucursalId: r.order.locationId,
    moneda: r.order.currency,
    precio: r.order.total.toFixed(2),
    precioAntes: r.order.subtotal.toFixed(2),
    vence: r.expiresAt,
  }))
}
