import type { Tx } from '@/lib/tenant'
import { apartarOfertasDelCarritoEnTx, ofertasParaCarritoEnTx, registrarOfertasDelCarritoEnTx, type OfertaApartada } from '@/modules/deals/carrito'
import { normalizarCapacidades } from '@/modules/catalog/domain'
import { disponibilidadDeKitsEnTx } from '@/modules/inventory/kits-queries'
import { PedidoError } from '@/modules/orders/errores'
import { MAX_PEDIDOS_ABIERTOS_POR_CLIENTE } from '@/modules/orders/domain'
import { contarPedidosAbiertosEnTx, crearPedidoEnTx, type ContextoPedido } from '@/modules/orders/service'
import {
  CANALES_DE_CHECKOUT,
  MAX_CANTIDAD_POR_LINEA,
  MAX_LINEAS_CARRITO,
  esMetodoCheckout,
  metodoDePedidoDelCheckout,
  notaDelPedido,
  type LineaDeCarrito,
} from './domain'

/**
 * MARKETPLACE CHECKOUT · el servicio (Fase 8).
 *
 * Dos cosas, las dos dentro de la `tx` de quien llama (`conEmpresa`):
 *
 *  1. `resumenDelCarritoEnTx` — LEE el carrito de un negocio con lo que vale HOY: nombre, precio, si todavía
 *     se vende por el marketplace y, si ya se sabe la sucursal, cuántas existencias quedan allí. No cambia
 *     nada: es lo que se enseña mientras la persona arma su carrito y lo que revisa antes de pagar.
 *  2. `crearPedidoDelCarritoEnTx` — convierte el carrito en UN pedido Membego del negocio. En una sola
 *     transacción: valida, aparta las existencias de la sucursal elegida (todo o nada), toma los precios del
 *     catálogo y registra el pedido esperando a la empresa. Es `crearPedidoEnTx` de F3 con varios renglones;
 *     no hay otro camino para crear un pedido de la vitrina.
 *
 * OFERTAS (tarjeta 1.8). Las dos funciones aplican la mejor oferta vigente de cada producto (`deals/carrito.ts`), a UNA unidad:
 * lo que se enseña y lo que se cobra salen de la misma pregunta. Si al crear el pedido el total ya no es el que la persona vio,
 * no se crea nada.
 *
 * LO QUE ESTO NO HACE: no cobra. El pedido nace «esperando a la empresa» como todos los de la vitrina; el pago
 * es al recoger o por transferencia que el negocio verifica (ver `docs/IMPLEMENTATION_STATUS.md`, F8). No hay
 * pasarela de tarjeta en línea. No aparta existencias mientras la persona navega: las aparta al pagar, de
 * golpe, sin carrera.
 */

export interface RenglonResumido {
  varianteId: string
  /** «Producto · Variante», o solo el producto si tiene una sola variante. */
  nombre: string
  precio: string
  cantidad: number
  /** `precio × cantidad` menos la oferta, si la hay. */
  subtotal: string
  /** La oferta aplicada a UNA unidad de este renglón. */
  oferta: { titulo: string; ahorro: string; dias: number } | null
  /** Por qué la oferta anunciada no se le aplica a esta persona (ya la usó, es solo para nuevos…). */
  notaOferta: string | null
  /** Existencias disponibles en la sucursal pedida; `null` si el producto no las controla o no se pidió sucursal. */
  existencias: number | null
  /** Por qué este renglón no se puede pagar así, o `null` si sí. */
  problema: string | null
}

/** Lo que se enseña a cualquiera: el renglón SIN el número exacto de existencias (eso es del negocio). */
export type RenglonPublico = Omit<RenglonResumido, 'existencias'>

export interface ResumenDeCarrito {
  moneda: string
  renglones: RenglonResumido[]
  /** Suma de los renglones SIN problema. */
  total: string
  /** Hay al menos un renglón y ninguno tiene problema: se puede pagar. */
  comprable: boolean
}

export interface ResumenPublico extends Omit<ResumenDeCarrito, 'renglones'> {
  renglones: RenglonPublico[]
}

const NO_DISPONIBLE = 'Ya no está disponible.'

