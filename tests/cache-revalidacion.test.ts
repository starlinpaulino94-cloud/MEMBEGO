/**
 * LA REVALIDACIÓN EN SEGUNDO PLANO NO SE QUEDA A MEDIAS (incidente P2028 de
 * `home-novedades-auto` y de las vitrinas públicas, 2026-12).
 *
 * Se ejercita el `unstable_cache` y el `after()` DE VERDAD de Next, con la
 * petición simulada: lo que importa es si la revalidación llega a `waitUntil`,
 * que es lo único que impide a la plataforma congelar la función con una
 * transacción abierta. Si una versión de Next cambia esto, la prueba lo dice.
 */
import './sin-server-only'
import 'next/dist/server/node-environment-baseline'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { workAsyncStorage } from 'next/dist/server/app-render/work-async-storage.external'
import { workUnitAsyncStorage } from 'next/dist/server/app-render/work-unit-async-storage.external'
import { AfterContext } from 'next/dist/server/after/after-context'
import { cacheProtegida } from '../src/lib/cache-revalidacion'
import { getHeroesAutomaticos } from '../src/modules/home/novedades-auto'
import * as vitrina from '../src/modules/marketplace/cached'
import { esMarcaUnica, getEmpresaPrincipal } from '../src/modules/marketplace/marcaUnica'
import { empresasConCapacidades, getCapacidadesEmpresa } from '../src/modules/capacidades/resolver'
import { badgesDeNavegacion } from '../src/modules/navegacion/badges'
import { getClienteCompaniesCached } from '../src/modules/cliente/queries'
import { getNavOcultoClienteCached } from '../src/modules/cliente/navDisponible'
import { totalesVitrina } from '../src/modules/home/vitrina'
import { getMigracionesPendientes } from '../src/modules/superadmin/migraciones'

// Nunca una base de verdad: las revalidaciones deben fallar rápido aquí.
process.env.DATABASE_URL = 'postgresql://nadie:nadie@127.0.0.1:1/ninguna'

type Entrada = { isStale: boolean; valor: unknown } | null

/** La caché de datos de Next, con una entrada en el estado pedido para cualquier clave. */
function cacheFalsa(entrada: Entrada) {
  const pedidas: string[] = []
  const guardadas: string[] = []
  const incrementalCache = {
    generateSimpleCacheKey: async (clave: string) => clave,
    get: async (clave: string) => {
      pedidas.push(clave)
      return (
        entrada && { isStale: entrada.isStale, value: { kind: 'FETCH', data: { body: JSON.stringify(entrada.valor) } } }
      )
    },
    set: async (_clave: string, dato: { data: { body: string } }) => {
      guardadas.push(dato.data.body)
    },
  }
  return { incrementalCache, pedidas, guardadas }
}

/** Corre `fn` como dentro de una petición de Next, con la caché en el estado pedido. */
async function enPeticion<T>(entrada: Entrada, fn: () => Promise<T>, { conWaitUntil = true } = {}) {
  const entregadas: Promise<unknown>[] = []
  const { incrementalCache, pedidas, guardadas } = cacheFalsa(entrada)
  const afterContext = new AfterContext({
    waitUntil: conWaitUntil ? (p: Promise<unknown>) => void entregadas.push(p) : undefined,
    onClose: () => {},
    onTaskError: undefined,
  })
  const workStore = { route: '/cliente/inicio', incrementalCache, afterContext }
  const peticion = { type: 'request', phase: 'render', url: { pathname: '/cliente/inicio', search: '' } }
  const valor = await workAsyncStorage.run(workStore as never, () => workUnitAsyncStorage.run(peticion as never, fn))
  return { valor, entregadas, guardadas, pedidas }
}

const OPCIONES = { revalidate: 120, tags: ['prueba'] }

test('con la caché vencida sirve lo anterior y entrega la revalidación a waitUntil hasta que termina', async () => {
  let terminar!: (v: string) => void
  const lectura = new Promise<string>((r) => (terminar = r))
  const { valor, entregadas, guardadas } = await enPeticion({ isStale: true, valor: 'viejo' }, () =>
    cacheProtegida(() => lectura, ['vencida'], OPCIONES)(),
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
    cacheProtegida(() => Promise.reject(new Error('sin base')), ['fallida'], OPCIONES)(),
  )
  assert.equal(valor, 'viejo')
  await Promise.all(entregadas)
})

