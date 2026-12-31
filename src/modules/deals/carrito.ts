import { Prisma } from '@prisma/client'
import type { Tx } from '@/lib/tenant'
import { condicionDeOfertaVisible, elegirOfertas, motivoNoReclamable, precioDeLaOferta, type OfertaCandidata } from './domain'
import { OfertaError, fallo } from './errores'
import { validarPromotionParaReclamoEnTx } from './promotion-gate'
import { apartarCupoEnTx, cuentaAdmiteCampanasEnTx, esClienteNuevoEnTx, registrarReclamoEnTx } from './service'

/**
 * COMMERCE CORE · ofertas EN EL CARRITO (tarjeta 1.8: un solo precio).
 *
 * El carrito aplica solo la mejor oferta vigente de cada producto, con las MISMAS reglas que «Obtener oferta»: vigencia, cupo y
 * presupuesto, una vez por persona, «solo clientes nuevos» y la promoción que la condicione. La oferta rebaja UNA unidad.
 *
 *  · `ofertasParaCarritoEnTx` — solo lee: qué oferta le toca hoy a cada producto. Es lo que enseñan la ficha, el carrito y la
 *    pantalla de pago, y lo que se aplica al crear el pedido: las tres preguntan aquí, por eso dicen lo mismo.
 *  · `apartarOfertasDelCarritoEnTx` / `registrarOfertasDelCarritoEnTx` — al pagar, dentro de la transacción del pedido: aparta
 *    cupo y cuota de cada oferta ANTES de crear el pedido (orden de candados: oferta → inventario) y escribe los reclamos después.
 *
 * Las capacidades de la empresa las comprueba quien llama (se leen fuera de la transacción). No toca pedidos: eso es del carrito.
 */

export interface OfertaAplicable extends OfertaCandidata {
  titulo: string
  /** Días para recoger el pedido a este precio. */
  dias: number
  /** Cuándo termina la oferta; `null` si no tiene fecha. */
  termina: Date | null
}

export interface OfertasDelCarrito {
  /** Variante → la oferta que se le aplica. */
  aplicadas: Map<string, OfertaAplicable>
  /** Variante → por qué NO se aplica la oferta que se anuncia (solo cuando depende de la persona). */
  notas: Map<string, string>
}

interface DatosDePersona {
  /** `null` = visitante o persona sin ficha en el negocio: se le enseña lo que se anuncia; al pagar se comprueba. */
  customerId: string | null
  /** Sucursal elegida, para las ofertas condicionadas por una promoción. */
  locationId: string | null
}

type OfertaLeida = { id: string; catalogVariantId: string; promotionId: string | null; newCustomersOnly: boolean }

/** Por qué ESTA persona no puede usar la oferta, o `null` si puede. */
async function motivoParaLaPersona(tx: Tx, companyId: string, o: OfertaLeida, p: DatosDePersona, ahora: Date): Promise<string | null> {
  if (!p.customerId) return null
  const previo = await tx.dealClaim.findFirst({ where: { dealId: o.id, customerId: p.customerId }, select: { status: true } })
  if (previo) return previo.status === 'CLAIMED' ? 'Ya tienes esta oferta en un pedido pendiente (míralo en Mis pedidos).' : 'Ya usaste la oferta de este producto.'
  if (o.newCustomersOnly && !(await esClienteNuevoEnTx(tx, companyId, p.customerId))) return 'La oferta de este producto es solo para quienes todavía no han visitado este negocio.'
  if (o.promotionId) {
    const locationId = p.locationId ?? (await tx.sucursal.findFirst({ where: { companyId, activa: true }, select: { id: true }, orderBy: [{ nombre: 'asc' }, { id: 'asc' }] }))?.id
    if (!locationId) return 'La oferta de este producto no está disponible.'
    try {
      await validarPromotionParaReclamoEnTx(tx, companyId, o.promotionId, { customerId: p.customerId, locationId, dealId: o.id, catalogVariantId: o.catalogVariantId, at: ahora })
    } catch (e) {
      if (e instanceof OfertaError) return 'La oferta de este producto no aplica para tu cuenta.'
      throw e
    }
  }
  return null
}

