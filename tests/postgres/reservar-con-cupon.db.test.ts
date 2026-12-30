/**
 * RESERVAR UN SERVICIO CON SU OFERTA · contra PostgreSQL real.
 *
 * Quien ve RD$320 y reserva paga RD$320: la cita lleva el código del cupón. Volver atrás no gasta otra oferta, un cupón no sirve
 * para dos citas ni para otra persona, y un turno después de su vencimiento solo entra si la persona aceptó el precio normal.
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { registerHooks } from 'node:module'
import { pathToFileURL } from 'node:url'
import path from 'node:path'
import { prisma } from '../../src/lib/prisma'
import { conEmpresa } from '../../src/lib/tenant'
import { sumarDias, ymdEnTz } from '../../src/modules/citas/disponibilidad'

const global_ = globalThis as unknown as { __sesionDePrueba?: unknown; __cambiosDeContexto: unknown[] }
global_.__cambiosDeContexto = []
const falso = pathToFileURL(path.resolve('tests/support/elegir-plan-stub.mjs')).href
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === '@/lib/auth' || specifier === '@/lib/supabase/admin' || specifier === 'next/navigation') return { url: falso, shortCircuit: true }
    return next(specifier, context)
  },
})

const sufijo = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
const TZ = 'America/Santo_Domingo'
const HORA = 3_600_000
const ctx = () => ({ actorId: f.usuario, ipAddress: '127.0.0.1', userAgent: 'test' })
const f = { usuario: '', companyId: '', centro: '', norte: '', variante: '', oferta: '' }
const dia = (n: number) => sumarDias(ymdEnTz(new Date(), TZ), n)

before(async () => {
  const { crearItemEnTx, cambiarEstadoItemEnTx } = await import('../../src/modules/catalog/service')
  const { crearOfertaEnTx, publicarOfertaEnTx } = await import('../../src/modules/deals/service')
  f.usuario = (await prisma.user.create({ data: { supabaseId: `sb-cup-${sufijo}`, email: `cup-${sufijo}@prueba.test`, name: 'Cupones', role: 'SUPERADMIN' }, select: { id: true } })).id
  const c = await prisma.company.create({ data: { name: `Cupones ${sufijo}`, slug: `cupones-${sufijo}`, type: 'barberia', ciudad: 'Santo Domingo', zonaHoraria: TZ, isPublished: true }, select: { id: true } })
  f.companyId = c.id
  f.centro = (await prisma.sucursal.create({ data: { companyId: c.id, nombre: 'Centro' }, select: { id: true } })).id
  f.norte = (await prisma.sucursal.create({ data: { companyId: c.id, nombre: 'Norte' }, select: { id: true } })).id
  await prisma.agendaConfig.create({
    data: { companyId: c.id, activa: true, maxPorSlot: 5, horarios: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, [{ desde: '08:00', hasta: '18:00' }]])) },
  })
  const item = await conEmpresa(c.id, (tx) => crearItemEnTx(tx, c.id, { name: 'Corte', type: 'SERVICE', price: 400, sku: `CUP-${sufijo}` }, ctx()))
  await conEmpresa(c.id, (tx) => cambiarEstadoItemEnTx(tx, c.id, item.id, 'ACTIVE', ctx()))
  f.variante = (await prisma.catalogVariant.findFirstOrThrow({ where: { catalogItemId: item.id }, select: { id: true } })).id
  const d = await conEmpresa(c.id, (tx) =>
    crearOfertaEnTx(tx, c.id, { title: 'Corte con 20 %', catalogVariantId: f.variante, discountType: 'PERCENT', discountValue: 20, startsAt: new Date(Date.now() - HORA), endsAt: null, voucherDays: 3, maxClaims: 10, budgetTotal: 1000 }, ctx())
  )
  await conEmpresa(c.id, (tx) => publicarOfertaEnTx(tx, c.id, d.id, ctx()))
  f.oferta = d.id
})

after(async () => {
  await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SET LOCAL session_replication_role = replica')
    for (const tabla of ['deal_claims', 'deals', 'merchant_statements', 'merchant_commissions', 'merchant_ledger_entries', 'merchant_billing_configs', 'payment_evidences', 'customer_confirmations', 'order_attributions', 'membego_order_lines', 'membego_orders']) {
      await tx.$executeRawUnsafe(`DELETE FROM "${tabla}" WHERE "companyId" = '${f.companyId}'`)
    }
  })
  await prisma.catalogItem.deleteMany({ where: { companyId: f.companyId } })
  await prisma.$disconnect()
})

/** Una persona con ficha en el negocio; la sesión queda puesta como ella. */
async function persona(nombre: string) {
  const supabaseId = randomUUID()
  const email = `${nombre}-${sufijo}@prueba.test`
  await prisma.user.create({ data: { supabaseId, email, name: nombre, role: 'CLIENTE' } })
  const clienteId = (await prisma.cliente.create({ data: { companyId: f.companyId, supabaseId, nombre, email }, select: { id: true } })).id
  global_.__sesionDePrueba = { supabaseId, email, metadata: { role: 'CLIENTE', clienteId, companyId: f.companyId } }
  return { supabaseId, clienteId }
}

