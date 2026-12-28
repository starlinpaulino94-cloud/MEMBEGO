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
import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { workAsyncStorage } from 'next/dist/server/app-render/work-async-storage.external'
import { workUnitAsyncStorage } from 'next/dist/server/app-render/work-unit-async-storage.external'
import { AfterContext } from 'next/dist/server/after/after-context'
import { cacheProtegida } from '../src/lib/cache-revalidacion'
import { getHeroesAutomaticos, leerPiezasPublicas } from '../src/modules/home/novedades-auto'
import * as vitrina from '../src/modules/marketplace/cached'
import { esMarcaUnica, getEmpresaPrincipal } from '../src/modules/marketplace/marcaUnica'
import { empresasConCapacidades, getCapacidadesEmpresa } from '../src/modules/capacidades/resolver'
import { badgesDeNavegacion } from '../src/modules/navegacion/badges'
import { getClienteCompaniesCached } from '../src/modules/cliente/queries'
import { getNavOcultoClienteCached } from '../src/modules/cliente/navDisponible'
import { totalesVitrina } from '../src/modules/home/vitrina'
import { getMigracionesPendientes } from '../src/modules/superadmin/migraciones'
import { getUmbralesRetencion } from '../src/modules/riesgo/umbrales'
import { resolverUmbrales } from '../src/modules/riesgo/semaforo'
import { capacidadesDeEmpresa } from '../src/modules/capacidades/catalogo'
import { GET as estadisticas } from '../src/app/api/stats/route'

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

test('los argumentos llegan a la lectura y forman parte de la clave', async () => {
  const leidas: string[] = []
  const leer = cacheProtegida(async (id: string) => void leidas.push(id), ['por-id'], OPCIONES)
  const a = await enPeticion({ isStale: true, valor: null }, () => leer('empresa-a'))
  const b = await enPeticion({ isStale: true, valor: null }, () => leer('empresa-b'))
  await Promise.all([...a.entregadas, ...b.entregadas])
  assert.deepEqual(leidas, ['empresa-a', 'empresa-b'])
  assert.notEqual(a.pedidas[0], b.pedidas[0], 'dos empresas compartirían la misma entrada de caché')
})