/**
 * Lo que se enseña a quien lo pide:
 *  · NUNCA el campo `existencias`;
 *  · lo que no se puede comprar (borrador, pausado, solo caja, de Supply, que ya no existe) sale sin su nombre ni su
 *    precio actual: un `varianteId` conocido no debe servir para leer el precio de algo que ya no es público;
 *  · el «solo quedan N» exacto únicamente con sesión de cliente (hace falta para corregir la cantidad al pagar); sin
 *    sesión se dice «no hay suficientes», que no revela cuántas existencias tiene el negocio en cada sucursal.
 */
export function aResumenPublico(r: ResumenDeCarrito, opciones: { conSesionDeCliente?: boolean } = {}): ResumenPublico {
  return {
    ...r,
    renglones: r.renglones.map(({ existencias: _e, ...resto }) => {
      void _e
      if (resto.problema === NO_DISPONIBLE) return { ...resto, nombre: 'Producto no disponible', precio: '0.00', subtotal: '0.00', oferta: null, notaOferta: null }
      if (!opciones.conSesionDeCliente && resto.problema !== null && resto.problema.startsWith('Solo quedan')) return { ...resto, problema: 'No hay suficientes en esta sucursal.' }
      return resto
    }),
  }
}

const dos = (n: number) => (Math.round((n + Number.EPSILON) * 100) / 100).toFixed(2)

export async function resumenDelCarritoEnTx(
  tx: Tx,
  companyId: string,
  lineas: readonly LineaDeCarrito[],
  sucursalId: string | null,
  /** Para enseñar las ofertas: quién pregunta (`customerId` `null` = visitante). Sin esto, precios de catálogo. */
  ofertas?: { customerId: string | null; ahora?: Date }
): Promise<ResumenDeCarrito> {
  const pedidas = lineas.slice(0, MAX_LINEAS_CARRITO)
  const variantes = await tx.catalogVariant.findMany({
    where: { companyId, id: { in: pedidas.map((l) => l.varianteId) } },
    select: {
      id: true,
      name: true,
      price: true,
      status: true,
      item: { select: { name: true, type: true, status: true, source: true, capabilities: true, currency: true, variants: { select: { id: true }, where: { status: { not: 'DISCONTINUED' } } } } },
      inventoryLevels: sucursalId ? { where: { locationId: sucursalId }, select: { onHand: true, reserved: true } } : false,
    },
  })
  const porId = new Map(variantes.map((v) => [v.id, v]))
  // INV-5d: un KIT no tiene existencias propias: lo que alcanza es lo que dan sus componentes en la sucursal.
  const kits = sucursalId
    ? await disponibilidadDeKitsEnTx(tx, companyId, variantes.filter((v) => !normalizarCapacidades(v.item.type, v.item.capabilities).trackInventory).map((v) => v.id), sucursalId)
    : new Map<string, { kits: number }>()
  let moneda: string | null = null
  const renglones: RenglonResumido[] = pedidas.map((l) => {
    const v = porId.get(l.varianteId)
    if (!v) return { varianteId: l.varianteId, nombre: 'Producto que ya no existe', precio: '0.00', cantidad: l.cantidad, subtotal: '0.00', oferta: null, notaOferta: null, existencias: null, problema: NO_DISPONIBLE }
    // Un pedido es de UNA moneda: el primer producto fija cuál, y los que vengan en otra no se pueden pagar juntos.
    if (moneda === null) moneda = v.item.currency
    const otraMoneda = v.item.currency !== moneda
    const caps = normalizarCapacidades(v.item.type, v.item.capabilities)
    const nombre = v.item.variants.length > 1 ? `${v.item.name} · ${v.name}` : v.item.name
    const precio = Number(v.price.toFixed(2))
    const nivel = Array.isArray(v.inventoryLevels) ? v.inventoryLevels[0] : undefined
    const existencias = caps.trackInventory && sucursalId ? Math.max(0, (nivel?.onHand ?? 0) - (nivel?.reserved ?? 0)) : (kits.get(v.id)?.kits ?? null)
    let problema: string | null = null
    if (v.item.status !== 'ACTIVE' || v.status !== 'ACTIVE' || v.item.source !== 'MERCHANT' || !caps.availableMarketplace) problema = NO_DISPONIBLE
    else if (otraMoneda) problema = `Este producto es en ${v.item.currency} y no se puede pagar junto con los demás (${moneda}).`
    else if (existencias !== null && existencias <= 0) problema = 'Agotado en esta sucursal.'
    else if (existencias !== null && l.cantidad > existencias) problema = `Solo quedan ${existencias} en esta sucursal.`
    return { varianteId: v.id, nombre, precio: dos(precio), cantidad: l.cantidad, subtotal: dos(precio * l.cantidad), oferta: null, notaOferta: null, existencias, problema }
  })
  if (ofertas) {
    // Solo sobre lo que sí se puede pedir: la oferta de un producto agotado no cuenta.
    const sanos = new Set(renglones.filter((r) => r.problema === null).map((r) => r.varianteId))
    const { aplicadas, notas } = await ofertasParaCarritoEnTx(tx, companyId, variantes.filter((v) => sanos.has(v.id)), { customerId: ofertas.customerId, locationId: sucursalId }, ofertas.ahora)
    const yaAplicada = new Set<string>()
    for (const r of renglones) {
      if (!sanos.has(r.varianteId) || yaAplicada.has(r.varianteId)) continue
      yaAplicada.add(r.varianteId)
      r.notaOferta = notas.get(r.varianteId) ?? null
      const o = aplicadas.get(r.varianteId)
      if (!o) continue
      r.oferta = { titulo: o.titulo, ahorro: o.ahorro.toFixed(2), dias: o.dias }
      r.subtotal = dos(Number(r.subtotal) - Number(r.oferta.ahorro))
    }
  }
  const total = renglones.reduce((t, r) => (r.problema === null ? t + Number(r.subtotal) : t), 0)
  return { moneda: moneda ?? 'DOP', renglones, total: dos(total), comprable: renglones.length > 0 && renglones.every((r) => r.problema === null) }
}

