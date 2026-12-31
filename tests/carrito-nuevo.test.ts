import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  anotarPrecios,
  armarFilas,
  avisosDelCarrito,
  cuentaDeFila,
  elegir,
  elegirSolo,
  formasDePago,
  juntarNombres,
  montoDelPedido,
  porTienda,
  esCodigoDeCarrito,
  leerEleccion,
  pasarAlCarrito,
  ponerOfertas,
  precioDeUna,
  primerNombre,
  textoDeExistencias,
  topeDeCantidad,
  totales,
  type ArticuloDelCarrito,
  type TiendaAlDetalle,
} from '../src/modules/checkout/carrito-nuevo'
import { cambiarOpcion, CARRITO_VACIO, lineasDe, quitarVarios, type Carrito } from '../src/modules/checkout/domain'

/** EL CARRITO DEL DISEÑO NUEVO · reglas puras. Que cobre lo mismo que el servidor está en `tests/postgres/carrito-nuevo.db.test.ts`. */

const oferta = (dealId: string, ahorro: number, extra: Partial<{ soloNuevos: boolean; termina: string | null }> = {}) => ({ dealId, ahorro, dias: 3, termina: null, soloNuevos: false, ...extra })
const articulo = (x: Partial<ArticuloDelCarrito> = {}): ArticuloDelCarrito => ({
  itemId: 'i', nombre: 'Taza', opcion: null, opciones: [], imagen: null, href: '/x', servicio: false, categoria: null, moneda: 'DOP', precio: 100, antes: null, ofertas: [], nota: null, quedan: null, ...x,
})
const carrito = (n: Record<string, Record<string, number>>): Carrito => ({
  v: 1,
  negocios: Object.fromEntries(Object.entries(n).map(([s, ls]) => [s, Object.entries(ls).map(([varianteId, cantidad]) => ({ varianteId, cantidad }))])),
})
const tienda = (slug: string, r: Record<string, ArticuloDelCarrito | null>): TiendaAlDetalle => ({
  slug, nombre: slug, renglones: Object.entries(r).map(([varianteId, a]) => ({ varianteId, articulo: a, problema: a ? null : 'Ya no está disponible' })),
})
const armar = (c: Carrito, ts: TiendaAlDetalle[], fuera: string[] = []) => armarFilas(c, ts, new Set(Object.values(c.negocios).flatMap((l) => l.map((x) => x.varianteId))), fuera)

test('la oferta rebaja UNA unidad, y el porcentaje es el del renglón entero', () => {
  const [f] = armar(carrito({ a: { v1: 3 } }), [tienda('a', { v1: articulo({ ofertas: [oferta('d', 20)] }) })])
  assert.deepEqual(cuentaDeFila(f.articulo!, 3), { normal: 300, paga: 280, porcentaje: 7 })
  assert.deepEqual(cuentaDeFila(f.articulo!, 1), { normal: 100, paga: 80, porcentaje: 20 })
})

test('sin oferta se tacha el «antes» del negocio; con oferta, el precio de catálogo', () => {
  const sin = ponerOfertas([{ slug: 'a', varianteId: 'v', cantidad: 2, articulo: articulo({ antes: 125 }), problema: null }])[0].articulo!
  assert.deepEqual(cuentaDeFila(sin, 2), { normal: 250, paga: 200, porcentaje: 20 })
  const con = ponerOfertas([{ slug: 'a', varianteId: 'v', cantidad: 1, articulo: articulo({ antes: 125, ofertas: [oferta('d', 10)] }), problema: null }])[0].articulo!
  assert.deepEqual(cuentaDeFila(con, 1), { normal: 100, paga: 90, porcentaje: 10 })
})

test('de «solo clientes nuevos» entra UNA por negocio, y al desmarcar la que la tenía pasa a la otra', () => {
  const c = carrito({ a: { v1: 1, v2: 1 }, b: { v3: 1 } })
  const nueva = (id: string, n: number) => articulo({ ofertas: [oferta(id, n, { soloNuevos: true })] })
  const ts = [tienda('a', { v1: nueva('d1', 30), v2: nueva('d2', 10) }), tienda('b', { v3: nueva('d3', 5) })]
  const ahorros = (fuera: string[]) => armar(c, ts, fuera).map((f) => f.articulo!.oferta?.ahorro ?? 0)
  assert.deepEqual(ahorros([]), [30, 0, 5])
  assert.deepEqual(ahorros(['v1']), [30, 10, 5], 'lo desmarcado enseña lo que costaría solo')
})

