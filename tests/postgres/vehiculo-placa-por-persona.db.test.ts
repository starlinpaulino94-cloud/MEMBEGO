/**
 * LA PLACA ES DE UNA PERSONA, NO DE UNA SOLA EMPRESA · contra PostgreSQL real.
 *
 * El defecto que cierra: el vehículo cuelga de la ficha de UNA empresa, pero la placa era única en toda la base. Quien ya
 * tenía su carro en un carwash no podía registrarlo en un segundo: la base lo rechazaba y la pantalla decía «ya está
 * registrada en otra cuenta», que era la suya.
 *
 * Lo que tiene que seguir siendo verdad:
 *   · la misma persona registra su placa en tantas empresas como quiera (una fila por ficha);
 *   · la placa de OTRA persona se sigue rechazando, también si el chequeo de la aplicación no la ve: lo garantiza la base;
 *   · dos personas distintas a la vez: gana una sola.
 */
import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { registerHooks } from 'node:module'
import { pathToFileURL } from 'node:url'
import path from 'node:path'
import { prisma } from '../../src/lib/prisma'

// La sesión es lo único simulado: quién está mirando la pantalla.
type Sesion = { supabaseId: string; email: string; metadata: { role: string; clienteId: string; companyId: string } }
const global_ = globalThis as unknown as { __sesionDePrueba?: Sesion }
const authFalso = pathToFileURL(path.resolve('tests/support/sesion-de-prueba-stub.mjs')).href
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === '@/lib/auth') return { url: authFalso, shortCircuit: true }
    return next(specifier, context)
  },
})

const sufijo = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

after(async () => {
  await prisma.$disconnect()
})

async function empresa(etiqueta: string) {
  const c = await prisma.company.create({
    data: { name: `Placa ${etiqueta} ${sufijo}`, slug: `placa-${etiqueta}-${sufijo}`, type: 'carwash', ciudad: 'Santo Domingo' },
    select: { id: true },
  })
  const tipo = await prisma.tipoVehiculo.create({ data: { companyId: c.id, nombre: 'Sedán' }, select: { id: true } })
  return { companyId: c.id, tipoVehiculoId: tipo.id }
}
type Empresa = Awaited<ReturnType<typeof empresa>>

function persona(etiqueta: string) {
  return { supabaseId: randomUUID(), email: `${etiqueta}-${sufijo}@prueba.test` }
}
type Persona = ReturnType<typeof persona>

async function ficha(p: Persona, e: Empresa) {
  const c = await prisma.cliente.create({
    data: { companyId: e.companyId, supabaseId: p.supabaseId, nombre: 'Persona de prueba', email: p.email },
    select: { id: true },
  })
  return c.id
}

function placaNueva() {
  return `A${Math.floor(100000 + Math.random() * 900000)}`
}

async function registrar(p: Persona, clienteId: string, e: Empresa, placa: string) {
  const { agregarVehiculoCliente } = await import('../../src/modules/cliente/vehiculosActions')
  global_.__sesionDePrueba = { ...p, metadata: { role: 'CLIENTE', clienteId, companyId: e.companyId } }
  const datos = new FormData()
  datos.set('tipoVehiculoId', e.tipoVehiculoId)
  datos.set('placa', placa)
  return agregarVehiculoCliente({}, datos)
}

const filasCon = (placaNormalizada: string) =>
  prisma.vehiculo.findMany({ where: { placaNormalizada }, select: { id: true, clienteId: true } })

const datosDirectos = (clienteId: string, placa: string) => ({
  clienteId,
  marca: 'Sin marca',
  modelo: 'Sin modelo',
  anio: 2024,
  color: 'Sin color',
  placa,
  placaNormalizada: placa,
})

test('la misma persona registra su carro en una segunda empresa', async () => {
  const [a, b] = [await empresa('a1'), await empresa('b1')]
  const ana = persona('ana')
  const [enA, enB] = [await ficha(ana, a), await ficha(ana, b)]
  const placa = placaNueva()

  assert.equal((await registrar(ana, enA, a, placa)).success, true)
  const segunda = await registrar(ana, enB, b, placa)
  assert.equal(segunda.error, undefined)
  assert.equal(segunda.success, true)

  const filas = await filasCon(placa)
  assert.deepEqual(filas.map((f) => f.clienteId).sort(), [enA, enB].sort())
})

test('registrarla dos veces en la misma empresa no duplica el vehículo', async () => {
  const a = await empresa('a2')
  const ana = persona('doble')
  const enA = await ficha(ana, a)
  const placa = placaNueva()

  const primera = await registrar(ana, enA, a, placa)
  const segunda = await registrar(ana, enA, a, placa)
  assert.equal(segunda.vehiculoId, primera.vehiculoId)
  assert.equal((await filasCon(placa)).length, 1)
})

test('la placa de otra persona se sigue rechazando, en la misma empresa y en otra', async () => {
  const [a, b] = [await empresa('a3'), await empresa('b3')]
  const [dueno, otro] = [persona('dueno'), persona('otro')]
  const delDueno = await ficha(dueno, a)
  const [otroEnA, otroEnB] = [await ficha(otro, a), await ficha(otro, b)]
  const placa = placaNueva()

  assert.equal((await registrar(dueno, delDueno, a, placa)).success, true)
  for (const [clienteId, e] of [[otroEnA, a], [otroEnB, b]] as const) {
    const r = await registrar(otro, clienteId, e, placa)
    assert.match(r.error ?? '', /otra cuenta/)
  }
  assert.equal((await filasCon(placa)).length, 1)
})

test('la base rechaza la placa ajena aunque el chequeo de la aplicación no la vea', async () => {
  const [a, b] = [await empresa('a4'), await empresa('b4')]
  const [dueno, otro] = [persona('dueno4'), persona('otro4')]
  const delDueno = await ficha(dueno, a)
  const delOtro = await ficha(otro, b)
  const placa = placaNueva()

  await prisma.vehiculo.create({ data: datosDirectos(delDueno, placa) })
  // Alta directa, como la haría un camino que no preguntara antes.
  await assert.rejects(prisma.vehiculo.create({ data: datosDirectos(delOtro, placa) }), { code: 'P2002' })
  // Y por la puerta de atrás: ponerle la placa a un vehículo que no la tenía.
  const sinPlaca = await prisma.vehiculo.create({
    data: { ...datosDirectos(delOtro, placa), placaNormalizada: null },
  })
  await assert.rejects(
    prisma.vehiculo.update({ where: { id: sinPlaca.id }, data: { placaNormalizada: placa } }),
    { code: 'P2002' }
  )
})

test('dos personas distintas con la misma placa a la vez: gana una sola', async () => {
  for (let ronda = 0; ronda < 5; ronda++) {
    const [a, b] = [await empresa(`a5${ronda}`), await empresa(`b5${ronda}`)]
    const [uno, dos] = [persona(`uno${ronda}`), persona(`dos${ronda}`)]
    const [deUno, deDos] = [await ficha(uno, a), await ficha(dos, b)]
    const placa = placaNueva()

    const resultados = await Promise.allSettled([
      prisma.vehiculo.create({ data: datosDirectos(deUno, placa) }),
      prisma.vehiculo.create({ data: datosDirectos(deDos, placa) }),
    ])
    assert.equal(resultados.filter((r) => r.status === 'fulfilled').length, 1)
    assert.equal((await filasCon(placa)).length, 1)
  }
})
