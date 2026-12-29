import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

/**
 * La vitrina pública `/excursiones` salió vacía para todo el mundo porque pedía
 * los datos al buscador del cliente, que devuelve cero sin texto y sin sesión.
 * Quien entra sin escribir nada tiene que ver las excursiones publicadas.
 */
const pagina = readFileSync(join(process.cwd(), 'src/app/(public)/excursiones/page.tsx'), 'utf8')

test('la vitrina pública de excursiones usa la búsqueda pública, no la del cliente', () => {
  assert.doesNotMatch(pagina, /buscarUnificado/)
  assert.match(pagina, /buscarExcursionesPublicas\(/)
})

test('los filtros de la URL llegan a la búsqueda', () => {
  const llamada = pagina.match(/buscarExcursionesPublicas\(\{[\s\S]*?\}\)/)?.[0] ?? ''
  for (const filtro of ['query', 'categoria', 'companyId', 'fechaDesde', 'fechaHasta', 'soloConStock', 'pagina']) {
    assert.match(llamada, new RegExp(`\\b${filtro}\\b`), `falta el filtro ${filtro}`)
  }
})
