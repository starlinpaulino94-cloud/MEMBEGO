import { test } from 'node:test'
import assert from 'node:assert/strict'
import { estadoDeNegocio, type MembresiaDeNegocio } from '../src/modules/social/estado-de-negocio'

const AHORA = new Date('2026-05-10T12:00:00Z')
const DESPUES = new Date('2026-06-02T12:00:00Z')
const ANTES = new Date('2026-05-01T12:00:00Z')

const m = (p: Partial<MembresiaDeNegocio> = {}, plan: Partial<MembresiaDeNegocio['plan']> = {}): MembresiaDeNegocio => ({
  estado: 'ACTIVA',
  fechaVencimiento: DESPUES,
  usosRestantes: 3,
  ...p,
  plan: { nombre: 'Plan Brillo', esIlimitado: false, lavadosIncluidos: 4, ...plan },
})
const estado = (membresias: MembresiaDeNegocio[], sigo = true, planesDesde: number | null = 900) =>
  estadoDeNegocio({ membresias, sigo, planesDesde }, AHORA)

test('una membresía que puede usar hoy dice lo que le queda', () => {
  assert.deepEqual(estado([m()]), { texto: 'Plan Brillo activo · te quedan 3 usos', activa: true })
  assert.equal(estado([m({ usosRestantes: 1 })]).texto, 'Plan Brillo activo · te queda 1 uso')
  assert.equal(estado([m({ usosRestantes: 0 })]).texto, 'Plan Brillo activo · sin usos disponibles')
  assert.equal(estado([m({}, { esIlimitado: true })]).texto, 'Plan Brillo activo · ilimitado')
  assert.match(estado([m({}, { lavadosIncluidos: 0 })]).texto, /^Plan Brillo activo · vence el 2 jun/)
  assert.equal(estado([m(), m()]).texto, 'Plan Brillo activo · te quedan 3 usos (+1 más)')
})

test('activa en la base pero con la fecha pasada no está activa', () => {
  assert.deepEqual(estado([m({ fechaVencimiento: ANTES })]), { texto: 'Tu Plan Brillo venció', activa: false })
})

test('un pago a medias se dice, y va antes que una membresía vencida', () => {
  assert.equal(estado([m({ estado: 'VENCIDA' }), m({ estado: 'PENDIENTE' })]).texto, 'Plan Brillo: falta el pago')
  assert.equal(estado([m({ estado: 'PENDIENTE_PAGO' })]).texto, 'Plan Brillo: pago en revisión')
  assert.equal(estado([m({ estado: 'RECHAZADA' })]).texto, 'Plan Brillo: pago rechazado')
})

test('sin membresía dice la relación y desde cuánto puede tenerla', () => {
  assert.match(estado([]).texto, /^La sigues · planes desde .*900/)
  assert.match(estado([], false).texto, /^Eres cliente · planes desde /)
  assert.equal(estado([], true, null).texto, 'La sigues')
})
