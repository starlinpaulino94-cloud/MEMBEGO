import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { EntradaTarjeta, diaDeInstante, instanteDeDia, origenDeDestino, partirDestino, tarjetaVigente } from '../src/modules/home/tarjetas-portada'

/** LAS TARJETAS DE PORTADA que arma una empresa (diseño nuevo): texto aparte, foto sin letras confirmada y destino propio. */

const buena = { destino: 'PRODUCTO:abc123', foto: 'https://x/y.webp', sinLetras: true, titulo: 'Tu segundo lavado al 50 %', linea: 'En tu segunda visita', boton: 'Obtener' }

test('sin confirmar que la foto no tiene letras no se publica, y los textos tienen tope', () => {
  assert.equal(EntradaTarjeta.safeParse(buena).success, true)
  assert.equal(EntradaTarjeta.safeParse({ ...buena, sinLetras: false }).success, false)
  assert.equal(EntradaTarjeta.safeParse({ ...buena, titulo: 'a'.repeat(39) }).success, false)
  assert.equal(EntradaTarjeta.safeParse({ ...buena, linea: 'a'.repeat(33) }).success, false)
  assert.equal(EntradaTarjeta.safeParse({ ...buena, boton: 'Comprar ya' }).success, false)
  assert.equal(EntradaTarjeta.safeParse({ ...buena, desde: '2027-01-10', hasta: '2027-01-01' }).success, false)
})

test('el destino es un tipo conocido y un id limpio', () => {
  assert.deepEqual(partirDestino('PLAN:x1'), { tipo: 'PLAN', id: 'x1' })
  for (const malo of ['', 'PLAN:', 'OTRO:1', 'PLAN:../x', 'x1']) assert.equal(partirDestino(malo), null, malo)
  assert.equal(origenDeDestino('PRODUCTO'), 'CATALOGO')
  assert.equal(origenDeDestino('TIENDA'), null)
})

test('las fechas cuentan el día dominicano entero', () => {
  const hasta = instanteDeDia('2027-01-05', true)!
  assert.equal(hasta.toISOString(), '2027-01-06T04:00:00.000Z')
  assert.equal(diaDeInstante(hasta, true), '2027-01-05')
  assert.equal(diaDeInstante(instanteDeDia('2027-01-05')!), '2027-01-05')
  const t = { activa: true, desde: instanteDeDia('2027-01-01'), hasta }
  assert.equal(tarjetaVigente(t, new Date('2027-01-05T23:00:00-04:00')), true)
  assert.equal(tarjetaVigente(t, new Date('2027-01-06T01:00:00-04:00')), false)
  assert.equal(tarjetaVigente({ ...t, activa: false }, new Date('2027-01-02T00:00:00Z')), false)
})

test('lo que se comparte en la portada es solo lo público', () => {
  const fuente = readFileSync('src/modules/home/tarjetas-portada-datos.ts', 'utf8')
  assert.match(fuente, /visibilidad: 'publica'/)
  assert.doesNotMatch(fuente, /\bpara:|quien/, 'las ofertas exclusivas no se guardan en algo compartido')
  assert.match(fuente, /company: EMPRESA_VISIBLE/)
})
