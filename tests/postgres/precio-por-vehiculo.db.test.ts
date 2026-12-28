/**
 * EL PRECIO POR TIPO DE VEHÍCULO SE COBRA, NO SOLO SE ENSEÑA.
 *
 * El botón «¿Qué tipo de vehículo tienes?» enseñaba la tarifa del tipo (Camioneta 1,399) y todo lo que venía después
 * —total, activación, panel, cambio de plan, renovación con tarjeta— usaba el precio base del plan (999).
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { prisma } from '../../src/lib/prisma'
import { solicitarMembresiaCliente, solicitarCambioPlanCliente } from '../../src/modules/membresia/cliente-service'
import { activarMembresia } from '../../src/modules/pagos/activacion'
import { montoDeObjetivo } from '../../src/modules/pagos/cardnet3ds'
import { calcularPagoCambioPlan } from '../../src/modules/membresia/prorrateo'
import { renovarMembresiaPorTarjeta } from '../../src/modules/pagos/cardnetTokenGuardado'
import type { SessionUser } from '../../src/types'

const sufijo = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
const BASE = 999
const CAMIONETA = 1399
const BASE_SUPERIOR = 1499
const CAMIONETA_SUPERIOR = 1899

const META = { ipAddress: '127.0.0.1', userAgent: 'prueba' }

let fetchOriginal: typeof fetch
const ant = { pub: process.env.CARDNET_TOKENS_PUBLIC_KEY, priv: process.env.CARDNET_TOKENS_PRIVATE_KEY }

before(() => {
  fetchOriginal = globalThis.fetch
  process.env.CARDNET_TOKENS_PUBLIC_KEY = 'prueba-prueba-prueba'
  process.env.CARDNET_TOKENS_PRIVATE_KEY = 'prueba-prueba-prueba'
})

after(() => {
  globalThis.fetch = fetchOriginal
  if (ant.pub === undefined) delete process.env.CARDNET_TOKENS_PUBLIC_KEY
  else process.env.CARDNET_TOKENS_PUBLIC_KEY = ant.pub
  if (ant.priv === undefined) delete process.env.CARDNET_TOKENS_PRIVATE_KEY
  else process.env.CARDNET_TOKENS_PRIVATE_KEY = ant.priv
})

/** Un lavado con dos planes, cada uno con tarifa propia para Camioneta y ninguna para Sedán. */
async function lavado(etiqueta: string, tipo: 'Camioneta' | 'Sedán', extra: Record<string, unknown> = {}) {
  const company = await prisma.company.create({
    data: {
      name: `Precio ${etiqueta} ${sufijo}`,
      slug: `precio-${etiqueta}-${sufijo}`,
      type: 'carwash',
      ciudad: 'Santo Domingo',
      capacidades: { overrides: { PAGO_CARDNET: true } },
      ...extra,
    },
    select: { id: true },
  })
  const tipoVehiculo = await prisma.tipoVehiculo.create({ data: { companyId: company.id, nombre: tipo }, select: { id: true } })
  const camioneta = tipo === 'Camioneta' ? tipoVehiculo : await prisma.tipoVehiculo.create({ data: { companyId: company.id, nombre: 'Camioneta' }, select: { id: true } })
  const planCon = (nombre: string, precio: number, tarifa: number) =>
    prisma.plan.create({
      data: {
        companyId: company.id,
        nombre,
        precio,
        vigenciaDias: 30,
        lavadosIncluidos: 4,
        preciosPorCategoria: { create: { tipoVehiculoId: camioneta.id, precio: tarifa } },
      },
      select: { id: true },
    })
  const silver = await planCon('Silver', BASE, CAMIONETA)
  const gold = await planCon('Gold', BASE_SUPERIOR, CAMIONETA_SUPERIOR)
  const supabaseId = `sb-pv-${etiqueta}-${sufijo}`
  const email = `pv-${etiqueta}-${sufijo}@prueba.test`
  await prisma.user.create({ data: { supabaseId, email, name: `Cliente ${etiqueta}`, role: 'CLIENTE', companyId: company.id } })
  const cliente = await prisma.cliente.create({
    data: { companyId: company.id, supabaseId, nombre: `Cliente ${etiqueta}`, email },
    select: { id: true },
  })
  await prisma.vehiculo.create({
    data: { clienteId: cliente.id, tipoVehiculoId: tipoVehiculo.id, marca: 'Sin marca', modelo: 'Sin modelo', anio: 2024, color: 'Sin color', esPrincipal: true },
  })
  const user = { supabaseId, email, metadata: { role: 'CLIENTE', companyId: company.id, clienteId: cliente.id } } as unknown as SessionUser
  return { companyId: company.id, clienteId: cliente.id, silver: silver.id, gold: gold.id, user }
}

async function comprar(e: Awaited<ReturnType<typeof lavado>>, planId: string) {
  const r = await solicitarMembresiaCliente(e.user, { planId })
  assert.ok('success' in r, JSON.stringify(r))
  return r.membershipId
}

