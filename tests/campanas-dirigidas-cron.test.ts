/** El cron de campañas programadas: cada media hora, con el secreto por delante; la hora que se escribe es la del negocio. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { claveDedup } from '../src/modules/jobs/cola'

const leer = (f: string) => readFileSync(f, 'utf8')

test('corre cada media hora y exige el secreto antes de enviar', () => {
  const { schedules } = JSON.parse(leer('vercel.json')) as { schedules: Record<string, { path: string; schedule: string; requestMethod: string }> }
  assert.deepEqual(schedules.campanas, { schedule: '*/30 * * * *', path: '/api/cron/campanas', requestMethod: 'GET' })
  const ruta = leer('src/app/api/cron/campanas/route.ts')
  assert.ok(ruta.indexOf('autorizarCron(req)') > 0 && ruta.indexOf('autorizarCron(req)') < ruta.indexOf('await activarCampanasProgramadas()'))
})

test('volver a activar una campaña es otro trabajo de la cola; repetir el mismo lote, no', () => {
  const lote = { tipo: 'campana-dirigida', companyId: 'e', campanaId: 'c', desde: 0 } as const
  assert.notEqual(claveDedup({ ...lote, activacion: 'a' }), claveDedup({ ...lote, activacion: 'b' }))
  assert.equal(claveDedup({ ...lote, activacion: 'a' }), claveDedup({ ...lote, activacion: 'a' }))
})

test('la hora escrita se lee en la zona del negocio', () => {
  assert.match(leer('src/modules/geo/segmentacion/actions.ts'), /utcDesdeLocal\(local\[1\]!, local\[2\]!, zonaSegura\(/)
})