export interface PrecioParaLaPersona {
  /** Precio de UNA unidad con su oferta, o el de catálogo si no le toca ninguna. */
  precio: string
  oferta: { ahorro: string } | null
  notaOferta: string | null
}

/**
 * Lo que cada producto le cuesta HOY a una persona: es el mismo resumen del carrito, un producto cada vez. La ficha de la app lo
 * usa para no anunciar una oferta que el carrito no le va a aplicar.
 */
export async function preciosParaLaPersonaEnTx(tx: Tx, companyId: string, varianteIds: readonly string[], customerId: string | null): Promise<Record<string, PrecioParaLaPersona>> {
  const precios: Record<string, PrecioParaLaPersona> = {}
  for (const varianteId of varianteIds.slice(0, MAX_LINEAS_CARRITO)) {
    const [r] = (await resumenDelCarritoEnTx(tx, companyId, [{ varianteId, cantidad: 1 }], null, { customerId })).renglones
    if (!r || r.problema !== null) continue
    precios[varianteId] = { precio: r.subtotal, oferta: r.oferta ? { ahorro: r.oferta.ahorro } : null, notaOferta: r.notaOferta }
  }
  return precios
}

/**
 * Lo mismo para MUCHOS productos de un negocio a la vez (las tarjetas del Inicio): una sola lectura del carrito por tanda, con una
 * unidad de cada uno. Cada precio es el que la persona vería al agregar solo ese producto.
 */
export async function preciosDeVariasEnTx(tx: Tx, companyId: string, varianteIds: readonly string[], customerId: string | null): Promise<Record<string, PrecioParaLaPersona>> {
  const precios: Record<string, PrecioParaLaPersona> = {}
  for (let i = 0; i < varianteIds.length; i += MAX_LINEAS_CARRITO) {
    const tanda = varianteIds.slice(i, i + MAX_LINEAS_CARRITO).map((varianteId) => ({ varianteId, cantidad: 1 }))
    for (const r of (await resumenDelCarritoEnTx(tx, companyId, tanda, null, { customerId })).renglones) {
      if (r.problema === null) precios[r.varianteId] = { precio: r.subtotal, oferta: r.oferta ? { ahorro: r.oferta.ahorro } : null, notaOferta: r.notaOferta }
    }
  }
  return precios
}

