/**
 * AUDIENCIA DE UN SEGMENTO · contra PostgreSQL real.
 *
 * El conteo llevaba desde su creación sin ejecutarse nunca: las columnas iban sin comillas y los parámetros no encajaban.
 * Aquí se ejecuta cada condición del catálogo contra la base y se comprueba a quién cuenta.
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { prisma } from '../../src/lib/prisma'
import { estimarAudiencia } from '../../src/modules/geo/segmentacion/estimador'
import type { CondicionDto, SegmentoRaiz } from '../../src/modules/geo/segmentacion/arbol'

const sufijo = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
const DIA = 86_400_000
const f = { empresa: '', otra: '', plan: '', sucursal: '', tipo: '', ciudad: '', usuarios: [] as string[] }

async function persona(nombre: string, { companyId = f.empresa, consiente = true, mes = 0, creada = new Date(), cerca = false }: { companyId?: string; consiente?: boolean; mes?: number; creada?: Date; cerca?: boolean } = {}) {
  const supabaseId = randomUUID()
  const email = `${nombre}-${sufijo}@prueba.test`
  const u = await prisma.user.create({ data: { supabaseId, email, name: nombre, role: 'CLIENTE' }, select: { id: true } })
  f.usuarios.push(u.id)
  if (consiente) await prisma.geoConsent.create({ data: { userId: u.id, tipo: 'MARKETING_GEO', estado: 'ACTIVE', version: '1.0', canal: 'perfil' } })
  const c = await prisma.cliente.create({
    data: { companyId, supabaseId, nombre, nombreBusqueda: nombre, email, createdAt: creada, ...(mes ? { fechaNacimiento: new Date(Date.UTC(1990, mes - 1, 15)) } : {}) },
    select: { id: true },
  })
  if (cerca) await prisma.customerLocation.create({ data: { userId: u.id, isPrimary: true, source: 'MANUAL', verificationStatus: 'CONFIRMED', latitud: 18.48, longitud: -69.93, cityId: f.ciudad } as never })
  return c.id
}
const contar = (condiciones: CondicionDto[], operador: SegmentoRaiz['operador'] = 'AND') => estimarAudiencia(f.empresa, { operador, condiciones, grupos: [] })
const cuantos = async (campo: string, operador: string, valor: unknown) => (await contar([{ campo, operador, valor }])).totalElegibles

before(async () => {
  const empresa = (n: string) => prisma.company.create({ data: { name: n, slug: `${n}-${sufijo}`, type: 'carwash', ciudad: 'Santo Domingo', isPublished: true, isActive: true, esDemo: false }, select: { id: true } })
  f.empresa = (await empresa('seg')).id
  f.otra = (await empresa('otra')).id
  f.plan = (await prisma.plan.create({ data: { companyId: f.empresa, nombre: 'Plan', precio: 900, vigenciaDias: 30, lavadosIncluidos: 4 }, select: { id: true } })).id
  f.sucursal = (await prisma.sucursal.create({ data: { companyId: f.empresa, nombre: 'Principal', activa: true, latitud: 18.481, longitud: -69.931, ubicacionVerificada: true }, select: { id: true } })).id
  f.tipo = (await prisma.tipoVehiculo.create({ data: { companyId: f.empresa, nombre: 'Carro', orden: 1 }, select: { id: true } })).id
  f.ciudad = (await prisma.city.findFirst({ select: { id: true } }))?.id ?? ''
  // ana: miembro, vino ayer, cumple en junio, vive al lado. beto: miembro vencido, vino hace 50 días. cami: nueva, sin nada.
  const ana = await persona('ana', { mes: 6, cerca: Boolean(f.ciudad) })
  const beto = await persona('beto', { mes: 7, creada: new Date(Date.now() - 200 * DIA) })
  await persona('cami')
  await persona('dani', { consiente: false })
  await persona('ajena', { companyId: f.otra })
  const miembro = (clienteId: string, estado: 'ACTIVA' | 'VENCIDA', hace: number) =>
    prisma.membership.create({
      data: { companyId: f.empresa, clienteId, planId: f.plan, estado, fechaInicio: new Date(), fechaVencimiento: new Date(Date.now() + 20 * DIA), lavadosRestantes: 2, visits: { create: { clienteId, companyId: f.empresa, servicio: 'Lavado', fechaVisita: new Date(Date.now() - hace * DIA) } } } as never,
    })
  await miembro(ana, 'ACTIVA', 1)
  await miembro(beto, 'VENCIDA', 50)
  await prisma.vehiculo.create({ data: { clienteId: ana, marca: 'Toyota', modelo: 'Corolla', anio: 2020, color: 'Gris', placa: `A${sufijo.slice(-6)}`, tipoVehiculoId: f.tipo } as never })
})

after(async () => {
  await prisma.visit.deleteMany({ where: { membership: { companyId: f.empresa } } })
  await prisma.vehiculo.deleteMany({ where: { cliente: { companyId: f.empresa } } })
  await prisma.membership.deleteMany({ where: { companyId: f.empresa } })
  await prisma.cliente.deleteMany({ where: { companyId: { in: [f.empresa, f.otra] } } })
  await prisma.user.deleteMany({ where: { id: { in: f.usuarios } } })
  await prisma.plan.deleteMany({ where: { companyId: f.empresa } })
  await prisma.sucursal.deleteMany({ where: { companyId: f.empresa } })
  await prisma.tipoVehiculo.deleteMany({ where: { companyId: f.empresa } })
  await prisma.company.deleteMany({ where: { id: { in: [f.empresa, f.otra] } } })
  await prisma.$disconnect()
})

test('sin condiciones: todos los de la empresa que aceptaron; el que no aceptó se cuenta aparte', async () => {
  const e = await contar([])
  assert.equal(e.totalElegibles, 3)
  assert.equal(e.sinConsentimiento, 1)
})

test('cada condición del catálogo cuenta a quien debe', async () => {
  assert.equal(await cuantos('cliente.membresia.estado', 'eq', 'ACTIVA'), 1)
  assert.equal(await cuantos('cliente.membresia.estado', 'eq', 'SIN_ACTIVA'), 2)
  assert.equal(await cuantos('cliente.membresia.estado', 'in', ['ACTIVA', 'SIN_ACTIVA']), 3)
  assert.equal(await cuantos('cliente.membresia.estado', 'neq', 'VENCIDA'), 2)
  assert.equal(await cuantos('cliente.ultimaVisitaDias', 'lte', 30), 1)
  assert.equal(await cuantos('cliente.ultimaVisitaDias', 'gte', 30), 2)
  assert.equal(await cuantos('cliente.cumpleMes', 'eq', 6), 1)
  assert.equal(await cuantos('cliente.createdAt', 'lt', new Date(Date.now() - 100 * DIA).toISOString().slice(0, 10)), 1)
  assert.equal(await cuantos('cliente.createdAt', 'gte', new Date(Date.now() - 100 * DIA).toISOString().slice(0, 10)), 2)
  assert.equal(await cuantos('cliente.vehiculo.tipoVehiculoId', 'in', [f.tipo]), 1)
  assert.equal(await cuantos('cliente.esLocal', 'es_falso', false), 3)
})

test('ciudad y distancia, sobre la ubicación confirmada', { skip: false }, async (t) => {
  if (!f.ciudad) return t.skip('la base no tiene ciudades')
  assert.equal(await cuantos('cliente.cityId', 'eq', f.ciudad), 1)
  assert.equal(await cuantos('cliente.distanciaSucursalKm', 'lte', { sucursalId: f.sucursal, km: 3 }), 1)
  assert.deepEqual((await contar([])).porCiudad, [{ cityId: f.ciudad, count: 1 }])
})

test('varias condiciones: se combinan con Y, con O y con NO', async () => {
  const junio = { campo: 'cliente.cumpleMes', operador: 'eq', valor: 6 }
  const julio = { campo: 'cliente.cumpleMes', operador: 'eq', valor: 7 }
  const conPlan = { campo: 'cliente.membresia.estado', operador: 'in', valor: ['ACTIVA', 'SIN_ACTIVA'] }
  assert.equal((await contar([junio, julio])).totalElegibles, 0)
  assert.equal((await contar([junio, julio], 'OR')).totalElegibles, 2)
  // Si «una u otra» no llevara paréntesis, aquí saldrían todas las personas sin membresía.
  assert.equal((await contar([junio, conPlan])).totalElegibles, 1)
})
