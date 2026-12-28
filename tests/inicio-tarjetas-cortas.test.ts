import { test } from 'node:test'
import assert from 'node:assert/strict'
import { porcentajeDeDescuento, tarjetasCortas } from '../src/modules/home/tarjetas-cortas'

/** Las tarjetas pequeñas bajo los banners del Inicio: solo salen con datos reales. */

const empresa = (o: Partial<Parameters<typeof tarjetasCortas>[0][number]> = {}) => ({
  id: 'e1', nombre: 'AquaClean', href: '/cliente/empresas/aquaclean', bannerUrl: null, logoUrl: 'logo.png', esMia: false, ...o,
})
const oferta = (o: Partial<Parameters<typeof tarjetasCortas>[1][number]> = {}) => ({
  id: 'o1', itemName: 'Cera', precioAntes: '380', precioAhora: '304', imageUrl: 'cera.png', ...o,
})

test('sin negocios propios ni ofertas no hay tarjetas', () => {
  assert.deepEqual(tarjetasCortas([empresa()], []), [])
})

test('«Seguir con» sale del primer negocio de la persona, con su foto o su logo', () => {
  const [t] = tarjetasCortas([empresa(), empresa({ id: 'e2', nombre: 'Don Luis', href: '/x', esMia: true, bannerUrl: 'banner.png' })], [])
  assert.deepEqual(t, { id: 'mio-e2', titulo: 'Seguir con Don Luis', href: '/x', imagen: 'banner.png' })
  assert.equal(tarjetasCortas([empresa({ esMia: true })], [])[0]?.imagen, 'logo.png')
})

test('la oferta destacada es la de mayor descuento y enlaza a su página', () => {
  const t = tarjetasCortas([], [oferta(), oferta({ id: 'o2', itemName: 'Lavado', precioAntes: '100', precioAhora: '50' })])
  assert.deepEqual(t, [{ id: 'oferta-o2', titulo: 'Hasta un 50% en Lavado', href: '/cliente/ofertas/o2', imagen: 'cera.png' }])
})

test('el porcentaje nunca miente ni rompe', () => {
  assert.equal(porcentajeDeDescuento('380', '304'), 20)
  assert.equal(porcentajeDeDescuento('100', '0'), 100)
  assert.equal(porcentajeDeDescuento('0', '0'), 0)
  assert.equal(porcentajeDeDescuento('100', '120'), 0)
  assert.equal(porcentajeDeDescuento('x', '1'), 0)
  // Un descuento que se redondea a cero no se anuncia.
  assert.deepEqual(tarjetasCortas([], [oferta({ precioAntes: '1000', precioAhora: '999' })]), [])
})