export interface EntradaDeCheckout {
  customerId: string
  locationId: string
  lineas: readonly LineaDeCarrito[]
  metodo: unknown
  notas?: unknown
  canal?: unknown
  /** Identifica ESTE envío del formulario: reenviarlo devuelve el mismo pedido. */
  clave: string
  /** ¿El negocio tiene ofertas habilitadas? Lo decide quien llama, leyendo sus capacidades. */
  ofertas?: boolean
  /** El total que la persona tenía delante al confirmar. Si el pedido saldría por otro, no se crea. */
  montoVisto?: string
}

export interface ResultadoDeCheckout {
  pedidoId: string
  code: string
  total: string
  repetido: boolean
  /** Las ofertas que este pedido usó (vacío si es un reintento o no había). */
  ofertasUsadas: { dealId: string; ahorro: string }[]
}

/**
 * Lo que impediría el pedido y se sabe SIN crear nada: método, sucursal y que cada renglón se pueda comprar ahí. Solo lee.
 * Sirve para no afiliar a nadie (ficha, seguimiento, regalo de bienvenida) por un pedido que va a fallar; la última
 * palabra la sigue teniendo `crearPedidoDelCarritoEnTx` (existencias en carrera, tope de pedidos abiertos).
 */
export async function problemaDelPedidoEnTx(tx: Tx, companyId: string, e: { lineas: readonly LineaDeCarrito[]; locationId: string; metodo: unknown }): Promise<string | null> {
  if (!esMetodoCheckout(e.metodo)) return 'Elige cómo vas a pagar: al recoger o por transferencia.'
  const sucursal = await tx.sucursal.findFirst({ where: { id: e.locationId, companyId }, select: { nombre: true, activa: true } })
  if (!sucursal) return 'La sucursal no existe.'
  if (!sucursal.activa) return `La sucursal «${sucursal.nombre}» está desactivada.`
  const resumen = await resumenDelCarritoEnTx(tx, companyId, e.lineas, e.locationId)
  if (!resumen.comprable) return resumen.renglones.find((r) => r.problema)?.problema ?? 'Revisa tu carrito: algo cambió.'
  return null
}

