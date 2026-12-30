import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  alFrente,
  fotoDeBusqueda,
  lineaDeNegocio,
  ordenDe,
  ordenarProductos,
  partesDeSugerencia,
  sugerencias,
} from '../src/modules/descubrir/reglas'
import type { ProductoDelInicio } from '../src/modules/home/inicio-nuevo'

const NOMBRES = ['Jeans rectos, tiro alto', 'Vestido de lino', 'Pantalón jean', 'Jeans rectos', 'Blazer camel']

test('las sugerencias completan lo escrito, sin repetir y sin importar acentos', () => {
  assert.deepEqual(sugerencias('jea', NOMBRES), ['jeans rectos', 'pantalón jean'])
  assert.deepEqual(sugerencias('pantalon', NOMBRES), ['pantalón jean'])
  assert.deepEqual(sugerencias('lino', NOMBRES), ['vestido de lino'])
  assert.deepEqual(sugerencias('', NOMBRES), [])
  assert.deepEqual(sugerencias('zzz', NOMBRES), [])
  assert.equal(sugerencias('a', Array.from({ length: 30 }, (_, i) => `a${i}`)).length, 8)
})

test('en la sugerencia va normal lo escrito y en negrita lo que falta', () => {
  assert.deepEqual(partesDeSugerencia('ropa de mujer', 'ropa'), [{ texto: 'ropa', negrita: false }, { texto: ' de mujer', negrita: true }])
  assert.deepEqual(partesDeSugerencia('vestido de lino', 'lino'), [{ texto: 'vestido de ', negrita: true }, { texto: 'lino', negrita: false }])
  assert.deepEqual(partesDeSugerencia('cera', 'xx'), [{ texto: 'cera', negrita: true }])
})

test('un reciente lleva la foto de un producto que coincide; si no hay, ninguna', () => {
  const nombres = [{ nombre: 'Pizza familiar de pepperoni', imagen: '/pizza.jpg' }, { nombre: 'Mochila', imagen: null }]
  assert.equal(fotoDeBusqueda('pizza pepperoni', nombres), '/pizza.jpg')
  assert.equal(fotoDeBusqueda('mochila', nombres), null)
  assert.equal(fotoDeBusqueda('  ', nombres), null)
})

test('lo último buscado va primero, sin repetirse y con tope', () => {
  assert.deepEqual(alFrente(['café', 'ropa'], 'Cafe', 12), ['Cafe', 'ropa'])
  assert.deepEqual(alFrente(['a', 'b', 'c'], 'd', 3), ['d', 'a', 'b'])
  assert.deepEqual(alFrente(['a'], '   ', 3), ['a'])
})

const producto = (id: string, monto: number | null, empresaSlug: string): ProductoDelInicio => ({
  id, nombre: id, negocio: empresaSlug, empresaSlug, categorias: [], imagen: null, href: `/${id}`, precio: null, monto, antes: null, etiqueta: null, servicio: false, varianteId: null,
})

test('una categoría se ordena por recomendados, menor precio o mejor calificados', () => {
  const lista = [producto('a', 500, 'x'), producto('b', null, 'y'), producto('c', 100, 'z')]
  const notas = new Map([['y', 4.9], ['x', 4.1]])
  const ids = (o: ReturnType<typeof ordenDe>) => ordenarProductos(lista, o, notas).map((p) => p.id)
  assert.deepEqual(ids('rec'), ['a', 'b', 'c'])
  assert.deepEqual(ids('bajo'), ['c', 'a', 'b'])
  assert.deepEqual(ids('mejor'), ['b', 'a', 'c'])
  assert.equal(ordenDe('cualquiera'), 'rec')
})

test('un negocio sin calificaciones no enseña ninguna inventada', () => {
  assert.equal(lineaDeNegocio(4.66, 'Bávaro'), '4.7 de 5 · Bávaro')
  assert.equal(lineaDeNegocio(0, 'Bávaro'), 'Bávaro')
  assert.equal(lineaDeNegocio(null, null), '')
})

test('las sugerencias nunca salen de promociones: solo de productos, negocios y categorías públicas', () => {
  const datos = readFileSync('src/modules/descubrir/datos.ts', 'utf8')
  assert.doesNotMatch(datos, /promocion\.|deal\.|ofertasPublicas/i)
})
