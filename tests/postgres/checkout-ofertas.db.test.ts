import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { prisma } from '../../src/lib/prisma'
import { conEmpresa } from '../../src/lib/tenant'
import { cambiarEstadoItemEnTx, crearItemEnTx } from '../../src/modules/catalog/service'
import { actualizarConfigEnTx } from '../../src/modules/billing/service'
import { recibirEnTx } from '../../src/modules/inventory/service'
import { PedidoError } from '../../src/modules/orders/errores'
import { aceptarPedidoEnTx, cancelarPedidoEnTx, completarPorQrEnTx, marcarListoEnTx, reembolsarPedidoEnTx, type ContextoPedido } from '../../src/modules/orders/service'
import { barridoPedidos } from '../../src/modules/orders/barrido'
import { crearOfertaEnTx, pausarOfertaEnTx, publicarOfertaEnTx, reclamarOfertaEnTx } from '../../src/modules/deals/service'
import { barridoDeOfertas } from '../../src/modules/deals/barrido'
import { ofertasPublicas } from '../../src/modules/deals/publico'
import type { EntradaDeOferta } from '../../src/modules/deals/domain'
import { crearPedidoDelCarritoEnTx, preciosParaLaPersonaEnTx, resumenDelCarritoEnTx } from '../../src/modules/checkout/service'
import type { LineaDeCarrito } from '../../src/modules/checkout/domain'

/**
 * TARJETA 1.8 · UN SOLO PRECIO, contra PostgreSQL de verdad.
 *
 *  · la ficha, el carrito y el pedido de un producto con oferta dicen el mismo precio;
 *  · una oferta agotada, vencida, pausada o ya usada deja de aplicarse (y si cambia mientras se paga, no hay pedido);
 *  · un carrito con dos ofertas lleva dos reclamos, y cancelar, vencer, canjear y reembolsar los mueven todos;
 *  · Membego cobra las cuotas de las ofertas y, con comisión porcentual, el porcentaje de lo demás.
 */

const sufijo = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
const slug = `uno-${sufijo}`
const f = { usuario: '', empresa: '', sucursal: '', gorra: '', lavado: '', pulido: '', taza: '' }
const slugDeItem: Record<string, string> = {}

type Transaccion = Parameters<Parameters<typeof conEmpresa>[1]>[0]
const en = <T>(fn: (tx: Transaccion) => Promise<T>) => conEmpresa(f.empresa, fn)
const aud = () => ({ actorId: f.usuario, ipAddress: '127.0.0.1', userAgent: 'test' })
const clienteCtx: ContextoPedido = { actor: 'CLIENTE', actorId: null }
const empresaCtx = (): ContextoPedido => ({ actor: 'EMPRESA', actorId: f.usuario })
const HORA = 3_600_000
const DIA = 24 * HORA

let n = 0
/** Una persona nueva por prueba: «una oferta por persona» y «solo nuevos» no pueden depender de lo que hizo otra. */
async function persona(): Promise<string> {
  const k = `${sufijo}-${++n}`
  return (await prisma.cliente.create({ data: { companyId: f.empresa, supabaseId: `sb-uno-${k}`, nombre: `Persona ${n}`, email: `uno-${k}@prueba.test` }, select: { id: true } })).id
}

async function producto(name: string, type: 'PHYSICAL_PRODUCT' | 'SERVICE', price: number): Promise<string> {
  const r = await en((tx) => crearItemEnTx(tx, f.empresa, { name: `${name} ${sufijo}`, type, price, sku: `UNO-${name}-${sufijo}`, capabilities: { availableMarketplace: true } }, aud()))
  await en((tx) => cambiarEstadoItemEnTx(tx, f.empresa, r.id, 'ACTIVE', aud()))
  const v = (await prisma.catalogVariant.findFirstOrThrow({ where: { catalogItemId: r.id }, select: { id: true, item: { select: { slug: true } } } }))
  slugDeItem[v.id] = v.item.slug
  return v.id
}

