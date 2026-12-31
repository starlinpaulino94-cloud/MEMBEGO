/**
 * «OBTENER» UN PLAN, SEA DE LA EMPRESA QUE SEA · contra PostgreSQL real.
 *
 * El botón compra ESE plan sin sacar a la persona de la pantalla: crea su ficha si falta, en un carwash le pide el tipo de
 * vehículo con un toque (o reutiliza el suyo de otro carwash), deja la membresía pendiente y devuelve su id para abrir ahí
 * mismo la hoja de pago. La sesión pasa al negocio porque el pago con tarjeta solo acepta compras de la ficha activa.
 */
import { test, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { registerHooks } from 'node:module'
import { pathToFileURL } from 'node:url'
import path from 'node:path'
import { prisma } from '../../src/lib/prisma'

const global_ = globalThis as unknown as {
  __sesionDePrueba?: unknown
  __cambiosDeContexto: { supabaseId: string; clienteId: string; companyId: string }[]
}
const falso = pathToFileURL(path.resolve('tests/support/elegir-plan-stub.mjs')).href
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === '@/lib/auth' || specifier === '@/lib/supabase/admin' || specifier === 'next/navigation') {
      return { url: falso, shortCircuit: true }
    }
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

async function empresa(etiqueta: string, extra: { isPublished?: boolean } = {}) {
  const c = await prisma.company.create({
    data: {
      name: `Elegir ${etiqueta} ${sufijo}`,
      slug: `elegir-${etiqueta}-${sufijo}`,
      type: 'carwash',
      ciudad: 'Santo Domingo',
      isPublished: extra.isPublished ?? true,
    },
    select: { id: true },
  })
  const tipo = await prisma.tipoVehiculo.create({ data: { companyId: c.id, nombre: 'Sedán' }, select: { id: true } })
  const plan = await prisma.plan.create({
    data: { companyId: c.id, nombre: `Plan ${etiqueta}`, precio: 800, vigenciaDias: 30, lavadosIncluidos: 4 },
    select: { id: true },
  })
  return { companyId: c.id, tipoVehiculoId: tipo.id, planId: plan.id }
}
type Empresa = Awaited<ReturnType<typeof empresa>>

/** Persona con su ficha activa en `casa`. La sesión queda puesta como ella. */
async function persona(etiqueta: string, casa: Empresa) {
  const supabaseId = randomUUID()
  const email = `${etiqueta}-${sufijo}@prueba.test`
  await prisma.user.create({ data: { supabaseId, email, name: 'Persona de prueba', role: 'CLIENTE' } })
  const ficha = await prisma.cliente.create({
    data: { companyId: casa.companyId, supabaseId, nombre: 'Persona de prueba', email },
    select: { id: true },
  })
  global_.__sesionDePrueba = {
    supabaseId,
    email,
    metadata: { role: 'CLIENTE', clienteId: ficha.id, companyId: casa.companyId },
  }
  return { supabaseId, email, clienteId: ficha.id }
}

async function carroEn(p: { supabaseId: string; email: string }, e: Empresa) {
  const ficha = await prisma.cliente.upsert({
    where: { supabaseId_companyId: { supabaseId: p.supabaseId, companyId: e.companyId } },
    create: { companyId: e.companyId, supabaseId: p.supabaseId, nombre: 'Persona de prueba', email: p.email },
    update: {},
    select: { id: true },
  })
  const placa = `B${Math.floor(100000 + Math.random() * 900000)}`
  await prisma.vehiculo.create({
    data: {
      clienteId: ficha.id,
      tipoVehiculoId: e.tipoVehiculoId,
      marca: 'Sin marca',
      modelo: 'Sin modelo',
      anio: 2024,
      color: 'Sin color',
      placa,
      placaNormalizada: placa,
    },
  })
  return ficha.id
}

async function obtener(campos: Record<string, string>) {
  const { obtenerPlan } = await import('../../src/modules/membresia/compra-directa-actions')
  const datos = new FormData()
  for (const [k, v] of Object.entries(campos)) datos.set(k, v)
  return obtenerPlan({}, datos)
}

