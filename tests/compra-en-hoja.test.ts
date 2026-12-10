/**
 * COMPRA EN HOJA · los mismos estados que la página de pago, y sin quedarse
 * colgada.
 *
 * La hoja de Planes y la página `/membresia/[id]` cobran la misma compra.
 * Cuando cada una decidía por su cuenta qué estados «esperan pago», la hoja
 * olvidó PENDIENTE_PAGO: quien ya había enviado su comprobante tocaba
 * «Seleccionar este plan» y recibía «esta compra ya no está pendiente de pago».
 *
 * Ejecutar: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ESTADOS_QUE_ESPERAN_PAGO, esperaPagoInicial } from '../src/modules/membresia/esperaPago'

function fuente(...ruta: string[]): string {
  return readFileSync(join(__dirname, '..', ...ruta), 'utf8')
    .replace(/\r\n/g, '\n')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1')
}

test('esperan pago: pendiente, comprobante enviado y rechazada', () => {
  assert.deepEqual([...ESTADOS_QUE_ESPERAN_PAGO], ['PENDIENTE', 'PENDIENTE_PAGO', 'RECHAZADA'])
  assert.equal(esperaPagoInicial('PENDIENTE_PAGO'), true)
})

test('lo ya pagado o terminado no vuelve a pedir dinero', () => {
  for (const estado of ['ACTIVA', 'VENCIDA', 'CANCELADA', 'SUSPENDIDA']) {
    assert.equal(esperaPagoInicial(estado), false, estado)
  }
})

test('la hoja y la página usan la MISMA lista', () => {
  const hoja = fuente('src', 'modules', 'membresia', 'pagoEnHoja.ts')
  const pagina = fuente('src', 'app', '(cliente)', 'membresia', '[membresiaId]', 'page.tsx')
  assert.match(hoja, /esperaPagoInicial\(membership\.estado\)/)
  assert.match(pagina, /esperaPagoInicial\(membership\.estado\)/)
  // Ninguna vuelve a escribir la lista a mano.
  assert.doesNotMatch(hoja, /estado !== 'PENDIENTE'/)
  assert.doesNotMatch(pagina, /\['PENDIENTE', 'PENDIENTE_PAGO', 'RECHAZADA'\]/)
})

test('si la carga falla por red, la hoja lo dice en vez de quedarse cargando', () => {
  const src = fuente('src', 'components', 'cliente', 'CompraEnHoja.tsx')
  const i = src.indexOf('cargarPagoEnHoja(membershipId)')
  const efecto = src.slice(i, src.indexOf('return () =>', i))
  assert.match(efecto, /\.catch\(/)
  assert.match(efecto, /error: '/)
})