/** Crea y publica una oferta; al terminar la prueba se pausa para no contaminar la siguiente. */
const vivas: string[] = []
async function oferta(varianteId: string, extra: Partial<EntradaDeOferta> = {}): Promise<string> {
  const datos: EntradaDeOferta = { title: `Rebaja ${++n}`, catalogVariantId: varianteId, discountType: 'PERCENT', discountValue: 20, startsAt: new Date(Date.now() - HORA), endsAt: null, maxClaims: 10, budgetTotal: 1000, ...extra }
  const { id } = await en((tx) => crearOfertaEnTx(tx, f.empresa, datos, aud()))
  await en((tx) => publicarOfertaEnTx(tx, f.empresa, id, aud()))
  vivas.push(id)
  return id
}
async function apagarOfertas() {
  for (const id of vivas.splice(0)) await en((tx) => pausarOfertaEnTx(tx, f.empresa, id, 'fin de la prueba', aud())).catch(() => null)
}

const resumen = (lineas: LineaDeCarrito[], customerId: string | null) => en((tx) => resumenDelCarritoEnTx(tx, f.empresa, lineas, f.sucursal, { customerId }))
const pedir = (customerId: string, lineas: LineaDeCarrito[], montoVisto?: string, clave = `k-${sufijo}-${++n}`) =>
  en((tx) => crearPedidoDelCarritoEnTx(tx, f.empresa, { customerId, locationId: f.sucursal, lineas, metodo: 'AL_RECOGER', clave, ofertas: true, montoVisto }, clienteCtx))
const una = (varianteId: string, cantidad = 1): LineaDeCarrito => ({ varianteId, cantidad })

const pedidoDe = (id: string) => prisma.membegoOrder.findUniqueOrThrow({ where: { id }, include: { lines: true, attribution: true, dealClaims: true, commission: true } })
const ofertaDe = (id: string) => prisma.deal.findUniqueOrThrow({ where: { id } })

/** Aceptar → listo → canjear con el QR. */
async function entregar(pedidoId: string) {
  await en((tx) => aceptarPedidoEnTx(tx, f.empresa, pedidoId, empresaCtx()))
  await en((tx) => marcarListoEnTx(tx, f.empresa, pedidoId, empresaCtx()))
  const { qrToken } = await pedidoDe(pedidoId)
  await en((tx) => completarPorQrEnTx(tx, f.empresa, qrToken as string, empresaCtx()))
}

before(async () => {
  f.usuario = (await prisma.user.create({ data: { supabaseId: `sb-unou-${sufijo}`, email: `unou-${sufijo}@prueba.test`, name: 'Uno', role: 'SUPERADMIN' }, select: { id: true } })).id
  f.empresa = (await prisma.company.create({ data: { name: `Un precio ${sufijo}`, slug, type: 'retail', ciudad: 'Santo Domingo', isPublished: true, isActive: true, esDemo: false }, select: { id: true } })).id
  f.sucursal = (await prisma.sucursal.create({ data: { companyId: f.empresa, nombre: 'Principal', activa: true }, select: { id: true } })).id
  f.gorra = await producto('Gorra', 'PHYSICAL_PRODUCT', 500)
  f.taza = await producto('Taza', 'PHYSICAL_PRODUCT', 300)
  f.lavado = await producto('Lavado', 'SERVICE', 250)
  f.pulido = await producto('Pulido', 'SERVICE', 1000)
  await en((tx) => recibirEnTx(tx, f.empresa, { varianteId: f.gorra, sucursalId: f.sucursal, cantidad: 100, motivo: 'Stock de prueba' }, aud()))
  await en((tx) => recibirEnTx(tx, f.empresa, { varianteId: f.taza, sucursalId: f.sucursal, cantidad: 100, motivo: 'Stock de prueba' }, aud()))
})

after(async () => {
  await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SET LOCAL session_replication_role = replica')
    for (const tabla of ['deal_claims', 'deals', 'transactions', 'merchant_statements', 'merchant_commissions', 'merchant_ledger_entries', 'merchant_billing_configs', 'payment_evidences', 'customer_confirmations', 'order_attributions', 'membego_order_lines', 'membego_orders', 'inventory_movements', 'inventory_reservations', 'inventory_levels']) {
      await tx.$executeRawUnsafe(`DELETE FROM "${tabla}" WHERE "companyId" = '${f.empresa}'`)
    }
  })
  await prisma.catalogItem.deleteMany({ where: { companyId: f.empresa } })
})

