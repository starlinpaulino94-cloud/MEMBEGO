import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  BIENVENIDA_APAGADA,
  leerConfigBienvenida,
  promocionRegalable,
} from '../src/modules/superadmin/bienvenidaConfig'

/**
 * El regalo de bienvenida de la plataforma se entrega a TODA cuenta nueva. Un
 * error aquí no da excepción: regala de más (o de menos) en silencio. Por eso
 * lo dudoso se lee como APAGADO.
 */

test('sin configuración o con basura, el regalo está apagado', () => {
  for (const v of [null, undefined, '', 'texto', 42, [], {}, { activa: 'si' }]) {
    assert.deepEqual(leerConfigBienvenida(v), BIENVENIDA_APAGADA)
  }
})

test('activa sin promoción no regala nada', () => {
  assert.deepEqual(leerConfigBienvenida({ activa: true }), BIENVENIDA_APAGADA)
  assert.deepEqual(leerConfigBienvenida({ activa: true, promocionId: '  ' }), BIENVENIDA_APAGADA)
})

test('una configuración válida se respeta', () => {
  assert.deepEqual(leerConfigBienvenida({ promocionId: ' abc ', activa: true }), {
    promocionId: 'abc',
    activa: true,
  })
})

test('en pausa conserva la promoción elegida', () => {
  assert.deepEqual(leerConfigBienvenida({ promocionId: 'abc', activa: false }), {
    promocionId: 'abc',
    activa: false,
  })
})

const ahora = new Date('2026-12-10T12:00:00Z')
const base = {
  activo: true,
  archivada: false,
  company: { isActive: true },
}

test('una promoción activa se puede regalar', () => {
  assert.equal(promocionRegalable(base, ahora), true)
})

test('inactiva, archivada o de empresa suspendida no se regala', () => {
  assert.equal(promocionRegalable({ ...base, activo: false }, ahora), false)
  assert.equal(promocionRegalable({ ...base, archivada: true }, ahora), false)
  assert.equal(promocionRegalable({ ...base, company: { isActive: false } }, ahora), false)
})

test('el regalo de bienvenida NO tiene reglas de promoción: la ventana de vigencia no cuenta', () => {
  // Una promoción con fechas de venta vencidas o futuras sigue siendo regalable:
  // la única condición del regalo es abrir la cuenta por primera vez.
  const conFechas = {
    ...base,
    vigenciaDesde: new Date('2027-01-01'),
    vigenciaHasta: new Date('2026-12-01'),
  } as Parameters<typeof promocionRegalable>[0]
  assert.equal(promocionRegalable(conFechas, ahora), true)
})
