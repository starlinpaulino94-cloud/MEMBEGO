/**
 * LA REVALIDACIÓN EN SEGUNDO PLANO NO SE QUEDA A MEDIAS (incidente P2028 de
 * `home-novedades-auto`, 2026-12).
 *
 * Se ejercita el `unstable_cache` y el `after()` DE VERDAD de Next, con la
 * petición simulada: lo que importa es si la revalidación llega a `waitUntil`,
 * que es lo único que impide a la plataforma congelar la función con una
 * transacción abierta. Si una versión de Next cambia esto, la prueba lo dice.
 */
import 'next/dist/server/node-environment-baseline'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { workAsyncStorage } from 'next/dist/server/app-render/work-async-storage.external'
import { workUnitAsyncStorage } from 'next/dist/server/app-render/work-unit-async-storage.external'
import { AfterContext } from 'next/dist/server/after/after-context'
import { leerConCacheProtegida } from '../src/lib/cache-revalidacion'
import { getHeroesAutomaticos } from '../src/modules/home/novedades-auto'

// Nunca una base de verdad: la revalidación de getHeroesAutomaticos debe fallar rápido aquí.
process.env.DATABASE_URL = 'postgresql://nadie:nadie@127.0.0.1:1/ninguna'

type Entrada = { isStale: boolean; valor: unknown } | null

/** Corre `fn` como dentro de una petición de Next, con la caché en el estado pedido. */
async function enPeticion<T>(entrada: Entrada, fn: () => Promise<T>) {
  const entregadas: Promise<unknown>[] = []
  const guardadas: string[] = []
  const incrementalCache = {
    generateSimpleCacheKey: async (clave: string) => clave,
    get: async () =>
      entrada && { isStale: entrada.isStale, value: { kind: 'FETCH', data: { body: JSON.stringify(entrada.valor) } } },
    set: async (_clave: string, dato: { data: { body: string } }) => {
      guardadas.push(dato.data.body)
    },
  }
  const afterContext = new AfterContext({
    waitUntil: (p: Promise<unknown>) => void entregadas.push(p),
    onClose: () => {},
    onTaskError: undefined,
  })
  const workStore = { route: '/cliente/inicio', incrementalCache, afterContext }
  const peticion = { type: 'request', phase: 'render', url: { pathname: '/cliente/inicio', search: '' } }
  const valor = await workAsyncStorage.run(workStore as never, () => workUnitAsyncStorage.run(peticion as never, fn))
  return { valor, entregadas, guardadas }
}

const OPCIONES = { revalidate: 120, tags: ['prueba'] }

test('con la caché vencida sirve lo anterior y entrega la revalidación a waitUntil hasta que termina', async () => {
  let terminar!: (v: string) => void
  const lectura = new Promise<string>((r) => (terminar = r))
  const { valor, entregadas, guardadas } = await enPeticion({ isStale: true, valor: 'viejo' }, () =>
    leerConCacheProtegida(() => lectura, ['vencida'], OPCIONES),
  )

  assert.equal(valor, 'viejo', 'la persona no espera a la revalidación')
  assert.equal(entregadas.length, 1, 'nadie le dijo a la plataforma que la revalidación seguía en curso')

  let resuelta = false
  const fin = entregadas[0].then(() => (resuelta = true))
  await new Promise((r) => setImmediate(r))
  assert.equal(resuelta, false, 'waitUntil se dio por cumplido con la lectura todavía abierta')

  terminar('nuevo')
  await fin
  assert.deepEqual(guardadas, [JSON.stringify('nuevo')])
})

test('una revalidación que falla no rompe la petición ni deja un rechazo suelto', async (t) => {
  t.mock.method(console, 'error', () => {})
  const { valor, entregadas } = await enPeticion({ isStale: true, valor: 'viejo' }, () =>
    leerConCacheProtegida(() => Promise.reject(new Error('sin base')), ['fallida'], OPCIONES),
  )
  assert.equal(valor, 'viejo')
  await Promise.all(entregadas)
})

test('con la caché fresca no se lee nada ni se alarga la petición', async () => {
  let lecturas = 0
  const { valor, entregadas } = await enPeticion({ isStale: false, valor: 'fresco' }, () =>
    leerConCacheProtegida(async () => `lectura ${++lecturas}`, ['fresca'], OPCIONES),
  )
  assert.equal(valor, 'fresco')
  assert.equal(lecturas, 0)
  assert.equal(entregadas.length, 0)
})

test('la cola automática del inicio revalida protegida', async (t) => {
  t.mock.method(console, 'error', () => {})
  const { valor, entregadas } = await enPeticion({ isStale: true, valor: [] }, () => getHeroesAutomaticos('app'))
  assert.deepEqual(valor, [])
  assert.equal(entregadas.length, 1)
  await Promise.all(entregadas)
})