test('1 · la ficha, el carrito y el pedido dicen el MISMO precio (oferta en una unidad)', async () => {
  const id = await oferta(f.gorra)
  const c = await persona()
  // La ficha pública anuncia 400; la de la app (con sesión) también.
  const anunciada = (await ofertasPublicas({ companySlug: slug })).find((o) => o.itemSlug === slugDeItem[f.gorra])
  assert.equal(anunciada?.precioAhora, '400.00', 'ficha pública')
  assert.equal((await en((tx) => preciosParaLaPersonaEnTx(tx, f.empresa, [f.gorra], c)))[f.gorra].precio, '400.00', 'ficha de la app')
  const r = await resumen([una(f.gorra)], c)
  assert.equal(r.total, '400.00', 'carrito')
  assert.deepEqual(r.renglones[0].oferta && { ahorro: r.renglones[0].oferta.ahorro }, { ahorro: '100.00' })
  assert.equal((await resumen([una(f.gorra)], null)).total, '400.00', 'quien mira sin cuenta ve lo anunciado')
  // Con tres unidades, la rebaja es en UNA.
  assert.equal((await resumen([una(f.gorra, 3)], c)).total, '1400.00')
  const p = await pedir(c, [una(f.gorra, 3)], '1400.00')
  const guardado = await pedidoDe(p.pedidoId)
  assert.equal(guardado.total.toFixed(2), '1400.00', 'pedido')
  assert.equal(guardado.discount.toFixed(2), '100.00')
  assert.equal(guardado.status, 'AWAITING_MERCHANT', 'sigue el camino normal: el negocio lo acepta')
  assert.equal(guardado.attribution?.channel, 'PROMOTION_CLAIM')
  assert.equal(guardado.attribution?.promotionId, id)
  assert.equal(guardado.dealClaims.length, 1)
  assert.equal(guardado.dealClaims[0].savings.toFixed(2), '100.00')
  const o = await ofertaDe(id)
  assert.equal(o.claimsActive, 1)
  assert.equal(o.budgetReserved.toFixed(2), '100.00')
  await apagarOfertas()
})

test('2 · una vez por persona: el siguiente carrito ya no la aplica, y lo dice', async () => {
  await oferta(f.gorra)
  const c = await persona()
  await pedir(c, [una(f.gorra)], '400.00')
  const r = await resumen([una(f.gorra)], c)
  assert.equal(r.total, '500.00')
  assert.equal(r.renglones[0].oferta, null)
  assert.match(r.renglones[0].notaOferta ?? '', /pedido pendiente/)
  assert.equal((await en((tx) => preciosParaLaPersonaEnTx(tx, f.empresa, [f.gorra], c)))[f.gorra].precio, '500.00', 'la ficha de la app tampoco la promete')
  const segundo = await pedir(c, [una(f.gorra)], '500.00')
  assert.equal((await pedidoDe(segundo.pedidoId)).dealClaims.length, 0)
  await apagarOfertas()
})

test('3 · una oferta agotada, pausada o vencida deja de aplicarse; si se agota mientras se paga, no hay pedido', async () => {
  const id = await oferta(f.gorra, { maxClaims: 1 })
  const primera = await persona()
  const tarde = await persona()
  assert.equal((await resumen([una(f.gorra)], tarde)).total, '400.00')
  await pedir(primera, [una(f.gorra)], '400.00')
  // Agotada.
  assert.equal((await resumen([una(f.gorra)], tarde)).total, '500.00')
  const antes = await prisma.membegoOrder.count({ where: { companyId: f.empresa } })
  await assert.rejects(pedir(tarde, [una(f.gorra)], '400.00'), (e) => e instanceof PedidoError && e.codigo === 'PRECIO_CAMBIO')
  assert.equal(await prisma.membegoOrder.count({ where: { companyId: f.empresa } }), antes, 'no queda pedido')
  assert.equal((await ofertaDe(id)).claimsActive, 1, 'ni cupo apartado de más')
  await apagarOfertas()
  // Pausada.
  assert.equal((await resumen([una(f.gorra)], tarde)).total, '500.00')
  // Vencida: la misma consulta, con la fecha de después.
  await oferta(f.gorra, { endsAt: new Date(Date.now() + DIA) })
  assert.equal((await resumen([una(f.gorra)], tarde)).total, '400.00')
  const despues = await en((tx) => resumenDelCarritoEnTx(tx, f.empresa, [una(f.gorra)], f.sucursal, { customerId: tarde, ahora: new Date(Date.now() + 2 * DIA) }))
  assert.equal(despues.total, '500.00')
  await apagarOfertas()
})