const leer = (id: string) => prisma.membership.findUniqueOrThrow({ where: { id } })
const cobroDe = (e: Awaited<ReturnType<typeof lavado>>, membershipId: string) =>
  montoDeObjetivo({ membershipId, companyId: e.companyId, clienteId: e.clienteId })

test('una camioneta paga la tarifa de camioneta: en la tarjeta, al activar y en el historial', async () => {
  const e = await lavado('camioneta', 'Camioneta')
  const id = await comprar(e, e.silver)

  const cobro = await cobroDe(e, id)
  assert.equal(cobro.ok && cobro.pesos, CAMIONETA)

  const activada = await activarMembresia(id, null, META)
  assert.equal(activada.ok, true)
  assert.equal(Number((await leer(id)).montoPagado), CAMIONETA)
  const evento = await prisma.membresiaEvento.findFirstOrThrow({ where: { membershipId: id, tipo: 'ACTIVADA' } })
  assert.deepEqual([Number(evento.precioNuevo), Number(evento.monto)], [CAMIONETA, CAMIONETA])
})

test('un tipo sin tarifa propia paga el precio base, como siempre', async () => {
  const e = await lavado('sedan', 'Sedán')
  const id = await comprar(e, e.silver)
  const cobro = await cobroDe(e, id)
  assert.equal(cobro.ok && cobro.pesos, BASE)
  await activarMembresia(id, null, META)
  assert.equal(Number((await leer(id)).montoPagado), BASE)
})

test('el descuento de bienvenida se calcula sobre la tarifa del vehículo', async () => {
  const e = await lavado('bienvenida', 'Camioneta', { bienvenidaActiva: true, bienvenidaTipo: 'PORCENTAJE', bienvenidaValor: 10 })
  const id = await comprar(e, e.silver)
  assert.equal(Number((await leer(id)).descuentoBienvenida), 139.9)
  const cobro = await cobroDe(e, id)
  assert.equal(cobro.ok && cobro.pesos, CAMIONETA - 139.9)
})

test('mejorar de plan cobra la diferencia entre las dos tarifas de camioneta', async () => {
  const e = await lavado('mejora', 'Camioneta')
  const id = await comprar(e, e.silver)
  await activarMembresia(id, null, META)

  const r = await solicitarCambioPlanCliente(e.user, { membershipId: id, planId: e.gold })
  assert.ok('success' in r, JSON.stringify(r))
  const { fechaVencimiento } = await leer(id)
  const conTarifas = (precioNuevo: number, precioVigente: number) =>
    calcularPagoCambioPlan({ precioNuevo, precioVigente, fechaVencimiento, vigenciaDias: 30 }).aPagar
  const esperado = conTarifas(CAMIONETA_SUPERIOR, CAMIONETA)
  assert.notEqual(esperado, conTarifas(BASE_SUPERIOR, BASE), 'la prueba distingue tarifa de precio base')
  assert.equal(r.importeAPagar, esperado)
  const cobro = await cobroDe(e, id)
  assert.equal(cobro.ok && cobro.pesos, esperado)
})

test('la renovación con tarjeta guardada cobra la tarifa del vehículo', async () => {
  const e = await lavado('renueva', 'Camioneta')
  const id = await comprar(e, e.silver)
  await activarMembresia(id, null, META)

  const tarjeta = await prisma.tarjetaTokenizada.create({
    data: { companyId: e.companyId, clienteId: e.clienteId, customerId: 'cust-pv', paymentProfileId: 'pp-pv', token: 'CT__sintetico', marca: 'VISA', ultimos4: '4242', activa: true },
    select: { id: true },
  })
  await prisma.membership.update({
    where: { id },
    data: { fechaPago: new Date(Date.now() - 29 * 86_400_000), fechaVencimiento: new Date(Date.now() + 3 * 3_600_000), autoRenovar: true, tarjetaTokenizadaId: tarjeta.id },
  })
  await prisma.consentimientoPago.create({
    data: { companyId: e.companyId, clienteId: e.clienteId, tipo: 'RENOVACION_AUTOMATICA', tarjetaId: tarjeta.id, membershipId: id, origen: 'HEREDADO', textoVersion: 'previo-a-registro' },
  })
  globalThis.fetch = (async () =>
    new Response(JSON.stringify({ Response: { Transaction: { TransactionStatusId: 1, ResponseCode: '00', AuthorizationCode: 'AUTH-PV' } }, Errors: [] }), { status: 200, headers: { 'content-type': 'application/json' } })) as typeof fetch

  const r = await renovarMembresiaPorTarjeta(id, '127.0.0.1')
  assert.equal(r.estado, 'renovada', JSON.stringify(r))
  const intento = await prisma.pagoIntento.findFirstOrThrow({ where: { membershipId: id } })
  assert.equal(Number(intento.monto), CAMIONETA)
})
