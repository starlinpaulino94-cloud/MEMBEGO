/**
 * El cron de entregas de pago: existe, está programado cada media hora y exige el secreto antes de barrer.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const leer = (f: string) => readFileSync(f, 'utf8')
const RUTA = leer('src/app/api/cron/entregas-pago/route.ts')
const MODULO = leer('src/modules/pagos/barrido-entregas.ts')

test('la ruta exige el secreto del cron ANTES de barrer', () => {
  assert.ok(RUTA.indexOf('autorizarCron(req)') >= 0)
  // Ni consultar a la pasarela ni barrer: las dos cosas van DESPUÉS de comprobar el secreto.
  for (const trabajo of ['conciliarCobrosWebEnDuda()', 'barridoEntregasDePago(']) {
    const donde = RUTA.indexOf(`await ${trabajo}`)
    assert.ok(donde >= 0, `la ruta ya no llama a ${trabajo}`)
    assert.ok(RUTA.indexOf('autorizarCron(req)') < donde, `${trabajo} corre antes de autorizar`)
  }
})

test('corre cada media hora por `schedules` (los `crons` del plan son diarios) y no está también en `crons`', () => {
  const vercel = JSON.parse(leer('vercel.json')) as {
    crons: { path: string }[]
    schedules: Record<string, { path: string; schedule: string; requestMethod: string }>
  }
  const c = Object.values(vercel.schedules).find((x) => x.path === '/api/cron/entregas-pago')
  assert.ok(c, 'falta en vercel.json')
  // Menos de 15 minutos haría fallar el despliegue en el plan actual.
  assert.equal(c.schedule, '*/30 * * * *')
  // Sin esto llegaría como POST y la ruta solo atiende GET.
  assert.equal(c.requestMethod, 'GET')
  assert.ok(!vercel.crons.some((x) => x.path === c.path), 'correría dos veces')
})

test('el barrido nunca toca la pasarela: reintenta la entrega, no recobra', () => {
  assert.doesNotMatch(MODULO, /cardnet|purchase|cobrar\(|autorizar/i)
  assert.match(MODULO, /reintentarEntrega\(/)
})

test('el aviso lleva clave estable (uno por empresa y día) y todo lo que escribe entra por su empresa', () => {
  assert.match(MODULO, /dedupeKey: claveDeAvisoDelDia\(companyId, ahora\)/)
  assert.match(MODULO, /notificarAdmins\(companyId,/)
})