/** Ejecuta una acción y devuelve a dónde redirigió, o su estado si no redirigió. */
async function ejecutar(accion: 'continuarPagoEnSuEmpresa', campos: Record<string, string>) {
  const acciones = await import('../../src/modules/membresia/compra-directa-actions')
  const datos = new FormData()
  for (const [k, v] of Object.entries(campos)) datos.set(k, v)
  try {
    return { estado: await acciones[accion]({}, datos), redirigeA: null }
  } catch (e) {
    const redirigeA = (e as { redirigeA?: string }).redirigeA
    if (!redirigeA) throw e
    return { estado: null, redirigeA }
  }
}

const membresiasDe = (supabaseId: string) =>
  prisma.membership.findMany({
    where: { cliente: { supabaseId } },
    select: { id: true, companyId: true, clienteId: true, planId: true, estado: true },
  })

test('obtener un plan de otra empresa lo compra allí y devuelve la compra para pagarla ahí mismo', async () => {
  const [casa, otra] = [await empresa('casa1'), await empresa('otra1')]
  const ana = await persona('ana', casa)
  const enOtra = await carroEn(ana, otra)

  const r = await obtener({ planId: otra.planId })

  const [membresia, ...resto] = await membresiasDe(ana.supabaseId)
  assert.equal(resto.length, 0)
  assert.deepEqual(
    { companyId: membresia.companyId, clienteId: membresia.clienteId, planId: membresia.planId, estado: membresia.estado },
    { companyId: otra.companyId, clienteId: enOtra, planId: otra.planId, estado: 'PENDIENTE' }
  )
  assert.deepEqual(r, { membershipId: membresia.id })
  assert.deepEqual(
    global_.__cambiosDeContexto.map((c) => [c.supabaseId, c.clienteId, c.companyId]),
    [[ana.supabaseId, enOtra, otra.companyId]]
  )
})

test('carwash sin vehículo: pide el tipo con su precio sin crear nada; con un toque, compra', async () => {
  const [casa, otra] = [await empresa('casa2'), await empresa('otra2')]
  await prisma.planPrecioCategoria.create({
    data: { planId: otra.planId, tipoVehiculoId: otra.tipoVehiculoId, precio: 950 },
  })
  const ana = await persona('sinCarro', casa)

  const falta = await obtener({ planId: otra.planId })
  assert.deepEqual(falta.elegirVehiculo?.tipos.map((t) => t.id), [otra.tipoVehiculoId])
  assert.match(falta.elegirVehiculo?.tipos[0].precioTexto ?? '', /950/)
  assert.equal(falta.elegirVehiculo?.mio, null)
  assert.equal(global_.__cambiosDeContexto.length, 0)
  assert.equal(await prisma.cliente.count({ where: { supabaseId: ana.supabaseId } }), 1)

  const r = await obtener({ planId: otra.planId, tipoVehiculoId: otra.tipoVehiculoId })
  assert.ok(r.membershipId, r.error ?? 'no devolvió la compra')
  const carros = await prisma.vehiculo.findMany({ where: { cliente: { supabaseId: ana.supabaseId } } })
  assert.equal(carros.length, 1)
  assert.equal(carros[0].placa, null)
  const asociado = await prisma.membresiaVehiculo.findMany({ where: { membershipId: r.membershipId } })
  assert.deepEqual(asociado.map((a) => a.vehiculoId), [carros[0].id])
})

test('quien ya tiene carro en otro carwash lo reutiliza: solo elige el tipo, con su placa incluida', async () => {
  const [casa, otra] = [await empresa('casa6'), await empresa('otra6')]
  const ana = await persona('reusa', casa)
  await carroEn(ana, casa)

  const falta = await obtener({ planId: otra.planId })
  const mio = falta.elegirVehiculo?.mio
  assert.ok(mio)
  const original = await prisma.vehiculo.findUniqueOrThrow({ where: { id: mio.id } })

  const r = await obtener({ planId: otra.planId, tipoVehiculoId: otra.tipoVehiculoId, reusarVehiculoId: mio.id })
  assert.ok(r.membershipId, r.error ?? 'no devolvió la compra')

  const [copia] = await prisma.vehiculo.findMany({
    where: { cliente: { supabaseId: ana.supabaseId, companyId: otra.companyId } },
  })
  assert.equal(copia.placaNormalizada, original.placaNormalizada)
  assert.equal(copia.tipoVehiculoId, otra.tipoVehiculoId)
})

