import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  alFrente,
  aTarjetaDeDescuento,
  SIN_TU_PRECIO,
  fotoDeBusqueda,
  lineaDeNegocio,
  ofertaEnLaFicha,
  ofertasAlReservar,
  ordenDe,
  ordenarProductos,
  partesDeSugerencia,
  sugerencias,
  esTipoGuardado,
} from '../src/modules/descubrir/reglas'
import { rutaDeReserva } from '../src/modules/comercio/rutas'
import { citaFueraDelCupon, servicioConCupon } from '../src/modules/citas/cupon'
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

// ── Ofertas: el precio de la tarjeta es el de quien mira ───────────────────

const oferta = {
  id: 'd1', itemName: 'Labial mate', itemSlug: 'labial-mate', variantName: 'Labial mate', varianteId: 'v1', currency: 'DOP',
  precioAntes: '650.00', precioAhora: '325.00', imageUrl: null, empresa: { slug: 'piel', name: 'Piel Clara' },
}
const articulo = { type: 'PHYSICAL_PRODUCT', imageUrl: '/foto.webp' }

test('la tarjeta de una oferta enseña el precio de esta persona y deja agregar el producto', () => {
  const t = aTarjetaDeDescuento(oferta, { mio: { precio: '325.00', oferta: { ahorro: '325.00' }, notaOferta: null }, item: articulo, recibePedidos: true })
  assert.equal(t.precio, 'RD$325')
  assert.equal(t.antes, 'RD$650')
  assert.equal(t.etiqueta, '-50 %')
  assert.equal(t.varianteId, 'v1')
  assert.equal(t.imagen, '/foto.webp')
  assert.equal(t.href, '/cliente/empresas/piel/catalogo/labial-mate?oferta=d1')
})

test('si la oferta ya no le rebaja, la tarjeta no promete descuento y dice por qué', () => {
  const t = aTarjetaDeDescuento(oferta, { mio: { precio: '650.00', oferta: null, notaOferta: null }, item: articulo, recibePedidos: true })
  assert.equal(t.precio, 'RD$650')
  assert.equal(t.antes, null)
  assert.equal(t.etiqueta, null)
  assert.equal(t.nota, SIN_TU_PRECIO)
})

test('un servicio, o un negocio que no recibe pedidos, se abre en vez de agregarse', () => {
  const mio = { precio: '325.00', oferta: { ahorro: '325.00' }, notaOferta: null }
  assert.equal(aTarjetaDeDescuento(oferta, { mio, item: { type: 'SERVICE', imageUrl: null }, recibePedidos: true }).varianteId, null)
  assert.equal(aTarjetaDeDescuento(oferta, { mio, item: articulo, recibePedidos: false }).varianteId, null)
  assert.equal(aTarjetaDeDescuento(oferta, { mio: undefined, item: articulo, recibePedidos: true }).varianteId, null)
})

// ── La oferta dentro de la ficha del producto: con carrito y sin carrito ────

const deVitrina = { id: 'd1', varianteId: 'v1', ahorro: '325.00' }
const conPrecio = (ahorro: string | null, notaOferta: string | null = null) => ({ v1: { oferta: ahorro ? { ahorro } : null, notaOferta } })
const base = { pedida: deVitrina, mejor: deVitrina, precios: conPrecio('325.00'), vendePorCarrito: true, reservaEnAgenda: false, deCampana: false }

test('con carrito: la oferta se paga en el carrito, sin cupón', () => {
  assert.deepEqual(ofertaEnLaFicha(base), { oferta: deVitrina, comoCupon: false })
})

test('sin carrito, con agenda, desde una campaña o si el carrito usaría otra: la oferta se obtiene como cupón', () => {
  assert.equal(ofertaEnLaFicha({ ...base, vendePorCarrito: false }).comoCupon, true)
  assert.equal(ofertaEnLaFicha({ ...base, reservaEnAgenda: true }).comoCupon, true)
  assert.equal(ofertaEnLaFicha({ ...base, deCampana: true }).comoCupon, true)
  assert.equal(ofertaEnLaFicha({ ...base, precios: conPrecio('400.00') }).comoCupon, true)
})

test('la oferta que ya no le toca no se enseña: se usa la mejor que sí, o ninguna', () => {
  const usada = { ...base, precios: conPrecio(null, 'Ya usaste esta oferta.') }
  assert.deepEqual(ofertaEnLaFicha({ ...usada, mejor: null }), { oferta: null, comoCupon: false })
})

test('«Reservar» lleva a Citas con el negocio, el servicio y la vuelta al producto', () => {
  const u = new URL(rutaDeReserva({ empresaSlug: 'piel', servicio: 'Facial', volver: '/cliente/empresas/piel/catalogo/facial' }), 'https://x')
  assert.equal(u.pathname, '/cliente/citas')
  assert.deepEqual([u.searchParams.get('empresa'), u.searchParams.get('servicio'), u.searchParams.get('retorno')], ['piel', 'Facial', '/cliente/empresas/piel/catalogo/facial'])
})