test('si la lectura falla sin nada guardado, se sirve la reserva y no se guarda', async () => {
  const leer = cacheProtegida(async (): Promise<string> => Promise.reject(new Error('sin base')), ['reserva'], {
    ...OPCIONES,
    siFalla: () => 'reserva',
  })
  const { valor, guardadas } = await enPeticion(null, leer)
  assert.equal(valor, 'reserva')
  assert.deepEqual(guardadas, [])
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

const SIN_CAPACIDADES_LEIDAS = capacidadesDeEmpresa({ type: null, tipoNegocioCodigo: null, capacidades: null })
/** La lectura no tiene nada que devolver: el fallo llega a quien la pidió. */
const LANZA = Symbol('lanza')

/**
 * Cada lectura cacheada que va a la base: lo que habría guardado, cómo se pide y
 * qué recibe quien la pide si la base falla y no había nada guardado.
 */
const LECTURAS: [string, unknown, () => Promise<unknown>, unknown][] = [
  ['getCompaniesPublic', [], () => vitrina.getCompaniesPublic(), []],
  ['getCompanyPublic', null, () => vitrina.getCompanyPublic('x'), null],
  ['getPromotionsPublic', [], () => vitrina.getPromotionsPublic(), []],
  ['getPromotionDetail', null, () => vitrina.getPromotionDetail('x'), null],
  ['getFeaturedPromotions', [], () => vitrina.getFeaturedPromotions(), []],
  ['getFeaturedCompanies', [], () => vitrina.getFeaturedCompanies(), []],
  ['getRecentCompanies', [], () => vitrina.getRecentCompanies(), []],
  ['getPlanesPublic', [], () => vitrina.getPlanesPublic(), []],
  ['getCategoriesPublic', [], () => vitrina.getCategoriesPublic(), []],
  [
    'getPlatformStats',
    {},
    () => vitrina.getPlatformStats(),
    { empresas: 0, membresiasActivas: 0, promocionesVigentes: 0, ciudades: 0 },
  ],
  ['getResenasEmpresa', {}, () => vitrina.getResenasEmpresa('x'), { promedio: null, total: 0, comentarios: [] }],
  ['getCompanyStats', null, () => vitrina.getCompanyStats('x'), null],
  ['getCatalogoPublicoDeEmpresa', [], () => vitrina.getCatalogoPublicoDeEmpresa('x'), []],
  ['getItemsPublicosPorIds', [], () => vitrina.getItemsPublicosPorIds('x', ['y']), []],
  ['getCatalogoDeEmpresasRelacionadas', [], () => vitrina.getCatalogoDeEmpresasRelacionadas('x'), []],
  ['getCatalogoPublicoGlobal', {}, () => vitrina.getCatalogoPublicoGlobal(), { items: [], hayMas: false }],
  ['getItemCatalogoPublico', null, () => vitrina.getItemCatalogoPublico('x', 'y'), null],
  ['esMarcaUnica', false, () => esMarcaUnica(), false],
  ['getEmpresaPrincipal', null, () => getEmpresaPrincipal(), null],
  [
    'getCapacidadesEmpresa',
    { activas: [] },
    () => getCapacidadesEmpresa('x'),
    {
      categoria: SIN_CAPACIDADES_LEIDAS.categoria,
      activas: [...SIN_CAPACIDADES_LEIDAS.activas],
      navegacionV2: SIN_CAPACIDADES_LEIDAS.activas.has('NAVEGACION_V2'),
    },
  ],
  ['empresasConCapacidades', [], () => empresasConCapacidades(['x'], []), LANZA],
  ['getClienteCompaniesCached', [], () => getClienteCompaniesCached('x'), LANZA],
  ['getNavOcultoClienteCached', [], () => getNavOcultoClienteCached('x', 'y'), []],
  ['totalesVitrina', {}, () => totalesVitrina(), { empresas: 0, planes: 0 }],
  ['getMigracionesPendientes', [], () => getMigracionesPendientes(), []],
  ['getUmbralesRetencion', {}, () => getUmbralesRetencion('x'), resolverUmbrales(null)],
  ['getHeroesAutomaticos', [], () => getHeroesAutomaticos('app'), LANZA],
  [
    '/api/stats',
    {},
    async () => (await estadisticas()).json(),
    { empresas: 0, clientes: 0, membresiasActivas: 0, visitas: 0 },
  ],
]

function callar(t: TestContext) {
  t.mock.method(console, 'error', () => {})
  t.mock.method(console, 'warn', () => {})
}

for (const [nombre, guardado, leer, siFalla] of LECTURAS) {
  test(`${nombre}: una revalidación que falla llega a waitUntil y deja lo que había`, async (t) => {
    callar(t)
    const { entregadas, guardadas } = await enPeticion({ isStale: true, valor: guardado }, leer)
    assert.equal(entregadas.length, 1)
    await Promise.all(entregadas)
    assert.deepEqual(guardadas, [], 'el fallo pisó lo que había en la caché')
  })

  test(`${nombre}: sin nada guardado, el fallo no entra en la caché`, async (t) => {
    callar(t)
    const pedir = () => enPeticion(null, leer)
    if (siFalla === LANZA) return void (await assert.rejects(pedir))
    const { valor, guardadas } = await pedir()
    assert.deepEqual(guardadas, [], 'la respuesta de un fallo quedó guardada como buena')
    assert.deepEqual(valor, siFalla)
  })
}

/**
 * Un Prisma que responde vacío a todo menos a `modelo.operación`, que falla: lo
 * normal en producción no es la base caída, es UNA consulta sin conexión libre.
 */
function prismaConUnFallo(t: TestContext, falla: string) {
  const global_ = globalThis as { prisma?: unknown }
  const antes = global_.prisma
  const modelo = (nombre: string) =>
    new Proxy(
      {},
      {
        get: (_, op: string) => async () => {
          if (`${nombre}.${op}` === falla) throw new Error('sin conexión libre')
          if (op === 'findMany') return nombre === 'catalogItem' || nombre === 'deal' ? [{ companyId: 'e' }] : []
          return op === 'count' ? 0 : null
        },
      },
    )
  const tx = new Proxy({}, { get: (_, n: string) => (n.startsWith('$') ? async () => [] : modelo(n)) })
  global_.prisma = { $transaction: async (fn: (tx: unknown) => unknown) => fn(tx) }
  t.after(() => void (global_.prisma = antes))
}

test('vitrina de una empresa: si falla solo la capacidad, no se guarda «sin catálogo»', async (t) => {
  callar(t)
  prismaConUnFallo(t, 'company.findMany')
  const { valor, guardadas } = await enPeticion(null, () => vitrina.getCatalogoPublicoDeEmpresa('e'))
  assert.deepEqual(valor, [])
  assert.deepEqual(guardadas, [])
})

for (const falla of ['deal.findMany', 'catalogItem.findMany']) {
  test(`carrusel del inicio: si falla solo ${falla}, no se guarda a medias`, async (t) => {
    callar(t)
    prismaConUnFallo(t, falla)
    await assert.rejects(() => enPeticion(null, () => getHeroesAutomaticos('app')), /sin conexión libre/)
  })
}

test('el panel del carrusel, que no se guarda, sigue con los orígenes que respondan', async (t) => {
  callar(t)
  prismaConUnFallo(t, 'deal.findMany')
  assert.deepEqual(await leerPiezasPublicas('app'), [])
})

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
