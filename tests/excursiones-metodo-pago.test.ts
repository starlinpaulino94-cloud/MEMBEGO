import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  ERROR_METODO_DE_PAGO,
  PAGO_EN_DESTINO,
  rechazoDeMetodoDePago,
} from '../src/modules/excursiones/reservas/metodo-pago'

/** Quien reserva una excursión no puede declararse pagado: solo se acepta pagar en el punto de salida. */

test('se acepta pagar en destino, y no decir nada equivale a eso', () => {
  for (const v of [PAGO_EN_DESTINO, undefined, null, '']) assert.equal(rechazoDeMetodoDePago(v), null)
})

test('se rechaza cualquier otra cosa, no solo el nombre que tuvo el pago simulado', () => {
  for (const v of ['ONLINE_SIMULADO', 'online_simulado', 'TARJETA_SIMULADA', 'TARJETA', 'PAGADA', ' DESTINO', 'destino', true, 1, {}, ['DESTINO']])
    assert.equal(rechazoDeMetodoDePago(v), ERROR_METODO_DE_PAGO, `debe rechazar ${JSON.stringify(v)}`)
})

test('el código de la app ya no nombra el pago simulado', () => {
  const src = join(__dirname, '..', 'src')
  const culpables = (readdirSync(src, { recursive: true }) as string[])
    .filter((f) => /\.tsx?$/.test(f))
    .filter((f) => /ONLINE_SIMULADO|TARJETA_SIMULADA|PasarelaSimulada/.test(readFileSync(join(src, f), 'utf8')))
  assert.deepEqual(culpables, [])
})
