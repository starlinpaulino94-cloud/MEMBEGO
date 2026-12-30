import { test } from 'node:test'
import assert from 'node:assert/strict'
import { normalizarMarcaTarjeta } from '@/components/membresia/LogoMarcaTarjeta'

test('normalizarMarcaTarjeta reconoce variantes de Mastercard', () => {
  assert.equal(normalizarMarcaTarjeta('MASTERCARD'), 'mastercard')
  assert.equal(normalizarMarcaTarjeta('Master Card'), 'mastercard')
  assert.equal(normalizarMarcaTarjeta('  mastercard debit '), 'mastercard')
  assert.equal(normalizarMarcaTarjeta('MC'), 'mastercard')
  assert.equal(normalizarMarcaTarjeta('mc debit'), 'mastercard')
})

test('normalizarMarcaTarjeta reconoce variantes de Visa', () => {
  assert.equal(normalizarMarcaTarjeta('VISA'), 'visa')
  assert.equal(normalizarMarcaTarjeta('Visa Debit'), 'visa')
  assert.equal(normalizarMarcaTarjeta('  visa  '), 'visa')
})

test('normalizarMarcaTarjeta devuelve null para marcas no reconocidas o vacías', () => {
  assert.equal(normalizarMarcaTarjeta('AMEX'), null)
  assert.equal(normalizarMarcaTarjeta(''), null)
  assert.equal(normalizarMarcaTarjeta(null), null)
  assert.equal(normalizarMarcaTarjeta(undefined), null)
})
