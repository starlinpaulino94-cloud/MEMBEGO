// La zona del PROCESO se fija en UTC, como en el despliegue, antes de tocar ninguna fecha.
process.env.TZ = 'UTC'

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { formatearFechaHora } from '../src/modules/orders/formato'
import { sinComentarios } from '../scripts/nucleo-sin-verticales.mjs'

/**
 * Los pedidos se muestran en hora dominicana aunque el servidor corra en UTC.
 *
 * Un pedido hecho a las 10:59 p. m. salía como «31 dic 2026, 2:59 a. m.»: cuatro horas y un día adelantado.
 */

/** 30 dic 2026, 10:59 p. m. en Santo Domingo (UTC−4 todo el año). */
const INSTANTE = '2026-12-31T02:59:00.000Z'

test('el proceso de la prueba corre de verdad en UTC', () => {
  assert.equal(new Date(INSTANTE).getHours(), 2)
  assert.equal(new Date(INSTANTE).getTimezoneOffset(), 0)
})

test('con el servidor en UTC, la fecha de un pedido sale en hora dominicana', () => {
  assert.equal(formatearFechaHora(new Date(INSTANTE)), '30 dic 2026, 10:59 p. m.')
})

test('acepta también la fecha en texto ISO', () => {
  assert.equal(formatearFechaHora(INSTANTE), '30 dic 2026, 10:59 p. m.')
})

test('no hay horario de verano: en julio la diferencia sigue siendo de cuatro horas', () => {
  assert.equal(formatearFechaHora('2026-07-01T03:30:00.000Z'), '30 jun 2026, 11:30 p. m.')
})

// `formato.ts` queda fuera: es donde viven los formatos, y los vigilan las pruebas de arriba.
test('fuera de formato.ts, ningún archivo de pedidos formatea fechas por su cuenta (el escáner y el cierre por QR lo hacían)', () => {
  const dir = join(process.cwd(), 'src/modules/orders')
  const propias = /\.toLocale(?:Date|Time)?String\(|Intl\.DateTimeFormat|\.toISOString\(\)\s*\.slice\(/
  const culpables = readdirSync(dir)
    .filter((f) => f.endsWith('.ts') && f !== 'formato.ts')
    .filter((f) => propias.test(sinComentarios(readFileSync(join(dir, f), 'utf8'))))
  assert.deepEqual(culpables, [], 'usa formatearFechaHora de ./formato')
})
