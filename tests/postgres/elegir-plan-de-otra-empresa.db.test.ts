/**
 * «ELEGIR ESTE PLAN» DE UNA EMPRESA QUE NO ES LA ACTIVA · contra PostgreSQL real.
 *
 * El defecto que cierra: desde el detalle de un plan, el botón llevaba a `/cliente/planes`, que enseña los planes de la
 * empresa ACTIVA. Quien venía del marketplace terminaba viendo los de otro negocio. Ahora el botón compra ESE plan: crea la
 * ficha si falta, deja la membresía pendiente, pasa la sesión a ese negocio y abre su pantalla de pago.
 *
 * La sesión pasa al negocio porque el pago con tarjeta solo acepta compras de la ficha activa.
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

/** Ejecuta una acción y devuelve a dónde redirigió, o su estado si no redirigió. */
async function ejecutar(accion: 'elegirPlanDeCualquierEmpresa' | 'continuarPagoEnSuEmpresa', campos: Record<string, string>) {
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

test('elegir un plan de otra empresa lo compra allí y abre su pago', async () => {
  const [casa, otra] = [await empresa('casa1'), await empresa('otra1')]
  const ana = await persona('ana', casa)
  const enOtra = await carroEn(ana, otra)

  const r = await ejecutar('elegirPlanDeCualquierEmpresa', { planId: otra.planId })

  const [membresia, ...resto] = await membresiasDe(ana.supabaseId)
  assert.equal(resto.length, 0)
  assert.deepEqual(
    { companyId: membresia.companyId, clienteId: membresia.clienteId, planId: membresia.planId, estado: membresia.estado },
    { companyId: otra.companyId, clienteId: enOtra, planId: otra.planId, estado: 'PENDIENTE' }
  )
  assert.equal(r.redirigeA, `/membresia/${membresia.id}`)
  assert.deepEqual(
    global_.__cambiosDeContexto.map((c) => [c.supabaseId, c.clienteId, c.companyId]),
    [[ana.supabaseId, enOtra, otra.companyId]]
  )
})

test('sin vehículo en ese carwash avisa y no mueve a la persona de su negocio', async () => {
  const [casa, otra] = [await empresa('casa2'), await empresa('otra2')]
  const ana = await persona('sinCarro', casa)

  const r = await ejecutar('elegirPlanDeCualquierEmpresa', { planId: otra.planId })

  assert.match(r.estado?.error ?? '', /vehículo/)
  assert.equal(r.redirigeA, null)
  assert.equal(global_.__cambiosDeContexto.length, 0)
  assert.equal((await membresiasDe(ana.supabaseId)).length, 0)
})

test('un plan de una empresa que no está publicada no se puede elegir', async () => {
  const casa = await empresa('casa3')
  const oculta = await empresa('oculta3', { isPublished: false })
  const ana = await persona('oculta', casa)
  await carroEn(ana, oculta)

  const r = await ejecutar('elegirPlanDeCualquierEmpresa', { planId: oculta.planId })

  assert.match(r.estado?.error ?? '', /no está disponible/)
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