test('no se puede reutilizar el carro de otra persona ni un tipo de otra empresa', async () => {
  const [casa, otra] = [await empresa('casa7'), await empresa('otra7')]
  const duena = await persona('duena7', casa)
  await carroEn(duena, casa)
  const [deLaDuena] = await prisma.vehiculo.findMany({ where: { cliente: { supabaseId: duena.supabaseId } } })
  const intrusa = await persona('intrusa7', casa)

  const ajeno = await obtener({ planId: otra.planId, tipoVehiculoId: otra.tipoVehiculoId, reusarVehiculoId: deLaDuena.id })
  assert.match(ajeno.error ?? '', /vehículo/)
  const tipoAjeno = await obtener({ planId: otra.planId, tipoVehiculoId: casa.tipoVehiculoId })
  assert.ok(tipoAjeno.error)
  assert.equal((await membresiasDe(intrusa.supabaseId)).length, 0)
})

test('un plan de una empresa que no está publicada no se puede obtener', async () => {
  const casa = await empresa('casa3')
  const oculta = await empresa('oculta3', { isPublished: false })
  const ana = await persona('oculta', casa)
  await carroEn(ana, oculta)

  const r = await obtener({ planId: oculta.planId })

  assert.match(r.error ?? '', /no está disponible/)
  assert.equal((await membresiasDe(ana.supabaseId)).length, 0)
})

test('continuar un pago pendiente pasa la sesión al negocio de esa membresía', async () => {
  const [casa, otra] = [await empresa('casa4'), await empresa('otra4')]
  const ana = await persona('vuelve', casa)
  const enOtra = await carroEn(ana, otra)
  const membresia = await prisma.membership.create({
    data: { clienteId: enOtra, companyId: otra.companyId, planId: otra.planId, estado: 'PENDIENTE' },
    select: { id: true },
  })

  const r = await ejecutar('continuarPagoEnSuEmpresa', { membershipId: membresia.id })

  assert.equal(r.redirigeA, `/membresia/${membresia.id}`)
  assert.deepEqual(global_.__cambiosDeContexto.map((c) => c.clienteId), [enOtra])

  // El diseño nuevo pide volver al pago; cualquier otra cosa se ignora.
  const alPago = await ejecutar('continuarPagoEnSuEmpresa', { membershipId: membresia.id, pagar: '1' })
  assert.equal(alPago.redirigeA, `/membresia/${membresia.id}?pagar=1`)
  const raro = await ejecutar('continuarPagoEnSuEmpresa', { membershipId: membresia.id, pagar: '1&x=//otro.com' })
  assert.equal(raro.redirigeA, `/membresia/${membresia.id}`)
})

test('nadie entra a la ficha de otra persona', async () => {
  const [casa, otra] = [await empresa('casa5'), await empresa('otra5')]
  const duena = await persona('duena', casa)
  const fichaDuena = await carroEn(duena, otra)
  const membresia = await prisma.membership.create({
    data: { clienteId: fichaDuena, companyId: otra.companyId, planId: otra.planId, estado: 'PENDIENTE' },
    select: { id: true },
  })
  await persona('intrusa', casa)

  const r = await ejecutar('continuarPagoEnSuEmpresa', { membershipId: membresia.id })

  assert.match(r.estado?.error ?? '', /No encontramos/)
  assert.equal(global_.__cambiosDeContexto.length, 0)
})

test('la hoja de pago se abre por persona: aunque la sesión no haya cambiado de negocio, y nunca para otra', async () => {
  const [casa, otra] = [await empresa('casa8'), await empresa('otra8')]
  const ana = await persona('hoja', casa)
  const enOtra = await carroEn(ana, otra)
  const membresia = await prisma.membership.create({
    data: { clienteId: enOtra, companyId: otra.companyId, planId: otra.planId, estado: 'PENDIENTE' },
    select: { id: true },
  })
  const { cargarPagoEnHoja } = await import('../../src/modules/membresia/pagoEnHoja')

  const suya = await cargarPagoEnHoja(membresia.id)
  assert.ok(suya.ok, suya.ok ? '' : suya.error)
  assert.equal(suya.datos.tarjetaDisponible, false)

  await persona('mirona', casa)
  const ajena = await cargarPagoEnHoja(membresia.id)
  assert.equal(ajena.ok, false)
})