test('con la caché fresca no se lee nada ni se alarga la petición', async () => {
  let lecturas = 0
  const { valor, entregadas } = await enPeticion({ isStale: false, valor: 'fresco' }, () =>
    cacheProtegida(async () => `lectura ${++lecturas}`, ['fresca'], OPCIONES)(),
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

test('los argumentos llegan a la lectura y forman parte de la clave', async () => {
  const leidas: string[] = []
  const leer = cacheProtegida(async (id: string) => void leidas.push(id), ['por-id'], OPCIONES)
  const a = await enPeticion({ isStale: true, valor: null }, () => leer('empresa-a'))
  const b = await enPeticion({ isStale: true, valor: null }, () => leer('empresa-b'))
  await Promise.all([...a.entregadas, ...b.entregadas])
  assert.deepEqual(leidas, ['empresa-a', 'empresa-b'])
  assert.notEqual(a.pedidas[0], b.pedidas[0], 'dos empresas compartirían la misma entrada de caché')
})

test('donde no se puede avisar a la plataforma, la lectura se sirve igual', async () => {
  const leer = cacheProtegida(async () => 'leido', ['sin-aviso'], OPCIONES)

  // Sin waitUntil (p. ej. un servidor propio mal montado), `after()` lanza.
  const enUnaPeticion = await enPeticion({ isStale: true, valor: 'viejo' }, leer, { conWaitUntil: false })
  assert.equal(enUnaPeticion.valor, 'viejo')

  // Fuera de una petición (un script) `after()` también lanza.
  const global_ = globalThis as { __incrementalCache?: unknown }
  global_.__incrementalCache = cacheFalsa(null).incrementalCache
  try {
    assert.equal(await leer(), 'leido')
  } finally {
    delete global_.__incrementalCache
  }
})

/**
 * Cada lectura cacheada que va a la base, con lo que habría guardado. Las que
 * dieron P2028 en producción están entre ellas.
 */
const LECTURAS: [string, unknown, () => Promise<unknown>][] = [
  ['getCompaniesPublic', [], () => vitrina.getCompaniesPublic()],
  ['getCompanyPublic', null, () => vitrina.getCompanyPublic('x')],
  ['getPromotionsPublic', [], () => vitrina.getPromotionsPublic()],
  ['getPromotionDetail', null, () => vitrina.getPromotionDetail('x')],
  ['getFeaturedPromotions', [], () => vitrina.getFeaturedPromotions()],
  ['getFeaturedCompanies', [], () => vitrina.getFeaturedCompanies()],
  ['getRecentCompanies', [], () => vitrina.getRecentCompanies()],
  ['getPlanesPublic', [], () => vitrina.getPlanesPublic()],
  ['getCategoriesPublic', [], () => vitrina.getCategoriesPublic()],
  ['getPlatformStats', {}, () => vitrina.getPlatformStats()],
  ['getResenasEmpresa', {}, () => vitrina.getResenasEmpresa('x')],
  ['getCompanyStats', null, () => vitrina.getCompanyStats('x')],
  ['getCatalogoPublicoDeEmpresa', [], () => vitrina.getCatalogoPublicoDeEmpresa('x')],
  ['getItemsPublicosPorIds', [], () => vitrina.getItemsPublicosPorIds('x', ['y'])],
  ['getCatalogoDeEmpresasRelacionadas', [], () => vitrina.getCatalogoDeEmpresasRelacionadas('x')],
  ['getCatalogoPublicoGlobal', {}, () => vitrina.getCatalogoPublicoGlobal()],
  ['getItemCatalogoPublico', null, () => vitrina.getItemCatalogoPublico('x', 'y')],
  ['esMarcaUnica', false, () => esMarcaUnica()],
  ['getEmpresaPrincipal', null, () => getEmpresaPrincipal()],
  ['getCapacidadesEmpresa', { activas: [] }, () => getCapacidadesEmpresa('x')],
  ['empresasConCapacidades', [], () => empresasConCapacidades(['x'], [])],
  ['getClienteCompaniesCached', [], () => getClienteCompaniesCached('x')],
  ['getNavOcultoClienteCached', [], () => getNavOcultoClienteCached('x', 'y')],
  ['totalesVitrina', {}, () => totalesVitrina()],
  ['getMigracionesPendientes', [], () => getMigracionesPendientes()],
]

for (const [nombre, guardado, leer] of LECTURAS) {
  test(`${nombre}: la revalidación llega a waitUntil`, async (t) => {
    t.mock.method(console, 'error', () => {})
    t.mock.method(console, 'warn', () => {})
    const { entregadas } = await enPeticion({ isStale: true, valor: guardado }, leer)
    assert.equal(entregadas.length, 1)
    await Promise.all(entregadas)
  })
}

test('los contadores del menú revalidan protegidos, los cinco', async (t) => {
  t.mock.method(console, 'error', () => {})
  const { entregadas } = await enPeticion({ isStale: true, valor: 0 }, () => badgesDeNavegacion('SUPERADMIN', 'x'))
  assert.equal(entregadas.length, 5)
  await Promise.all(entregadas)
})

/** Todo el código de `src/`, sin comentarios. */
function fuentes(dir = 'src'): [string, string][] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e): [string, string][] => {
    const ruta = join(dir, e.name).replaceAll('\\', '/')
    if (e.isDirectory()) return fuentes(ruta)
    if (!/\.tsx?$/.test(e.name)) return []
    const codigo = readFileSync(ruta, 'utf8').replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '')
    return [[ruta, codigo]]
  })
}

const ENVOLTORIO = 'src/lib/cache-revalidacion.ts'

test('nadie usa unstable_cache a pelo: su revalidación puede quedarse a medias', () => {
  const sueltos = fuentes()
    .filter(([ruta, codigo]) => ruta !== ENVOLTORIO && /\bunstable_cache\b/.test(codigo))
    .map(([ruta]) => ruta)
  assert.deepEqual(sueltos, [], 'usa cacheProtegida de @/lib/cache-revalidacion')
})

test('cada lectura cacheada tiene una clave propia', () => {
  // La función que ve Next es la del envoltorio, igual para todas: dos lecturas
  // con la misma clave se pisarían la entrada.
  let llamadas = 0
  const claves: string[] = []
  for (const [ruta, codigo] of fuentes()) {
    if (ruta === ENVOLTORIO) continue
    llamadas += codigo.match(/\bcacheProtegida\(/g)?.length ?? 0
    for (const [, clave] of codigo.matchAll(/\[\s*'([^'\]]+)'[^\]]*\]\s*,\s*\{\s*revalidate\b/g)) claves.push(clave)
  }
  assert.equal(claves.length, llamadas, 'hay una llamada cuya clave esta prueba no sabe leer')
  assert.deepEqual(claves.filter((c, i) => claves.indexOf(c) !== i), [])
})
