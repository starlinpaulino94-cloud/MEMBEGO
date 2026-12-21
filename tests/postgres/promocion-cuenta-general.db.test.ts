/**
 * UNA CUENTA GENERAL (sin empresa) ADQUIERE UNA PROMOCIÓN · contra PostgreSQL real.
 *
 * El defecto que cierra: adquirir exigía una ficha activa en la sesión. Quien se registró sin empresa veía las promociones en
 * el marketplace y al adquirir recibía «Inicia sesión como cliente», ya con la sesión iniciada.
 *
 * Fija también que quien SÍ tiene su negocio activo no se ve mudado a otro por reclamar una recompensa.
 */
import { test, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { registerHooks } from 'node:module'
import { pathToFileURL } from 'node:url'
import path from 'node:path'
import { prisma } from '../../src/lib/prisma'

type Sesion = { supabaseId: string; email: string; metadata: Record<string, string> }
const global_ = globalThis as unknown as {
  __sesionDePrueba?: Sesion
  __cambiosDeContexto: { supabaseId: string; clienteId: string; companyId: string }[]
}
const falso = pathToFileURL(path.resolve('tests/support/elegir-plan-stub.mjs')).href
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === '@/lib/auth' || specifier === '@/lib/supabase/admin' || specifier === 'next/headers') return { url: falso, shortCircuit: true }
    return next(specifier, context)
  },
})

const sufijo = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
beforeEach(() => {
  global_.__cambiosDeContexto = []
})
after(async () => {
  await prisma.$disconnect()
})

async function empresaConPromo(etiqueta: string, tipo: 'restaurante' | 'carwash', precio = 0) {
  const c = await prisma.company.create({
    data: {
      name: `General ${etiqueta} ${sufijo}`,
      slug: `general-${etiqueta}-${sufijo}`,
      type: tipo,
      ciudad: 'Santo Domingo',
      isPublished: true,
    },
    select: { id: true },
  })
  const promo = await prisma.promocion.create({
    data: {
      companyId: c.id,
      tipo: 'descuento',
      titulo: `Regalo ${etiqueta}`,
      descripcion: 'Promoción de prueba',
      activo: true,
      visibilidad: 'publica',
      precio,
      usosPorCompra: 1,
      esComprable: true,
      vigenciaDesde: new Date(Date.now() - 24 * 60 * 60 * 1000),
      vigenciaHasta: new Date(Date.now() + 24 * 60 * 60 * 1000),
    },
    select: { id: true },
  })
  return { companyId: c.id, promocionId: promo.id }
}

/** Cuenta recién creada SIN empresa: hay sesión y usuario, ninguna ficha. */
async function cuentaGeneral(etiqueta: string) {
  const supabaseId = randomUUID()
  const email = `${etiqueta}-${sufijo}@prueba.test`
  const u = await prisma.user.create({ data: { supabaseId, email, name: 'Cuenta general', role: 'CLIENTE' } })
  global_.__sesionDePrueba = { supabaseId, email, metadata: { role: 'CLIENTE', dbUserId: u.id } }
  return { supabaseId, email, dbUserId: u.id }
}

async function adquirir(promocionId: string) {
  const { solicitarCompraPromocion } = await import('../../src/modules/promociones/compraActions')
  const datos = new FormData()
  datos.set('promocionId', promocionId)
  return solicitarCompraPromocion({}, datos)
}

const misCompras = (supabaseId: string) =>
  prisma.productoCompra.findMany({
    where: { cliente: { supabaseId } },
    select: { id: true, clienteId: true, companyId: true, estado: true, qrTokens: { where: { activo: true } } },
  })

test('cuenta general: adquiere una promoción gratuita y obtiene su QR', async () => {
  const e = await empresaConPromo('rest1', 'restaurante')
  const p = await cuentaGeneral('general1')

  const r = await adquirir(e.promocionId)

  assert.equal(r.error, undefined)
  assert.equal(r.activada, true)
  const [compra, ...resto] = await misCompras(p.supabaseId)
  assert.equal(resto.length, 0)
  assert.equal(compra.id, r.compraId)
  assert.equal(compra.estado, 'ACTIVA')
  assert.equal(compra.qrTokens.length, 1)
  // Sin negocio propio todavía, la sesión pasa al de su primera recompensa: así puede verla, pagarla y usarla.
  assert.deepEqual(
    global_.__cambiosDeContexto.map((c) => [c.supabaseId, c.clienteId, c.companyId]),
    [[p.supabaseId, compra.clienteId, e.companyId]]
  )
})

test('cuenta general en un carwash: primero el vehículo, sin crear nada; con él, la adquiere', async () => {
  const e = await empresaConPromo('wash2', 'carwash')
  const tipo = await prisma.tipoVehiculo.create({ data: { companyId: e.companyId, nombre: 'Sedán' } })
  const p = await cuentaGeneral('general2')

  const sinCarro = await adquirir(e.promocionId)
  assert.equal(sinCarro.requiereVehiculo, true)
  assert.equal(sinCarro.empresaId, e.companyId)
  assert.equal(await prisma.cliente.count({ where: { supabaseId: p.supabaseId } }), 0)

  const { agregarVehiculoCliente } = await import('../../src/modules/cliente/vehiculosActions')
  const carro = new FormData()
  carro.set('empresaId', e.companyId)
  carro.set('tipoVehiculoId', tipo.id)
  carro.set('placa', `C${Math.floor(100000 + Math.random() * 900000)}`)
  assert.equal((await agregarVehiculoCliente({}, carro)).success, true)

  const conCarro = await adquirir(e.promocionId)
  assert.equal(conCarro.error, undefined)
  assert.equal(conCarro.activada, true)
})

test('quien ya tiene su negocio activo no se muda por reclamar en otro', async () => {
  const [casa, otra] = [await empresaConPromo('casa3', 'restaurante'), await empresaConPromo('otra3', 'restaurante')]
  const p = await cuentaGeneral('conCasa')
  const ficha = await prisma.cliente.create({
    data: { companyId: casa.companyId, supabaseId: p.supabaseId, nombre: 'Persona', email: p.email },
  })
  global_.__sesionDePrueba!.metadata = {
    role: 'CLIENTE',
    dbUserId: p.dbUserId,
    clienteId: ficha.id,
    companyId: casa.companyId,
  }

  const r = await adquirir(otra.promocionId)

  assert.equal(r.activada, true)
  assert.equal(global_.__cambiosDeContexto.length, 0)
})

test('sin sesión de cliente no se adquiere nada', async () => {
  const e = await empresaConPromo('rest4', 'restaurante')
  global_.__sesionDePrueba = undefined
  const r = await adquirir(e.promocionId)
  assert.match(r.error ?? '', /Inicia sesión/)
})
