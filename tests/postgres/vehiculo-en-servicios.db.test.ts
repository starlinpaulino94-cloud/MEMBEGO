/**
 * VEHÍCULO SOLO EN SERVICIOS · contra PostgreSQL real (tarjeta 3.5).
 *
 * En un negocio que trabaja con vehículos, un SERVICIO obtenido por oferta o por carrito pide el mismo vehículo que una
 * promoción (placa y categoría). Un producto no lo pide nunca, y en un negocio sin vehículos no se pide nada.
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { prisma } from '../../src/lib/prisma'
import { conEmpresa } from '../../src/lib/tenant'
import { crearItemEnTx } from '../../src/modules/catalog/service'
import { faltaVehiculoParaServicio } from '../../src/modules/elegibilidad'

const sufijo = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
const f = { usuario: '', carwash: '', tienda: '', lavado: '', gorra: '', lavadoTienda: '' }
const aud = () => ({ actorId: f.usuario, ipAddress: '127.0.0.1', userAgent: 'test' })

const empresa = async (etiqueta: string, type: string) =>
  (await prisma.company.create({ data: { name: `${etiqueta} ${sufijo}`, slug: `${etiqueta}-${sufijo}`, type, isActive: true }, select: { id: true } })).id

async function variante(companyId: string, tipo: 'SERVICE' | 'PHYSICAL_PRODUCT', nombre: string) {
  const item = await conEmpresa(companyId, (tx) =>
    crearItemEnTx(tx, companyId, { name: `${nombre} ${sufijo}`, type: tipo, price: 500, sku: `${nombre}-${sufijo}` }, aud())
  )
  return (await prisma.catalogVariant.findFirstOrThrow({ where: { catalogItemId: item.id }, select: { id: true } })).id
}

async function persona(companyId: string) {
  const supabaseId = randomUUID()
  const email = `${supabaseId.slice(0, 8)}-${sufijo}@prueba.test`
  const c = await prisma.cliente.create({ data: { companyId, supabaseId, nombre: 'Ana', nombreBusqueda: 'ana', email }, select: { id: true } })
  return { supabaseId, id: c.id }
}

before(async () => {
  f.usuario = (await prisma.user.create({ data: { supabaseId: `sb-veh-${sufijo}`, email: `veh-${sufijo}@prueba.test`, name: 'Veh', role: 'SUPERADMIN' }, select: { id: true } })).id
  f.carwash = await empresa('lavadero', 'carwash')
  f.tienda = await empresa('salon', 'salon')
  f.lavado = await variante(f.carwash, 'SERVICE', 'Lavado')
  f.gorra = await variante(f.carwash, 'PHYSICAL_PRODUCT', 'Gorra')
  f.lavadoTienda = await variante(f.tienda, 'SERVICE', 'Corte')
})

after(async () => {
  await prisma.$disconnect()
})

const falta = (companyId: string, supabaseId: string, ...varianteIds: string[]) => faltaVehiculoParaServicio({ companyId, supabaseId, varianteIds })

test('un servicio pide el vehículo; un producto no; un pedido mezclado sí', async () => {
  const ana = await persona(f.carwash)
  assert.equal(await falta(f.carwash, ana.supabaseId, f.lavado), true)
  assert.equal(await falta(f.carwash, ana.supabaseId, f.gorra), false)
  assert.equal(await falta(f.carwash, ana.supabaseId, f.gorra, f.lavado), true)
  // Quien todavía no tiene ficha en el negocio tampoco tiene vehículo allí.
  assert.equal(await falta(f.carwash, randomUUID(), f.lavado), true)
})

test('con placa y categoría ya no se pide; con uno a medias, sí', async () => {
  const beto = await persona(f.carwash)
  const tipo = await prisma.tipoVehiculo.create({ data: { companyId: f.carwash, nombre: 'Sedán' }, select: { id: true } })
  const vehiculo = await prisma.vehiculo.create({
    data: { clienteId: beto.id, tipoVehiculoId: tipo.id, marca: 'Toyota', modelo: 'Corolla', anio: 2020, color: 'Gris' },
    select: { id: true },
  })
  assert.equal(await falta(f.carwash, beto.supabaseId, f.lavado), true, 'sin placa todavía falta')
  const placa = `A${Math.floor(100000 + Math.random() * 900000)}`
  await prisma.vehiculo.update({ where: { id: vehiculo.id }, data: { placa, placaNormalizada: placa } })
  assert.equal(await falta(f.carwash, beto.supabaseId, f.lavado), false)
})

test('un negocio que no trabaja con vehículos no pide nada', async () => {
  const cleo = await persona(f.tienda)
  assert.equal(await falta(f.tienda, cleo.supabaseId, f.lavadoTienda), false)
})

test('una variante de otro negocio no cuenta', async () => {
  const dani = await persona(f.carwash)
  assert.equal(await falta(f.carwash, dani.supabaseId, f.lavadoTienda), false)
})