test('dos monedas no se suman', () => {
  const fs = armar(carrito({ a: { v1: 2, v2: 1 } }), [tienda('a', { v1: articulo(), v2: articulo({ moneda: 'USD', precio: 15 }) })])
  assert.deepEqual(totales(fs), [{ moneda: 'DOP', normal: 200, paga: 200 }, { moneda: 'USD', normal: 15, paga: 15 }])
})

test('lo que ya no existe sale para poder quitarlo; lo que todavía no se preguntó, no sale', () => {
  const c = carrito({ a: { v1: 1, v2: 1, v3: 1 } })
  const fs = armarFilas(c, [tienda('a', { v1: articulo() })], new Set(['v1', 'v2']))
  assert.deepEqual(fs.map((f) => [f.varianteId, f.problema]), [['v1', null], ['v2', 'Ya no está disponible']])
})

test('«Quedan N» con menos de once, y la cantidad llega hasta lo que hay sin bajar la que ya tenía', () => {
  assert.deepEqual([null, 11, 10, 1, 0].map(textoDeExistencias), [null, null, 'Quedan 10', 'Queda 1', 'Agotado'])
  assert.deepEqual([topeDeCantidad(null, 1), topeDeCantidad(4, 1), topeDeCantidad(4, 6), topeDeCantidad(0, 1)], [99, 4, 6, 1])
})

test('«Antes de que se acabe» solo dice lo que es verdad: pocas existencias y ofertas que terminan en siete días', () => {
  const ahora = Date.parse('2026-12-31T15:00:00Z')
  const ts = [
    tienda('a', {
      v1: articulo({ nombre: 'Celular, 128 GB', quedan: 5 }),
      v2: articulo({ nombre: 'Jeans', ofertas: [oferta('d1', 5, { termina: '2027-01-04T15:00:00Z' })] }),
      v3: articulo({ nombre: 'Lejos', quedan: 6, ofertas: [oferta('d2', 5, { termina: '2027-01-20T15:00:00Z' })] }),
      v4: null,
    }),
  ]
  assert.deepEqual(avisosDelCarrito(armar(carrito({ a: { v1: 1, v2: 1, v3: 1, v4: 1 } }), ts), ahora), ['Quedan 5 de Celular', 'El precio de Jeans termina el 4 ene'])
})

test('pagar varias tiendas: un pedido por cada una, y solo las formas de pago que aceptan todas', () => {
  const ts = [tienda('a', { v1: articulo({ precio: 100 }), v2: articulo({ precio: 50.5 }) }), tienda('b', { v3: articulo({ precio: 30 }) })]
  const grupos = porTienda(armar(carrito({ a: { v1: 2, v2: 1 }, b: { v3: 1 } }), ts))
  assert.deepEqual(grupos.map((g) => [g.slug, g.filas.length, montoDelPedido(g.filas)]), [['a', 2, '250.50'], ['b', 1, '30.00']])
  const con = { nombre: 'Tecno', transferencia: true }
  const sin = { nombre: 'Café', transferencia: false }
  assert.deepEqual(formasDePago([con]), { metodos: ['TRANSFERENCIA', 'AL_RECOGER'], sinTransferencia: [] })
  assert.deepEqual(formasDePago([con, sin]), { metodos: ['AL_RECOGER'], sinTransferencia: ['Café'] })
  assert.equal(juntarNombres(['A']), 'A')
  assert.equal(juntarNombres(['A', 'B', 'C']), 'A, B y C')
})

test('lo nuevo entra elegido; se deja fuera por producto, y «Comprar» pide solo eso', () => {
  const c = carrito({ a: { v1: 1, v2: 1 }, b: { v3: 1 } })
  let e = elegir(leerEleccion(null), ['v2'], false)
  assert.deepEqual(e.fuera, ['v2'])
  e = elegir(e, ['v2'], true)
  assert.deepEqual(e.fuera, [])
  assert.deepEqual(elegirSolo(e, c, 'v3').fuera, ['v1', 'v2'])
})

test('la elección guardada no se cree: basura, listas enormes o precios raros no rompen la pantalla', () => {
  for (const x of [null, '', '{', '[]', '7', '{"fuera":5,"precios":[]}']) assert.deepEqual(leerEleccion(x), { fuera: [], precios: {} })
  assert.deepEqual(leerEleccion(JSON.stringify({ fuera: ['a', 'a', 3, '<x>'], precios: { a: 5, b: 'x', c: -1 } })), { fuera: ['a'], precios: { a: 5 } })
})