/** Convierte el carrito de un negocio en UN pedido Membego, todo o nada. */
export async function crearPedidoDelCarritoEnTx(tx: Tx, companyId: string, e: EntradaDeCheckout, ctx: ContextoPedido, ahora = new Date()): Promise<ResultadoDeCheckout> {
  if (!esMetodoCheckout(e.metodo)) throw new PedidoError('METODO_INVALIDO', 'Elige cómo vas a pagar: al recoger o por transferencia.')
  if (!Array.isArray(e.lineas) || e.lineas.length === 0) throw new PedidoError('CARRITO_VACIO', 'Tu carrito está vacío.')
  if (e.lineas.length > MAX_LINEAS_CARRITO) throw new PedidoError('CARRITO_INVALIDO', `Un pedido admite como máximo ${MAX_LINEAS_CARRITO} productos distintos.`)
  for (const l of e.lineas) {
    if (typeof l.varianteId !== 'string' || l.varianteId === '' || !Number.isInteger(l.cantidad) || l.cantidad < 1 || l.cantidad > MAX_CANTIDAD_POR_LINEA) {
      throw new PedidoError('CARRITO_INVALIDO', `Cada producto lleva una cantidad entera entre 1 y ${MAX_CANTIDAD_POR_LINEA}.`)
    }
  }
  const canalCrudo = typeof e.canal === 'string' ? e.canal : ''
  const canal = (CANALES_DE_CHECKOUT as Record<string, 'MARKETPLACE_BROWSE' | 'MARKETPLACE_SEARCH' | 'DIRECT'>)[canalCrudo] ?? 'MARKETPLACE_BROWSE'

  const clave = `cli:${e.customerId}:${e.clave}`
  // Dos envíos a la vez de la misma persona se atienden uno detrás del otro: el segundo ya ve el pedido del primero.
  const cerrojo = `checkout:${companyId}:${e.customerId}`
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${cerrojo}))`
  // Freno contra quien aparta existencias con pedidos que nunca recoge. Reintentar el MISMO envío (misma clave) no cuenta.
  const yaCreado = await tx.membegoOrder.findFirst({ where: { companyId, idempotencyKey: clave }, select: { id: true } })
  if (!yaCreado && (await contarPedidosAbiertosEnTx(tx, companyId, e.customerId)) >= MAX_PEDIDOS_ABIERTOS_POR_CLIENTE) {
    throw new PedidoError('DEMASIADOS_PEDIDOS_ABIERTOS', `Ya tienes ${MAX_PEDIDOS_ABIERTOS_POR_CLIENTE} pedidos abiertos con esta empresa. Espera a que atiendan alguno o cancela uno para hacer otro.`)
  }
  // Las ofertas se apartan ANTES de crear el pedido (orden de candados: oferta → inventario). Un reintento no aparta nada.
  const apartadas: OfertaApartada[] = !yaCreado && e.ofertas ? await apartarOfertas(tx, companyId, e, ahora) : []
  const principal = apartadas[0]
  // La rebaja de cada oferta va a UNA unidad de su producto, y sale de lo que se acaba de apartar: nunca del navegador.
  const porAplicar = new Map(apartadas.map((a) => [a.varianteId, a.ahorro.toFixed(2)]))
  const conLaOferta = (linea: { varianteId: string; cantidad: number }) => {
    const descuento = porAplicar.get(linea.varianteId)
    porAplicar.delete(linea.varianteId)
    return descuento ? { ...linea, descuento } : linea
  }
  const r = await crearPedidoEnTx(
    tx,
    companyId,
    {
      customerId: e.customerId,
      locationId: e.locationId,
      origin: 'MARKETPLACE',
      // Del navegador solo vienen variante y cantidad: ni el precio ni la rebaja viajan.
      lineas: e.lineas.map((l) => conLaOferta({ varianteId: l.varianteId, cantidad: l.cantidad })),
      atribucion: principal ? { channel: 'PROMOTION_CLAIM', promotionId: principal.dealId } : { channel: canal },
      paymentMethod: metodoDePedidoDelCheckout(e.metodo),
      notas: notaDelPedido(e.metodo, e.notas),
      idempotencyKey: clave,
      ahora,
    },
    // Un descuento solo lo puede fijar el sistema, que aquí es quien acaba de comprobar y apartar la oferta.
    principal ? { ...ctx, actor: 'SISTEMA' } : ctx
  )
  if (!r.repetido) {
    // «El total que ve antes de confirmar es el que anunció la ficha»: si ya no (subió un precio, se agotó la oferta), no hay pedido.
    if (e.montoVisto !== undefined && e.montoVisto !== r.total) {
      throw new PedidoError('PRECIO_CAMBIO', 'El total de tu pedido cambió. Revísalo y vuelve a enviarlo.')
    }
    await registrarOfertasDelCarritoEnTx(tx, companyId, { customerId: e.customerId, orderId: r.pedidoId, apartadas }, ahora)
  }
  return { pedidoId: r.pedidoId, code: r.code, total: r.total, repetido: r.repetido, ofertasUsadas: r.repetido ? [] : apartadas.map((a) => ({ dealId: a.dealId, ahorro: a.ahorro.toFixed(2) })) }
}

/** Las ofertas que le tocan a este carrito, ya apartadas. */
async function apartarOfertas(tx: Tx, companyId: string, e: EntradaDeCheckout, ahora: Date): Promise<OfertaApartada[]> {
  const variantes = await tx.catalogVariant.findMany({
    where: { companyId, id: { in: e.lineas.map((l) => l.varianteId) }, status: 'ACTIVE', item: { status: 'ACTIVE', source: 'MERCHANT' } },
    select: { id: true, price: true },
  })
  const persona = { customerId: e.customerId, locationId: e.locationId }
  const { aplicadas } = await ofertasParaCarritoEnTx(tx, companyId, variantes, persona, ahora)
  return apartarOfertasDelCarritoEnTx(tx, companyId, aplicadas, persona, ahora)
}
