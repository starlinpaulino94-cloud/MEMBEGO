import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { DESTINOS_CLIENTE_NATIVE } from '../apps/client/src/components/layout/destinos-cliente'

/**
 * LA APP NATIVA VA POR DETRÁS DE LA WEB, A PROPÓSITO Y HASTA NUEVO AVISO.
 *
 * La web cambió su barra (Inicio · Marketplace · Mi QR · Mis negocios · Menú) con capturas aprobadas
 * (Fase 3 · tarjeta 3.1). Igualar la app Expo depende de la decisión 0.5 (si entra en el lanzamiento).
 * Mientras tanto se exige lo que no puede romperse: sus cinco destinos no cambian sin querer y cada uno
 * sigue apuntando a una pantalla web que existe. Al rehacer la app, vuelve la igualdad con la web.
 */
test('native shell keeps its five destinations, each backed by an existing web page', () => {
  assert.deepEqual(
    DESTINOS_CLIENTE_NATIVE.map((destination) => destination.label).sort(),
    ['Inicio', 'Cuenta', 'Mi QR', 'Beneficios', 'Menú'].sort()
  )
  assert.equal(DESTINOS_CLIENTE_NATIVE.length, 5)
  for (const d of DESTINOS_CLIENTE_NATIVE) {
    assert.ok(existsSync(`src/app/(cliente)${d.webHref}/page.tsx`), `${d.label}: ${d.webHref} no tiene pantalla web`)
  }
})

test('benefits keeps the client web route identity', () => {
  const benefits = DESTINOS_CLIENTE_NATIVE.find(
    (destination) => destination.label === 'Beneficios'
  )

  assert.equal(benefits?.webHref, '/cliente/promociones')
  assert.equal(benefits?.href, '/(tabs)/beneficios')
})