test('reservar con oferta: cada opción lleva la suya y la que se tocó manda', () => {
  const suc = [{ id: 's1', nombre: 'Centro' }]
  const barata = { id: 'd1', varianteId: 'v1', precioAhora: '600.00', sucursales: suc }
  const tocada = { id: 'd2', varianteId: 'v1', precioAhora: '680.00', sucursales: suc }
  const otra = { id: 'd3', varianteId: 'v2', precioAhora: '900.00', sucursales: suc }
  const r = ofertasAlReservar({ oferta: tocada, ofertas: [barata, otra], cupones: [] })
  assert.deepEqual(r, { porVariante: { v1: { precio: '680.00', dealId: 'd2', sucursales: suc }, v2: { precio: '900.00', dealId: 'd3', sucursales: suc } }, cupon: null })
})

test('reservar con oferta: el cupón ya obtenido se vuelve a usar, no se obtiene otro', () => {
  const oferta = { id: 'd1', varianteId: 'v1', precioAhora: '680.00', sucursales: [] }
  const cupon = { pedidoId: 'p1', dealId: 'd1', varianteId: 'v1', precio: '680.00' }
  // Aunque la oferta se haya acabado o ya no se le anuncie.
  for (const o of [oferta, null]) {
    const r = ofertasAlReservar({ oferta: o, ofertas: [], cupones: [cupon] })
    assert.equal(r.porVariante.v1!.cuponId, 'p1')
    assert.equal(r.porVariante.v1!.precio, '680.00')
    assert.equal(r.cupon, cupon)
  }
  // Otra oferta más barata sí le gana.
  const mejor = ofertasAlReservar({ oferta: { ...oferta, id: 'd9', precioAhora: '500.00' }, ofertas: [], cupones: [cupon] })
  assert.deepEqual([mejor.porVariante.v1!.dealId, mejor.porVariante.v1!.cuponId, mejor.cupon], ['d9', undefined, null])
})

test('la cita guarda el código del cupón al final del servicio, una sola vez y sin pasarse del límite', () => {
  assert.equal(servicioConCupon('Corte', 'MB-1'), 'Corte. Cupón MB-1')
  assert.equal(servicioConCupon('Corte. Cupón MB-1', 'MB-1'), 'Corte. Cupón MB-1')
  assert.equal(servicioConCupon(null, 'MB-1'), 'Cupón MB-1')
  const largo = servicioConCupon('x'.repeat(400), 'MB-1')
  assert.ok(largo.length <= 300 && largo.endsWith('Cupón MB-1'))
})

test('un turno que empieza cuando el cupón ya venció va al precio normal', () => {
  const vence = new Date('2026-12-31T20:00:00Z')
  assert.equal(citaFueraDelCupon(new Date('2026-12-31T19:59:00Z'), vence), false)
  assert.equal(citaFueraDelCupon(vence, vence), true)
})

// ── El corazón y «Guardados» ───────────────────────────────────────────────

test('guardar con el corazón: de quién es lo dice la sesión, nunca el navegador, y se manda el estado final', () => {
  const accion = readFileSync('src/modules/descubrir/actions.ts', 'utf8').split('export async function guardarProducto')[1]
  assert.ok(accion, 'falta la acción del corazón')
  assert.match(accion.split('{')[0], /\(tipo: TipoGuardado, id: string, guardar: boolean\)/, 'la acción no debe recibir un usuario')
  assert.match(accion, /await getUser\(\)[\s\S]*role !== 'CLIENTE'[\s\S]*ponerGuardado\(user\.metadata\.dbUserId,/)
  assert.ok(esTipoGuardado('producto') && esTipoGuardado('excursion'))
  assert.ok(!esTipoGuardado('promocion') && !esTipoGuardado(null))
})

test('toda lectura y escritura de lo guardado va acotada a la persona y le declara a la base quién es', () => {
  const codigo = readFileSync('src/modules/descubrir/guardados.ts', 'utf8')
  const usos = [...codigo.matchAll(/conUsuario\(userId, \(tx\) =>\s*tx\.productoGuardado\.\w+\(([\s\S]*?)\)\s*\)/g)]
  assert.equal(usos.length, (codigo.match(/productoGuardado\./g) ?? []).length, 'hay una consulta de guardados fuera de conUsuario')
  for (const [, argumentos] of usos) assert.match(argumentos, /\{ userId/)
})

test('la tabla de guardados nace con RLS, y la política es la misma en la migración y en el archivo manual', () => {
  const plano = (ruta: string) => readFileSync(ruta, 'utf8').replace(/--.*$/gm, '').replace(/\s+/g, ' ')
  const migracion = plano('prisma/migrations/20261230_productos_guardados/migration.sql')
  assert.match(migracion, /ALTER TABLE "productos_guardados" ENABLE ROW LEVEL SECURITY;/)
  const politica = (sql: string) => sql.match(/CREATE POLICY membego_dueno ON "productos_guardados"[^;]+;/)?.[0]
  assert.ok(politica(migracion))
  assert.equal(politica(migracion), politica(plano('prisma/migrations_manual/2026-12-rls-guardados.sql')))
})

test('el corazón de una excursión solo sale con el diseño encendido', () => {
  const pagina = readFileSync('src/app/(cliente)/cliente/empresas/[companySlug]/excursiones/[excursionSlug]/page.tsx', 'utf8')
  // El corazón va dentro de la ficha nueva, y la ficha nueva solo se devuelve con el interruptor.
  assert.match(pagina, /if \(user && \(await redisenoEncendido\(user\.email\)\)\) \{[\s\S]*?return <ExcursionNueva [^\n]*<BotonGuardar[^\n]*\n  \}/)
  assert.equal(pagina.split('<BotonGuardar').length, 2)
})
