/**
 * LA PLACA SE PIDE ANTES DEL PRIMER LAVADO (decisión 0.2) · contra PostgreSQL real.
 *
 * Para comprar basta el tipo de vehículo. Sin este freno, una membresía sin placa se podría usar con cualquier carro: el
 * canje la exige antes del primer lavado, sin descontar nada, y la deja fijada.
 */
import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { prisma } from '../../src/lib/prisma'
import { ejecutarCanje } from '../../src/modules/visitas/canje'
import { fijarPlacaDeMembresia } from '../../src/modules/membresia/placa'

const sufijo = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
after(async () => {
  await prisma.$disconnect()
})

const placaNueva = () => `D${Math.floor(100000 + Math.random() * 900000)}`

async function membresia(etiqueta: string, vehiculo: { placa?: string; placaNormalizada?: string } = {}) {
  const c = await prisma.company.create({
    data: { name: `Placa ${etiqueta} ${sufijo}`, slug: `primer-${etiqueta}-${sufijo}`, type: 'carwash' },
    select: { id: true },
  })
  const tipo = await prisma.tipoVehiculo.create({ data: { companyId: c.id, nombre: 'Sedán' }, select: { id: true } })
  const plan = await prisma.plan.create({
    data: { companyId: c.id, nombre: 'Plan', precio: 800, vigenciaDias: 30, lavadosIncluidos: 4 },
    select: { id: true },
  })
  const cliente = await prisma.cliente.create({
    data: { companyId: c.id, supabaseId: randomUUID(), nombre: 'Persona', email: `${etiqueta}-${sufijo}@prueba.test` },
    select: { id: true },
  })
  const v = await prisma.vehiculo.create({
    data: {
      clienteId: cliente.id, tipoVehiculoId: tipo.id, marca: 'Sin marca', modelo: 'Sin modelo', anio: 2024,
      color: 'Sin color', ...vehiculo,
    },
    select: { id: true },
  })
  const m = await prisma.membership.create({
    data: {
      clienteId: cliente.id, companyId: c.id, planId: plan.id, estado: 'ACTIVA', lavadosRestantes: 4,
      fechaInicio: new Date(), fechaVencimiento: new Date(Date.now() + 20 * 86_400_000),
      vehiculos: { create: { vehiculoId: v.id, nivelTarifarioComprado: 1 } },
    },
    select: { id: true },
  })
  return { companyId: c.id, membershipId: m.id, vehiculoId: v.id, clienteId: cliente.id, tipoId: tipo.id }
}

const lavar = (m: { membershipId: string; companyId: string }) =>
  ejecutarCanje(
    { origen: 'PANEL', dbUserId: null, nombre: 'Empleado', companyId: m.companyId },
    { membershipId: m.membershipId, servicio: 'Lavado básico', vehiculoId: null, notas: null, sucursalId: null, qrTokenId: null },
    { ipAddress: null, userAgent: null, iniciadoEn: Date.now() }
  )

const saldo = async (id: string) =>
  (await prisma.membership.findUniqueOrThrow({ where: { id }, select: { lavadosRestantes: true } })).lavadosRestantes

test('sin placa no hay primer lavado ni se descuenta nada; con la placa, sí', async () => {
  const m = await membresia('bloquea')

  const sinPlaca = await lavar(m)
  assert.equal(sinPlaca.ok, false)
  assert.equal(!sinPlaca.ok && sinPlaca.motivo, 'PLACA_REQUERIDA')
  assert.equal(await saldo(m.membershipId), 4)
  assert.equal(await prisma.visit.count({ where: { membershipId: m.membershipId } }), 0)

  const placa = placaNueva()
  assert.deepEqual(await fijarPlacaDeMembresia(m.membershipId, ` ${placa.slice(0, 1)}-${placa.slice(1)} `), { ok: true })
  assert.equal((await prisma.vehiculo.findUniqueOrThrow({ where: { id: m.vehiculoId } })).placaNormalizada, placa)

  assert.equal((await lavar(m)).ok, true)
  assert.equal(await saldo(m.membershipId), 3)
})

test('una placa inválida o de otra persona no sirve, y una placa ya puesta no se cambia', async () => {
  const [dueno, otro] = [await membresia('dueno'), await membresia('otro')]
  const placa = placaNueva()
  assert.deepEqual(await fijarPlacaDeMembresia(dueno.membershipId, placa), { ok: true })

  const invalida = await fijarPlacaDeMembresia(otro.membershipId, 'abc')
  assert.equal(invalida.ok, false)
  const ajena = await fijarPlacaDeMembresia(otro.membershipId, placa)
  assert.match(!ajena.ok ? ajena.error : '', /otra cuenta/)
  assert.equal((await lavar(otro)).ok, false)

  const cambio = await fijarPlacaDeMembresia(dueno.membershipId, placaNueva())
  assert.equal(cambio.ok, false)
})

test('si ya había registrado esa placa aparte, la membresía pasa a ese vehículo', async () => {
  const m = await membresia('repetida')
  const placa = placaNueva()
  const otro = await prisma.vehiculo.create({
    data: {
      clienteId: m.clienteId, tipoVehiculoId: m.tipoId, marca: 'Toyota', modelo: 'Corolla', anio: 2020, color: 'Gris',
      placa, placaNormalizada: placa,
    },
    select: { id: true },
  })

  assert.deepEqual(await fijarPlacaDeMembresia(m.membershipId, placa), { ok: true })

  const asociados = await prisma.membresiaVehiculo.findMany({ where: { membershipId: m.membershipId } })
  assert.deepEqual(asociados.map((a) => a.vehiculoId), [otro.id])
  assert.equal((await lavar(m)).ok, true)
})

test('compatibilidad: quien ya lavaba sin placa sigue lavando, y una placa antigua sin normalizar vale', async () => {
  const usada = await membresia('usada')
  await prisma.visit.create({
    data: { clienteId: usada.clienteId, membershipId: usada.membershipId, companyId: usada.companyId, servicio: 'Lavado básico' },
  })
  assert.equal((await lavar(usada)).ok, true)

  const antigua = await membresia('antigua', { placa: 'A-12 34' })
  assert.equal((await lavar(antigua)).ok, true)
})
