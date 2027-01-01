import test from 'node:test'
import assert from 'node:assert/strict'
import { accionDeMiembro, cadaCuanto, conSigno, diasPara, loQueLeQueda, mensajeDeRiesgo, porSemana, selloDeMembresia, sinVenir, tramoDelPeriodo, vehiculoEnTexto } from '../src/modules/admin/clientela/nucleo'

const DIA = 86_400_000
const ahora = new Date('2027-01-15T14:00:00Z')
const en = (dias: number) => new Date(ahora.getTime() + dias * DIA)

test('el sello de una membresía dice lo que hace el escáner: una «activa» con la fecha pasada está vencida', () => {
  const sello = (estado: string, fechaVencimiento: Date | null) => selloDeMembresia({ estado, fechaVencimiento }, ahora).texto
  assert.equal(sello('ACTIVA', null), 'Activa')
  assert.equal(sello('ACTIVA', en(30)), 'Activa')
  assert.equal(sello('ACTIVA', en(7)), 'Por vencer')
  assert.equal(sello('ACTIVA', en(-1)), 'Vencida')
  assert.equal(sello('VENCIDA', en(-1)), 'Vencida')
  assert.equal(sello('CANCELADA', en(20)), 'Cancelada')
  assert.equal(sello('PENDIENTE_PAGO', null), 'Por validar')
})

test('cada fila propone lo que toca: activar, validar el pago, renovar o cambiar de plan', () => {
  const accion = (estado: string, dias: number | null) => accionDeMiembro({ estado, fechaVencimiento: dias === null ? null : en(dias) }, ahora)
  assert.equal(accion('PENDIENTE', null), 'activar')
  assert.equal(accion('PENDIENTE_PAGO', null), 'validar')
  assert.equal(accion('ACTIVA', 3), 'renovar')
  assert.equal(accion('ACTIVA', -3), 'renovar')
  assert.equal(accion('VENCIDA', -3), 'renovar')
  assert.equal(accion('ACTIVA', 30), 'plan')
})

test('lo que le queda cuenta los usos de regalo y nunca dice un número negativo', () => {
  assert.equal(loQueLeQueda({ esIlimitado: true, restantes: 0 }), 'usos ilimitados')
  assert.equal(loQueLeQueda({ esIlimitado: false, restantes: 1, regalo: 1 }), 'le quedan 2 usos')
  assert.equal(loQueLeQueda({ esIlimitado: false, restantes: -1 }), 'no le quedan usos')
  assert.equal(conSigno(-2), '−2 usos')
  assert.equal(conSigno(1), '+1 uso')
})

test('el precio de un plan se dice según lo que dura', () => {
  assert.deepEqual([1, 7, 15, 30, 31, 365, 45].map(cadaCuanto), ['al día', 'a la semana', 'a la quincena', 'al mes', 'al mes', 'al año', 'cada 45 días'])
})

test('un relleno no es un dato: «Sin marca» no se escribe', () => {
  assert.equal(vehiculoEnTexto({ marca: 'Sin marca', modelo: 'Corolla', placa: 'A1' }), 'Corolla, placa A1')
  assert.equal(vehiculoEnTexto({ marca: 'Sin marca', modelo: 'Sin modelo', placa: null }), 'Vehículo')
})

test('el recordatorio solo habla de fechas que todavía no han pasado', () => {
  const de = (diasParaVencer: number | null) => mensajeDeRiesgo({ nombre: 'Ana', plan: 'Oro', esIlimitado: false, usosRestantes: 2, diasParaVencer })
  assert.match(de(1), /2 usos en tu plan Oro, y vence en 1 día\./)
  assert.doesNotMatch(de(-4), /vence/)
  assert.doesNotMatch(de(null), /vence/)
  assert.equal(sinVenir(null, ahora), 'Nunca ha venido')
  assert.equal(sinVenir(en(-1), ahora), 'No viene hace 1 día')
  assert.equal(diasPara(en(0.5), ahora), 1)
})

test('los periodos de «Origen» incluyen el día de hoy', () => {
  assert.deepEqual(tramoDelPeriodo('mes', '2027-01-15'), { desde: '2027-01-01', hasta: '2027-01-15' })
  assert.deepEqual(tramoDelPeriodo('7', '2027-01-03'), { desde: '2026-12-28', hasta: '2027-01-03' })
  assert.deepEqual(tramoDelPeriodo('anio', '2027-01-15'), { desde: '2027-01-01', hasta: '2027-01-15' })
  assert.deepEqual(tramoDelPeriodo('otra cosa', '2027-01-15'), {})
})

test('los seguidores por semana: la última columna es la semana en curso y lo viejo no se cuenta', () => {
  const s = porSemana([en(0), en(-1), en(-7), en(-55), en(-90), en(1)], ahora)
  assert.equal(s.length, 8)
  assert.deepEqual([s[7].total, s[6].total, s[0].total], [2, 1, 1])
  assert.equal(s.reduce((n, x) => n + x.total, 0), 4)
})