test('4 · si el precio de catálogo cambia entre ver y enviar, no se cobra otro total: se vuelve a enseñar', async () => {
  const c = await persona()
  await assert.rejects(pedir(c, [una(f.lavado)], '200.00'), (e) => e instanceof PedidoError && e.codigo === 'PRECIO_CAMBIO')
  assert.equal(await prisma.membegoOrder.count({ where: { customerId: c } }), 0)
})

test('5 · reenviar el MISMO formulario devuelve el mismo pedido y no usa otra vez la oferta, ni a la vez', async () => {
  const id = await oferta(f.gorra)
  const c = await persona()
  const clave = `doble-${sufijo}`
  const [a, b] = await Promise.all([pedir(c, [una(f.gorra)], '400.00', clave), pedir(c, [una(f.gorra)], '400.00', clave)])
  assert.equal(a.pedidoId, b.pedidoId)
  assert.equal((await pedir(c, [una(f.gorra)], '400.00', clave)).repetido, true)
  assert.equal((await ofertaDe(id)).claimsActive, 1)
  assert.equal(await prisma.membegoOrder.count({ where: { customerId: c } }), 1)
  await apagarOfertas()
})

test('6 · «solo clientes nuevos»: entra una por carrito, y a quien ya compró no se le aplica', async () => {
  await oferta(f.gorra, { newCustomersOnly: true })
  await oferta(f.taza, { newCustomersOnly: true, discountValue: 50 })
  const nueva = await persona()
  const r = await resumen([una(f.gorra), una(f.taza)], nueva)
  // Taza: 150 de ahorro; gorra: 100. Entra la que más ahorra.
  assert.equal(r.total, '650.00')
  const p = await pedir(nueva, [una(f.gorra), una(f.taza)], '650.00')
  assert.equal((await pedidoDe(p.pedidoId)).dealClaims.length, 1)
  const antigua = await persona()
  await entregar((await pedir(antigua, [una(f.lavado)], '250.00')).pedidoId)
  const s = await resumen([una(f.gorra)], antigua)
  assert.equal(s.total, '500.00')
  assert.match(s.renglones[0].notaOferta ?? '', /no han visitado/)
  await apagarOfertas()
})

test('7 · dos ofertas en un carrito: dos reclamos; cancelar libera los dos y la persona no dejó vencer nada', async () => {
  const a = await oferta(f.gorra)
  const b = await oferta(f.lavado)
  const c = await persona()
  const p = await pedir(c, [una(f.gorra), una(f.lavado)], '600.00')
  assert.equal((await pedidoDe(p.pedidoId)).dealClaims.length, 2)
  await en((tx) => cancelarPedidoEnTx(tx, f.empresa, p.pedidoId, { motivo: 'No hay', customerId: c }, clienteCtx))
  const guardado = await pedidoDe(p.pedidoId)
  assert.deepEqual(guardado.dealClaims.map((x) => x.status), ['CANCELLED', 'CANCELLED'])
  for (const id of [a, b]) {
    const o = await ofertaDe(id)
    assert.equal(o.claimsActive, 0)
    assert.equal(o.budgetReserved.toFixed(2), '0.00')
  }
  await apagarOfertas()
})

test('8 · el negocio no responde: el pedido se cancela y los reclamos quedan CANCELLED, no vencidos', async () => {
  await oferta(f.gorra)
  const c = await persona()
  const p = await pedir(c, [una(f.gorra)], '400.00')
  await barridoPedidos(new Date(Date.now() + 8 * DIA))
  const guardado = await pedidoDe(p.pedidoId)
  assert.equal(guardado.status, 'CANCELLED')
  assert.equal(guardado.dealClaims[0].status, 'CANCELLED')
  await apagarOfertas()
})

test('9 · el plazo del precio de oferta vence sin recogerlo: el barrido cancela el pedido entero', async () => {
  const id = await oferta(f.gorra, { voucherDays: 2 })
  await oferta(f.lavado)
  const c = await persona()
  const p = await pedir(c, [una(f.gorra), una(f.lavado)], '600.00')
  await en((tx) => aceptarPedidoEnTx(tx, f.empresa, p.pedidoId, empresaCtx()))
  await barridoDeOfertas(new Date(Date.now() + 3 * DIA))
  const guardado = await pedidoDe(p.pedidoId)
  assert.equal(guardado.status, 'CANCELLED')
  assert.equal(guardado.cancelReason, 'Pasó el plazo para recogerlo a precio de oferta.')
  assert.deepEqual(guardado.dealClaims.map((x) => x.status), ['EXPIRED', 'EXPIRED'])
  assert.equal((await ofertaDe(id)).claimsActive, 0)
  await apagarOfertas()
})