async function obtener(clienteId: string) {
  const { reclamarOfertaEnTx } = await import('../../src/modules/deals/service')
  return conEmpresa(f.companyId, (tx) => reclamarOfertaEnTx(tx, f.companyId, { dealId: f.oferta, customerId: clienteId, locationId: f.centro }))
}
const vivos = async (supabaseId: string, filtro: { varianteIds: string[] } | { pedidoId: string } = { varianteIds: [f.variante] }) =>
  (await import('../../src/modules/deals/cupon-reserva')).cuponesVivos(f.companyId, supabaseId, filtro)

async function reservar(campos: Record<string, string>) {
  const { reservarCita } = await import('../../src/modules/citas/actions')
  const datos = new FormData()
  for (const [k, v] of Object.entries({ empresaId: f.companyId, sucursalId: f.centro, servicio: 'Corte', hora: '10:00', ...campos })) datos.set(k, v)
  return reservarCita({}, datos)
}
const citasDe = (clienteId: string) => prisma.cita.findMany({ where: { clienteId }, select: { id: true, servicio: true, sucursalId: true, estado: true }, orderBy: { inicio: 'asc' } })

test('el cupón obtenido se encuentra al volver, con su precio, y solo lo ve su dueño', async () => {
  const ana = await persona('ana')
  assert.deepEqual(await vivos(ana.supabaseId), [], 'sin obtenerla no hay cupón')
  const r = await obtener(ana.clienteId)
  const [cupon, ...otros] = await vivos(ana.supabaseId)
  assert.equal(otros.length, 0)
  assert.deepEqual(
    { pedidoId: cupon.pedidoId, code: cupon.code, dealId: cupon.dealId, precio: cupon.precio, precioAntes: cupon.precioAntes, sucursalId: cupon.sucursalId },
    { pedidoId: r.orderId, code: r.orderCode, dealId: f.oferta, precio: '320.00', precioAntes: '400.00', sucursalId: f.centro }
  )
  await assert.rejects(() => obtener(ana.clienteId), 'la oferta se obtiene una sola vez')
  assert.equal((await prisma.dealClaim.count({ where: { customerId: ana.clienteId } })), 1)

  const luis = await persona('luis')
  assert.deepEqual(await vivos(luis.supabaseId, { pedidoId: r.orderId }), [], 'el cupón de otra persona no existe para él')
  assert.match((await reservar({ fecha: dia(1), cuponId: r.orderId })).error ?? '', /ya se usó o venció/)
  assert.deepEqual(await citasDe(luis.clienteId), [])
})

test('la cita lleva el código, va a la sucursal del cupón y no se repite; cancelada, el cupón vuelve a servir', async () => {
  const p = await persona('marta')
  const r = await obtener(p.clienteId)
  assert.deepEqual((await reservar({ fecha: dia(1), cuponId: r.orderId, sucursalId: f.norte })).error, undefined)
  const [cita] = await citasDe(p.clienteId)
  assert.equal(cita.servicio, `Corte. Cupón ${r.orderCode}`)
  assert.equal(cita.sucursalId, f.centro, 'se atiende donde se canjea')

  assert.match((await reservar({ fecha: dia(2), cuponId: r.orderId })).error ?? '', /Ya tienes una cita con este cupón/)
  assert.equal((await citasDe(p.clienteId)).length, 1)

  await prisma.cita.update({ where: { id: cita.id }, data: { estado: 'CANCELADA' } })
  assert.equal((await reservar({ fecha: dia(2), cuponId: r.orderId })).error, undefined)
  assert.equal((await prisma.dealClaim.count({ where: { customerId: p.clienteId } })), 1, 'sigue siendo el mismo cupón')
})

test('un turno después de que vence el cupón se rechaza, y entra sin él cuando la persona aceptó el precio normal', async () => {
  const p = await persona('rosa')
  const r = await obtener(p.clienteId)
  assert.match((await reservar({ fecha: dia(5), cuponId: r.orderId })).error ?? '', /vence antes de esa cita/)
  assert.deepEqual(await citasDe(p.clienteId), [])
  assert.equal((await reservar({ fecha: dia(5), cuponId: r.orderId, sinCupon: '1' })).error, undefined)
  assert.equal((await citasDe(p.clienteId))[0].servicio, 'Corte', 'sin el código: el negocio cobra el precio normal')
  assert.equal((await vivos(p.supabaseId)).length, 1, 'el cupón no se gastó')
})
