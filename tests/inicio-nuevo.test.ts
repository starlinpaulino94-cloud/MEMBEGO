import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { OfertaPublica } from '../src/modules/deals/publico-nucleo'
import { etiquetaDeNegocio, filasDeNegocios, ordenDeBloques, precioCorto, relampagoDelInicio, selloDeDescuento, tiempoRestante } from '../src/modules/home/inicio-nuevo'
import type { PromoNovedadItem } from '../src/modules/home/vista'
import type { NegocioEnMiLista } from '../src/modules/social/mis-negocios'

const AHORA = new Date('2027-01-10T12:00:00Z')
const enHoras = (h: number) => new Date(AHORA.getTime() + h * 3_600_000).toISOString()

const promo = (id: string, horas: number, extra: Partial<PromoNovedadItem> = {}) =>
  ({ id, titulo: id, empresa: { nombre: 'Negocio' }, imagenUrl: null, href: `/cliente/promociones/${id}`, descuentoTexto: '-20%', precioTexto: 'RD$100', vigenciaHasta: enHoras(horas), ...extra }) as PromoNovedadItem

const oferta = (id: string, horas: number | null) =>
  ({ id, title: id, empresa: { name: 'Negocio', slug: 'negocio' }, imageUrl: null, currency: 'DOP', precioAntes: '600.00', precioAhora: '450.00', endsAt: horas === null ? null : enHoras(horas) }) as OfertaPublica

const ids = (lista: { id: string }[]) => lista.map((o) => o.id)

test('Relámpago: solo lo que vence en 7 días o menos, lo más urgente primero', () => {
  const lista = relampagoDelInicio({
    promos: [promo('seis-dias', 6 * 24), promo('vencida', -1), promo('ocho-dias', 8 * 24), promo('agotada', 5, { agotada: true })],
    ofertas: [oferta('un-dia', 30), oferta('sin-fin', null), oferta('siete-dias', 7 * 24)],
    heroes: [],
    ahora: AHORA,
  })
  assert.deepEqual(ids(lista), ['un-dia', 'seis-dias', 'siete-dias'])
})

test('Relámpago: el precio anterior solo se tacha cuando existe; en una promoción queda solo el porcentaje', () => {
  const [deOferta, dePromo] = relampagoDelInicio({ promos: [promo('p', 48)], ofertas: [oferta('o', 24)], heroes: [], ahora: AHORA })
  assert.match(deOferta.precioAntes ?? '', /600$/)
  assert.equal(deOferta.sello, '−25%')
  assert.equal(dePromo.precioAntes, null)
  assert.equal(dePromo.sello, '−20%')
})

test('Relámpago: lo que ya sale en un banner se deja fuera solo si hay otras', () => {
  const heroes = [
    { href: '/cliente/promociones/en-banner' },
    { href: '/otra-ruta', origen: { tipo: 'OFERTA' as const, id: 'oferta-en-banner' } },
  ]
  const conOtras = relampagoDelInicio({ promos: [promo('en-banner', 5), promo('libre', 9)], ofertas: [oferta('oferta-en-banner', 6)], heroes, ahora: AHORA })
  assert.deepEqual(ids(conOtras), ['libre'])
  const sinOtras = relampagoDelInicio({ promos: [promo('en-banner', 5)], ofertas: [], heroes, ahora: AHORA })
  assert.deepEqual(ids(sinOtras), ['en-banner'])
})

test('Relámpago: como mucho cinco', () => {
  const promos = Array.from({ length: 8 }, (_, i) => promo(`p${i}`, i + 1))
  assert.equal(relampagoDelInicio({ promos, ofertas: [], heroes: [], ahora: AHORA }).length, 5)
})

test('cada oferta dice su propio tiempo, sin prometer de más', () => {
  assert.equal(tiempoRestante(enHoras(6 * 24 + 20), AHORA), 'Quedan 6 días')
  assert.equal(tiempoRestante(enHoras(47), AHORA), 'Queda 1 día')
  assert.equal(tiempoRestante(enHoras(5.9), AHORA), 'Quedan 5 h')
  assert.equal(tiempoRestante(enHoras(0.5), AHORA), 'Quedan 30 min')
})

test('el sello del descuento', () => {
  assert.equal(selloDeDescuento('-25%'), '−25%')
  assert.equal(selloDeDescuento('RD$100'), '−RD$100')
  assert.equal(selloDeDescuento('2×1'), '2×1')
  assert.equal(selloDeDescuento('-0%'), null)
  assert.equal(selloDeDescuento(null), null)
})

test('el orden de abajo: el aprobado, o el que publicó el negocio; nunca un bloque apagado', () => {
  const activos = ['CABECERA', 'EXPERIENCIAS', 'HERO', 'DESTACADAS', 'MEMBRESIAS'] as const
  assert.deepEqual(ordenDeBloques(activos, false), ['MEMBRESIAS', 'DESTACADAS', 'EXPERIENCIAS'])
  assert.deepEqual(ordenDeBloques(activos, true), ['EXPERIENCIAS', 'DESTACADAS', 'MEMBRESIAS'])
  assert.deepEqual(ordenDeBloques(['HERO', 'DESTACADAS'], false), ['DESTACADAS'])
})

test('«Mis negocios»: primero donde hay membresía; lo que pide atención se dice antes que las ofertas', () => {
  const negocio = (id: string, texto: string, activa: boolean, ofertasParaMi: number, esCliente = activa) =>
    ({ company: { id, name: id, slug: id, logoUrl: null }, estado: { texto, activa }, ofertasParaMi, esCliente, sigo: !esCliente }) as NegocioEnMiLista
  const filas = filasDeNegocios([
    negocio('sigue', 'La sigues · planes desde RD$1,100', false, 0),
    negocio('pendiente', 'Plata: falta el pago', false, 3, true),
    negocio('miembro', 'Plata activo · ilimitado', true, 2),
    negocio('cuarto', 'La sigues', false, 1),
  ])
  assert.deepEqual(
    filas.map((f) => [f.id, f.linea, f.etiqueta]),
    [
      ['miembro', '2 ofertas para ti', 'Miembro'],
      ['pendiente', 'Plata: falta el pago', 'Cliente'],
      ['sigue', 'La sigues · planes desde RD$1,100', 'Sigues'],
    ]
  )
})

test('el precio no lleva «.00», pero sí sus centavos cuando los tiene', () => {
  assert.match(precioCorto('450.00', 'DOP'), /450$/)
  assert.match(precioCorto('450.50', 'DOP'), /450\.50$/)
})

test('«Miembro» es tener membresía activa; quien solo es cliente dice «Cliente»', () => {
  assert.equal(etiquetaDeNegocio('Miembro', true), 'Miembro')
  assert.equal(etiquetaDeNegocio('Miembro', false), 'Cliente')
  assert.equal(etiquetaDeNegocio('Siguiendo', false), 'Sigues')
  assert.equal(etiquetaDeNegocio(null, false), 'Nuevo para ti')
})