test('10 · canjear cobra las dos cuotas; con comisión porcentual, además el porcentaje de lo que no iba en oferta; reembolsar revierte todo', async () => {
  await en((tx) => actualizarConfigEnTx(tx, f.empresa, { feeModel: 'PERCENTAGE', percentageRate: '10.00' }, { actor: 'SUPERADMIN', actorId: f.usuario }))
  const a = await oferta(f.gorra)
  const b = await oferta(f.lavado)
  const c = await persona()
  // Gorra 400 + otra gorra 500 + lavado 200 + pulido 1000 = 2100. En oferta: 400 + 200; el resto: 1500.
  const p = await pedir(c, [una(f.gorra, 2), una(f.lavado), una(f.pulido)], '2100.00')
  await entregar(p.pedidoId)
  const guardado = await pedidoDe(p.pedidoId)
  assert.deepEqual(guardado.dealClaims.map((x) => x.status), ['REDEEMED', 'REDEEMED'])
  assert.equal(guardado.commission?.amount.toFixed(2), '350.00', '100 + 100 de las ofertas y el 10 % de 1500')
  assert.equal(guardado.commission?.dealId, guardado.attribution?.promotionId)
  for (const id of [a, b]) assert.equal((await ofertaDe(id)).budgetSpent.toFixed(2), '100.00')
  await en((tx) => reembolsarPedidoEnTx(tx, f.empresa, p.pedidoId, { motivo: 'Devuelto', devolverAlInventario: true }, empresaCtx()))
  const reembolsado = await pedidoDe(p.pedidoId)
  assert.deepEqual(reembolsado.dealClaims.map((x) => x.status), ['REFUNDED', 'REFUNDED'])
  assert.equal((await prisma.commission.findUniqueOrThrow({ where: { orderId: p.pedidoId } })).status, 'REVERSED')
  for (const id of [a, b]) assert.equal((await ofertaDe(id)).budgetSpent.toFixed(2), '0.00')
  await apagarOfertas()
})

test('11 · con comisión fija (CPA) un carrito mixto paga las cuotas de sus ofertas y nada más', async () => {
  await en((tx) => actualizarConfigEnTx(tx, f.empresa, { feeModel: 'CPA_FIXED' }, { actor: 'SUPERADMIN', actorId: f.usuario }))
  await oferta(f.gorra)
  const c = await persona()
  const p = await pedir(c, [una(f.gorra), una(f.pulido)], '1400.00')
  await entregar(p.pedidoId)
  assert.equal((await pedidoDe(p.pedidoId)).commission?.amount.toFixed(2), '100.00')
  await apagarOfertas()
})

test('12 · la base no deja colgar otra oferta de un cupón de «Obtener oferta», ni dos del mismo producto en un pedido', async () => {
  const a = await oferta(f.gorra)
  const otra = await oferta(f.gorra, { discountValue: 10 })
  const deLavado = await oferta(f.lavado)
  const c = await persona()
  const cupon = await en((tx) => reclamarOfertaEnTx(tx, f.empresa, { dealId: a, customerId: c, locationId: f.sucursal }))
  const carrito = await pedir(await persona(), [una(f.gorra)], '400.00')
  const colgar = (dealId: string, orderId: string) =>
    prisma.$executeRaw`INSERT INTO "deal_claims" ("id","companyId","dealId","customerId","orderId","fee","savings","expiresAt","updatedAt")
      SELECT ${`x-${sufijo}-${++n}`}, ${f.empresa}, ${dealId}, "customerId", "id", 100, 1, now() + interval '3 days', now() FROM "membego_orders" WHERE "id" = ${orderId}`
  await assert.rejects(colgar(deLavado, cupon.orderId), /deals_reclamo/)
  await assert.rejects(colgar(otra, carrito.pedidoId), /deals_reclamo/)
  await apagarOfertas()
})