/** Todas las ofertas que esta persona podría usar hoy en estos productos, sin elegir todavía. Solo lee. */
export async function candidatasParaCarritoEnTx(tx: Tx, companyId: string, variantes: readonly { id: string; price: Prisma.Decimal }[], persona: DatosDePersona, ahora = new Date()): Promise<{ candidatas: OfertaAplicable[]; notas: Map<string, string> }> {
  const notas = new Map<string, string>()
  if (variantes.length === 0 || !(await cuentaAdmiteCampanasEnTx(tx, companyId))) return { candidatas: [], notas }
  const precios = new Map(variantes.map((v) => [v.id, v.price]))
  const quien = persona.customerId ? { id: persona.customerId } : null
  const ofertas = await tx.deal.findMany({
    where: { companyId, catalogVariantId: { in: [...precios.keys()] }, ...condicionDeOfertaVisible(ahora, quien) },
    orderBy: { id: 'asc' },
  })
  const candidatas: OfertaAplicable[] = []
  for (const o of ofertas) {
    if (motivoNoReclamable(o, ahora)) continue
    const { ahorro } = precioDeLaOferta(precios.get(o.catalogVariantId)!, o.discountType, o.discountValue)
    if (!ahorro.greaterThan(0)) continue
    const motivo = await motivoParaLaPersona(tx, companyId, o, persona, ahora)
    if (motivo) notas.set(o.catalogVariantId, motivo)
    else candidatas.push({ dealId: o.id, varianteId: o.catalogVariantId, ahorro, soloNuevos: o.newCustomersOnly, titulo: o.title, dias: o.voucherDays, termina: o.endsAt })
  }
  return { candidatas, notas }
}

/** La oferta que hoy le toca a cada producto. Solo lee. */
export async function ofertasParaCarritoEnTx(tx: Tx, companyId: string, variantes: readonly { id: string; price: Prisma.Decimal }[], persona: DatosDePersona, ahora = new Date()): Promise<OfertasDelCarrito> {
  const { candidatas, notas } = await candidatasParaCarritoEnTx(tx, companyId, variantes, persona, ahora)
  const aplicadas = elegirOfertas(candidatas)
  // Si el producto tiene otra oferta que sí aplica, la nota de la que no sobra.
  for (const v of aplicadas.keys()) notas.delete(v)
  return { aplicadas, notas }
}

export interface OfertaApartada extends OfertaAplicable {
  reservada: Awaited<ReturnType<typeof apartarCupoEnTx>>
  promotion: Awaited<ReturnType<typeof validarPromotionParaReclamoEnTx>> | null
}

/**
 * Aparta cupo y cuota de las ofertas elegidas. Las toma por id, siempre en el mismo orden, y vuelve a comprobar cada una CON su
 * candado puesto: la que ya no se pueda (se agotó, la persona la usó desde otra pestaña) se queda fuera, y el total que no
 * coincida con el que vio la persona detiene el pedido entero.
 */
export async function apartarOfertasDelCarritoEnTx(tx: Tx, companyId: string, elegidas: Map<string, OfertaAplicable>, persona: { customerId: string; locationId: string }, ahora = new Date()): Promise<OfertaApartada[]> {
  const apartadas: OfertaApartada[] = []
  for (const oferta of [...elegidas.values()].sort((a, b) => a.dealId.localeCompare(b.dealId))) {
    await tx.$queryRaw`SELECT "id" FROM "deals" WHERE "id" = ${oferta.dealId} AND "companyId" = ${companyId} FOR UPDATE`
    const o = await tx.deal.findFirst({ where: { id: oferta.dealId, companyId, ...condicionDeOfertaVisible(ahora, { id: persona.customerId }) } })
    if (!o || motivoNoReclamable(o, ahora) || (await motivoParaLaPersona(tx, companyId, o, persona, ahora))) continue
    const promotion = o.promotionId
      ? await validarPromotionParaReclamoEnTx(tx, companyId, o.promotionId, { ...persona, dealId: o.id, catalogVariantId: o.catalogVariantId, at: ahora })
      : null
    apartadas.push({ ...oferta, reservada: await apartarCupoEnTx(tx, companyId, o.id, ahora, false), promotion })
  }
  return apartadas
}

/** Escribe los reclamos del pedido del carrito. El primero es el de la atribución del pedido (`apartadas[0]`). */
export async function registrarOfertasDelCarritoEnTx(tx: Tx, companyId: string, d: { customerId: string; orderId: string; apartadas: readonly OfertaApartada[] }, ahora = new Date()): Promise<void> {
  for (const a of d.apartadas) {
    try {
      await registrarReclamoEnTx(tx, companyId, { reservada: a.reservada, customerId: d.customerId, orderId: d.orderId, ahorro: a.ahorro, dias: a.dias, promotion: a.promotion }, ahora)
    } catch (e) {
      if (e instanceof OfertaError && e.codigo === 'YA_RECLAMADA') fallo('YA_RECLAMADA', 'Ya usaste una de las ofertas de tu carrito. Revisa tu pedido y vuelve a enviarlo.')
      throw e
    }
  }
}
