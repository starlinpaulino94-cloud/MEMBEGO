/**
 * ENDURECER ACCESOS (tarjeta 5.5): contraseñas de negocio de 8 como mínimo, tope de mensajes a soporte y contadores de
 * vistas frenados en el servidor.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { mensajeContrasenaCorta, minimoContrasena } from '../src/lib/contrasena'
import { compartidoLimiter, ticketLimiter, vistaLimiter } from '../src/lib/rate-limit'

const src = (ruta: string) => readFileSync(join(process.cwd(), 'src', ruta), 'utf8')

test('un cliente, 6; cualquier cuenta de negocio, 8; sin rol conocido, lo de un cliente', () => {
  assert.equal(minimoContrasena('CLIENTE'), 6)
  assert.equal(minimoContrasena(null), 6)
  for (const r of ['SUPERADMIN', 'ADMINISTRADOR', 'GERENTE', 'CAJERO', 'EMPLEADO', 'VENDEDOR']) assert.equal(minimoContrasena(r), 8, r)
  assert.equal(mensajeContrasenaCorta(8), 'La contraseña debe tener al menos 8 caracteres.')
})

test('donde el servidor crea o cambia una cuenta de negocio, exige el mínimo de negocio', () => {
  for (const ruta of [
    'modules/registro/empresaActions.ts',
    'modules/empresas/actions.ts',
    'modules/admin/actions.ts',
    'modules/admin/invitacionActions.ts',
    'modules/superadmin/usuariosActions.ts',
  ]) {
    assert.match(src(ruta), /\.length < MINIMO_NEGOCIO/, ruta)
    assert.doesNotMatch(src(ruta), /\.length < 6\b/, ruta)
  }
})

test('los topes cortan en su número y no mezclan personas ni publicaciones', async () => {
  const llenar = async (freno: (id: string) => Promise<boolean>, id: string, n: number) => {
    for (let i = 0; i < n; i++) assert.equal(await freno(id), true, `${id} intento ${i + 1}`)
    assert.equal(await freno(id), false, `${id} de más`)
  }
  const n = Date.now().toString(36)
  await llenar(ticketLimiter, `persona-${n}`, 10)
  assert.equal(await ticketLimiter(`otra-${n}`), true)
  await llenar(vistaLimiter, `1.2.3.4:${n}`, 10)
  assert.equal(await vistaLimiter(`1.2.3.4:otra-${n}`), true)
  await llenar(compartidoLimiter, `1.2.3.4:${n}`, 5)
})

test('todo camino para abrir o responder un ticket como cliente pasa por el tope', () => {
  assert.equal(src('modules/soporte/actions.ts').match(/await ticketLimiter\(/g)?.length, 2)
  assert.match(src('app/api/v1/cliente/ayuda/route.ts'), /await ticketLimiter\(/)
})
