import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { estadoDeCita, fotoDelServicio, nombreDelServicio, ordenarCitas, sigueEnPie } from '../src/modules/citas/pantalla-nueva'
import { servicioConCupon } from '../src/modules/citas/cupon'

/** REDISEÑO · Citas y reservas (fase 5, entrega 5.4). */

const codigo = (ruta: string) => readFileSync(join(process.cwd(), ruta), 'utf8').replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '')

test('el nombre de la cita es el servicio, sin el código del cupón ni la palabra del canje', () => {
  assert.equal(nombreDelServicio(servicioConCupon('Corte', 'MB-1234')), 'Corte')
  assert.equal(nombreDelServicio(servicioConCupon(null, 'MB-1234')), null)
  assert.deepEqual([nombreDelServicio('Canje: Lavado premium'), nombreDelServicio('Corte. Sin barba'), nombreDelServicio('  '), nombreDelServicio(null)], ['Lavado premium', 'Corte. Sin barba', null, null])
})

test('la foto es la del servicio del catálogo, aunque la cita lleve una nota detrás', () => {
  const catalogo = [{ nombre: 'Corte', imagen: 'a' }, { nombre: 'Corte. Barba', imagen: 'b' }]
  assert.deepEqual([fotoDelServicio('Corte', catalogo), fotoDelServicio('Corte. Sin barba', catalogo), fotoDelServicio('Corte. Barba', catalogo), fotoDelServicio('Corte y barba', catalogo), fotoDelServicio(null, catalogo)], ['a', 'a', 'b', null, null])
})

test('primero lo que viene; lo pasado y lo cancelado, después', () => {
  const ahora = new Date('2027-01-04T12:00:00Z')
  const c = (id: string, inicio: string, estado: string) => ({ id, inicio: new Date(inicio), estado })
  const orden = ordenarCitas([c('vieja', '2026-12-01', 'COMPLETADA'), c('lejos', '2027-01-20', 'CONFIRMADA'), c('cancelada', '2027-01-06', 'CANCELADA'), c('cerca', '2027-01-05', 'PENDIENTE')], ahora)
  assert.deepEqual(orden.map((x) => x.id), ['cerca', 'lejos', 'cancelada', 'vieja'])
  assert.equal(sigueEnPie(c('x', '2027-01-04T11:00:00Z', 'CONFIRMADA'), ahora), false, 'la que ya empezó no se cancela')
  for (const e of ['PENDIENTE', 'CONFIRMADA', 'COMPLETADA', 'CANCELADA', 'NO_ASISTIO']) assert.doesNotMatch(estadoDeCita(e).texto, /_|[A-Z]{3}/)
})

test('la lista es la pantalla de siempre cuando no hay nada que reservar, y solo con el interruptor', () => {
  const p = codigo('src/app/(cliente)/cliente/citas/page.tsx')
  assert.match(p, /const nuevo = await redisenoEncendido\(user\.email\)/)
  assert.match(p, /if \(nuevo && !fecha && !compra && !empresa && !servicioParam && !sucursal && !cuponParam\)/)
  assert.equal(p.match(/if \(nuevo\b/g)?.length, 3)
})

test('una cita por confirmar no se anuncia como confirmada', () => {
  for (const f of ['citas/ReservarNueva', 'ganado/AgendarNuevo']) {
    const c = codigo(`src/components/cliente/${f}.tsx`)
    assert.match(c, /\.mensaje \?\? 'Cita reservada'/, f)
    assert.doesNotMatch(c, /'Cita confirmada'/, f)
  }
  assert.doesNotMatch(codigo('src/components/cliente/citas/CitasNuevo.tsx'), /Cambiar hora|Reservar una mesa/)
})

test('si falta la sucursal, la pantalla lo dice junto al botón apagado', () => {
  assert.match(codigo('src/components/cliente/citas/ReservarNueva.tsx'), /hm && falta \? \([\s\S]{0,120}Elige la sucursal para confirmar/)
})