test('«menos que antes» compara con el precio de la primera vez, y se olvida lo que salió del carrito', () => {
  const c = carrito({ a: { v1: 1 } })
  const e = anotarPrecios(leerEleccion(null), armar(c, [tienda('a', { v1: articulo() })]), c)
  assert.deepEqual(e.precios, { v1: 100 })
  const despues = armar(c, [tienda('a', { v1: articulo({ ofertas: [oferta('d', 25)] }) })])
  assert.equal(anotarPrecios(e, despues, c), e, 'el precio anotado no se pisa')
  assert.equal(e.precios.v1 - precioDeUna(despues[0].articulo!), 25)
  assert.deepEqual(anotarPrecios({ fuera: ['v1'], precios: { v1: 100 } }, [], CARRITO_VACIO), { fuera: [], precios: {} })
})

test('cambiar de opción conserva el sitio, y si la nueva ya estaba junta las cantidades', () => {
  const c = carrito({ a: { v1: 2, v2: 1, v3: 1 } })
  assert.deepEqual(lineasDe(cambiarOpcion(c, 'a', 'v1', 'v9'), 'a').map((l) => [l.varianteId, l.cantidad]), [['v9', 2], ['v2', 1], ['v3', 1]])
  assert.deepEqual(lineasDe(cambiarOpcion(c, 'a', 'v1', 'v3'), 'a').map((l) => [l.varianteId, l.cantidad]), [['v2', 1], ['v3', 3]])
  assert.equal(cambiarOpcion(c, 'a', 'no-esta', 'v3'), c)
})

test('pagar quita solo lo pedido', () => {
  const c = quitarVarios(carrito({ a: { v1: 1, v2: 1 }, b: { v3: 1 } }), new Set(['v1', 'v3']))
  assert.deepEqual(c, carrito({ a: { v2: 1 } }))
})

test('pasar un carrito compartido dos veces no lo duplica: se queda la cantidad mayor', () => {
  const llega = [{ slug: 'a', varianteId: 'v1', cantidad: 3 }, { slug: 'b', varianteId: 'v2', cantidad: 1 }]
  const uno = pasarAlCarrito(carrito({ a: { v1: 1 } }), llega)
  assert.deepEqual(uno, { carrito: carrito({ a: { v1: 3 }, b: { v2: 1 } }), faltan: 0 })
  assert.deepEqual(pasarAlCarrito(uno.carrito, llega).carrito, uno.carrito)
  assert.deepEqual(pasarAlCarrito(carrito({ a: { v1: 9 } }), llega.slice(0, 1)).carrito, carrito({ a: { v1: 9 } }))
  const lleno = carrito(Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`t${i}`, { [`x${i}`]: 1 }])))
  assert.equal(pasarAlCarrito(lleno, llega).faltan, 2, 'se dice cuántos no cupieron')
})

test('el código se reconoce entero o no se reconoce, y del nombre solo sale el primero', () => {
  assert.ok(esCodigoDeCarrito('7KQ2MNPR'))
  for (const x of ['7KQ2', '7KQ2MNP0', '7kq2mnpr', "7KQ2MNP'", null, 5]) assert.ok(!esCodigoDeCarrito(x), String(x))
  assert.deepEqual([primerNombre('Marta Pérez'), primerNombre('  '), primerNombre(null)], ['Marta', 'Alguien', 'Alguien'])
})

const limpio = (f: string) => readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

test('las acciones exigen cuenta de cliente y límite antes de leer nada, y toman la persona de la sesión', () => {
  const acciones = limpio('src/modules/checkout/carrito-actions.ts')
  const nombres = [...acciones.matchAll(/export async function (\w+)\(/g)].map((m) => m[1])
  assert.deepEqual(nombres.sort(), ['compartirMiCarrito', 'verMiCarrito'])
  for (const [n, lee] of [['verMiCarrito', 'carritoAlDetalle('], ['compartirMiCarrito', 'crearCarritoCompartido(']] as const) {
    const c = acciones.slice(acciones.indexOf(`export async function ${n}(`))
    assert.ok(c.indexOf("'CLIENTE'") > 0 && c.indexOf("'CLIENTE'") < c.indexOf(lee), n)
    assert.ok(/await (limiteLecturas|formSubmitLimiter)\(/.test(c.slice(0, c.indexOf(lee))), n)
  }
  assert.doesNotMatch(acciones, /entrada\.userId|userId:/)
})

test('el pago del diseño de hoy sigue pidiendo todo: solo el nuevo mira la elección', () => {
  assert.doesNotMatch(limpio('src/components/checkout/PagarFormulario.tsx'), /eleccion|fuera/i)
  assert.match(limpio('src/components/cliente/carrito/pagar/PagarNuevo.tsx'), /sePuedePedir\(f\) && !eleccion\.fuera\.includes\(f\.varianteId\)/)
  assert.match(limpio('src/app/(cliente)/cliente/carrito/pagar/[companySlug]/page.tsx'), /if \(await redisenoEncendido\(user\?\.email\)\) \{/)
})
