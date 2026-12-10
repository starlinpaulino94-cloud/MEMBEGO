/**
 * DETALLE DE PROMOCIÓN · el permiso no se cachea.
 *
 * El detalle se cachea 120 s para todos los visitantes. Mientras el permiso de
 * ver una promoción privada o «solo por desbloqueo» se decidía DENTRO de la
 * función cacheada, la respuesta del primer visitante valía para todos: quien
 * había desbloqueado la promoción recibía «no existe» (y el enlace de su aviso
 * no abría), o al revés, cualquiera con el enlace veía la ficha oculta. Y la
 * app móvil, que entra con Bearer y no con cookies, recibía siempre 404.
 *
 * Lo que se vigila aquí:
 *  1. La decisión de quién puede ver qué.
 *  2. Que la mitad cacheada no pregunte por el visitante.
 *  3. Que la API móvil diga quién mira.
 *
 * Ejecutar: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { accesoDePromocion, puedeVerSegunAcceso } from '../src/modules/marketplace/acceso-promocion'

function fuente(...ruta: string[]): string {
  return readFileSync(join(__dirname, '..', ...ruta), 'utf8')
    .replace(/\r\n/g, '\n')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1')
}

const nadie = { esMiembro: false, tieneDesbloqueo: false }
const miembro = { esMiembro: true, tieneDesbloqueo: false }
const desbloqueado = { esMiembro: true, tieneDesbloqueo: true }

test('la visibilidad guardada se clasifica en tres accesos', () => {
  assert.equal(accesoDePromocion('publica'), 'publica')
  assert.equal(accesoDePromocion('privada'), 'privada')
  assert.equal(accesoDePromocion('desbloqueo'), 'desbloqueo')
  assert.equal(accesoDePromocion(null), 'publica')
})

test('una pública la ve cualquiera, con o sin sesión', () => {
  assert.equal(puedeVerSegunAcceso('publica', nadie), true)
  assert.equal(puedeVerSegunAcceso('publica', miembro), true)
})

test('una privada solo la ve quien tiene ficha en la empresa', () => {
  assert.equal(puedeVerSegunAcceso('privada', nadie), false)
  assert.equal(puedeVerSegunAcceso('privada', miembro), true)
})

test('una «solo por desbloqueo» exige ficha Y desbloqueo vigente', () => {
  assert.equal(puedeVerSegunAcceso('desbloqueo', nadie), false)
  assert.equal(puedeVerSegunAcceso('desbloqueo', miembro), false)
  assert.equal(puedeVerSegunAcceso('desbloqueo', desbloqueado), true)
  // Un desbloqueo sin ficha no existe; si llegara, no abre nada.
  assert.equal(puedeVerSegunAcceso('desbloqueo', { esMiembro: false, tieneDesbloqueo: true }), false)
})

test('lo que se cachea del detalle no pregunta quién mira', () => {
  const src = fuente('src', 'modules', 'marketplace', 'queries.ts')
  const i = src.indexOf('export async function getPromotionDetailBase')
  assert.ok(i > 0, 'no se encontró getPromotionDetailBase')
  const cuerpo = src.slice(i, src.indexOf('\nexport async function puedeVerPromocion', i))
  assert.ok(cuerpo.length > 0)
  assert.doesNotMatch(cuerpo, /getUser|supabaseId|desbloqueoHabilitado/)
})

test('la caché guarda solo los datos; el permiso se decide fuera', () => {
  const src = fuente('src', 'modules', 'marketplace', 'cached.ts')
  const i = src.indexOf('export async function getPromotionDetail(')
  const cuerpo = src.slice(i, src.indexOf('\nexport async function', i + 10))
  assert.match(cuerpo, /unstable_cache\(\s*\(\) => q\.getPromotionDetailBase\(promotionId\)/)
  assert.doesNotMatch(cuerpo, /q\.getPromotionDetail\(/)
  // La clave cambió con la forma de lo guardado: la caché sobrevive al despliegue.
  assert.match(cuerpo, /'mk-promotion-base'/)
  // El permiso va DESPUÉS de leer la caché, no dentro.
  assert.ok(cuerpo.indexOf('q.puedeVerPromocion(') > cuerpo.indexOf('await fn()'))
})

test('la app móvil dice quién mira: entra con Bearer, sin cookies', () => {
  const api = fuente('src', 'app', 'api', 'v1', 'cliente', 'promociones', '[id]', 'route.ts')
  assert.match(api, /getPromotionDetail\(id, \{ supabaseId: user\.supabaseId \}\)/)
})
