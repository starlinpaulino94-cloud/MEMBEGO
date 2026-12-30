import test from 'node:test'
import assert from 'node:assert/strict'
import { fondoDeFoto } from '../src/modules/home/fondo-foto'

const LADO = 16
type Color = readonly [number, number, number, number]
/** Una foto de fondo liso con un producto cuadrado en el centro. */
const foto = (fondo: Color, producto: Color, desde = 4, hasta = 12) =>
  Array.from({ length: LADO * LADO }, (_, i) => {
    const [x, y] = [i % LADO, Math.floor(i / LADO)]
    return x >= desde && x < hasta && y >= desde && y < hasta ? producto : fondo
  }).flat()

const BLANCO: Color = [255, 255, 255, 255]
const NADA: Color = [0, 0, 0, 0]
const AZUL: Color = [40, 70, 130, 255]
const NEGRO: Color = [20, 20, 20, 255]

test('fondo blanco o transparente: color suave con el tono del producto', () => {
  const azul = fondoDeFoto(foto(BLANCO, AZUL), LADO)
  assert.match(azul!, /^#D6[0-9A-F]{4}$/)
  assert.equal(fondoDeFoto(foto(NADA, AZUL), LADO), azul)
  // Un producto sin color lleva el gris azulado de la demo.
  assert.equal(fondoDeFoto(foto(BLANCO, NEGRO), LADO), '#E3E7EF')
})

test('una foto normal no se toca: fondo de color, gris claro o pared crema', () => {
  assert.equal(fondoDeFoto(foto([120, 90, 60, 255], AZUL), LADO), null)
  assert.equal(fondoDeFoto(foto([225, 225, 225, 255], AZUL), LADO), null)
  assert.equal(fondoDeFoto(foto([255, 248, 235, 255], AZUL), LADO), null)
})

test('el producto puede tocar un borde de la foto, pero no llenarlos', () => {
  const alPie = foto(BLANCO, AZUL).map((v, i) => (Math.floor(i / 4 / LADO) === LADO - 1 ? AZUL[i % 4]! : v))
  assert.notEqual(fondoDeFoto(alPie, LADO), null)
  assert.equal(fondoDeFoto(foto(BLANCO, AZUL, 0, 16), LADO), null)
})
