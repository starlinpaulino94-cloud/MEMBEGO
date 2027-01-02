/** LOS REPORTES NUEVOS: sus reglas puras, y las promesas que una edición podría romper sin que nadie lo note. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { cambio, columnasDeSerie, COMPROBACIONES, comoSeCobra, dineroEnColumnas, enClaro, ordenPedido, parte, periodoPedido, porcentajes, porDiaDeSemana, queHizo, sinParentesis, trabajoPorTipo, vecesAlMes, vistaPedida } from '../src/modules/admin/reportes/nucleo'

const leer = (ruta: string) => readFileSync(join(process.cwd(), ruta), 'utf8')
const PAGINAS = 'src/app/(admin)/admin'

test('los porcentajes de un reparto suman 100, también cuando el redondeo no cuadra', () => {
  assert.deepEqual(porcentajes([1, 1, 1]), [34, 33, 33])
  assert.equal(porcentajes([1, 2, 3, 7, 11]).reduce((a, b) => a + b, 0), 100)
  assert.deepEqual(porcentajes([0, 0]), [0, 0])
})

test('un cambio sin nada con qué comparar no inventa un porcentaje', () => {
  assert.equal(cambio({ valor: 12, anterior: 10, variacion: 20 }), '20 % más que antes')
  assert.equal(cambio({ valor: 8, anterior: 10, variacion: -20 }), '20 % menos que antes')
  assert.equal(cambio({ valor: 5, anterior: 0, variacion: null }), 'antes no hubo')
  assert.equal(parte(3, 0), null)
})

test('las dos fechas del formulario solo mandan si se eligió «Personalizado»', () => {
  assert.equal(periodoPedido({ rango: '7d', desde: '2026-01-01', hasta: '2026-01-31' }).desde, undefined)
  assert.equal(periodoPedido({ rango: 'personalizado', desde: '2026-01-01' }).desde, '2026-01-01')
  assert.equal(periodoPedido({ desde: '2026-01-01' }).desde, '2026-01-01')
})

test('la serie por día de la semana y las veces al mes se leen igual en cualquier periodo', () => {
  const semana = porDiaDeSemana([{ dia: '2027-01-01', n: 2 }, { dia: '2027-01-08', n: 3 }])
  assert.equal(semana.find((d) => d.texto === 'Vie')?.n, 5)
  assert.ok(!semana.some((d) => d.texto === 'Dom'), 'un domingo vacío no sale')
  assert.deepEqual(vecesAlMes([1, 2, 9], 30).map(([, n]) => n), [1, 1, 0, 1])
  assert.deepEqual(vecesAlMes([3], 90).map(([, n]) => n), [1, 0, 0, 0], 'tres veces en 90 días es una vez al mes')
})

test('una vista o un orden mal escritos caen en el primero, nunca en una pantalla vacía', () => {
  assert.equal(vistaPedida([['A', 'a'], ['B', 'b']] as const, 'Z'), 'A')
  assert.equal(ordenPedido({ orden: 'drop table' }), 'nuevas')
})

test('con muchas columnas solo la más alta lleva su número, y los miles avisan', () => {
  const serie = Array.from({ length: 30 }, (_, i) => ({ dia: `2026-12-${String(i + 1).padStart(2, '0')}`, n: i === 9 ? 50 : 1 }))
  const columnas = columnasDeSerie(serie, 'dia', (p) => p.n, String)
  assert.equal(columnas.filter((c) => c.arriba).length, 1)
  assert.equal(columnas.reduce((s, c) => s + c.n, 0), 79)
  assert.ok(dineroEnColumnas([1500], String).nota)
  assert.equal(dineroEnColumnas([900], String).nota, undefined)
})

test('en qué se va el trabajo junta premios y cupones sin perder ninguna operación', () => {
  assert.deepEqual(trabajoPorTipo([{ tipo: 'SALE', operaciones: 4 }, { tipo: 'COUPON_USE', operaciones: 2 }, { tipo: 'BENEFIT_USE', operaciones: 3 }, { tipo: 'NUEVO', operaciones: 1 }]), [['Premio o cupón', 5], ['Venta', 4], ['Otro', 1]])
})

test('la tarifa que se enseña es la de esa empresa, en sus tres modelos', () => {
  assert.equal(comoSeCobra('PERCENTAGE', 7.5, 'RD$40'), 'Pagas 7.5 % de lo que vendes por la app.')
  assert.equal(comoSeCobra('CPA_FIXED', 7.5, 'RD$40'), 'Pagas RD$40 por cada pedido de la app.')
  assert.match(comoSeCobra('HYBRID', 7.5, 'RD$40'), /RD\$40.*7\.5 %/)
})

test('la conciliación nueva conoce todas las comprobaciones que hace el sistema', () => {
  const fuente = ['conciliacion.ts', 'conciliacion-consultas.ts'].map((f) => { try { return leer(`src/modules/observabilidad/${f}`) } catch { return '' } }).join('\n')
  const claves = [...new Set([...fuente.matchAll(/clave: '([a-z-]+)'/g)].map((m) => m[1]!))]
  assert.ok(claves.length >= 8)
  const conocidas = COMPROBACIONES.flatMap((c) => c.claves)
  assert.deepEqual(claves.filter((c) => !conocidas.includes(c)), [], 'una comprobación nueva tiene que entrar en su grupo')
})

test('todas las pantallas de reportes pasan por el interruptor y conservan la de hoy', () => {
  const rutas = ['reportes', ...['finanzas', 'membresias', 'operacion', 'clientes', 'citas', 'crecimiento', 'promociones', 'regalos'].map((r) => `reportes/${r}`), ...['finanzas', 'membresias', 'operacion', 'citas'].map((r) => `reportes/${r}/detalle`), 'retencion', 'conciliacion', 'resultados-membego', 'facturacion-membego', 'actividad']
  for (const r of rutas) assert.match(leer(`${PAGINAS}/${r}/page.tsx`), /redisenoEncendido\(/, r)
})

test('el detalle se descarga con permiso y sin fórmulas de hoja de cálculo', () => {
  const s = leer('src/modules/admin/reportes/detalle-archivo.ts')
  assert.match(s, /requireSection\('reportes', 'exportar'\)/)
  assert.match(s, /que === 'finanzas' && !\(await requireSection\('reportes', 'ver_financieros'\)\)/)
  assert.match(s, /textoCsv\(/)
  for (const r of ['finanzas', 'membresias', 'operacion', 'citas']) assert.match(leer(`${PAGINAS}/reportes/${r}/detalle/export/route.ts`), new RegExp(`archivoDelDetalle\\(req, '${r}'\\)`))
})

test('ninguna pantalla nueva de reportes ofrece lo que Membego no hace', () => {
  for (const f of readdirSync('src/components/admin/reportes-nuevo')) {
    const s = leer(`src/components/admin/reportes-nuevo/${f}`)
    assert.doesNotMatch(s, /Reportar un pago|a domicilio/i, f)
    assert.doesNotMatch(s, /\btext-(xs|sm|base|lg|xl)\b/, `${f}: tamaño de letra a mano`)
  }
})

test('la actividad se lee como frases, y lo que se guardó como código no sale como código', () => {
  assert.equal(queHizo('Karina', 'CAJA_ABIERTA', 'Caja abierta'), 'Karina abrió la caja')
  assert.equal(queHizo('El sistema', 'ALGO_NUEVO', 'Algo nuevo'), 'El sistema: Algo nuevo')
  assert.equal(enClaro('activacion_membresia'), 'Activacion membresia')
  assert.equal(enClaro('Marta Pérez, RD$500'), 'Marta Pérez, RD$500')
  assert.equal(sinParentesis('(sin asignar)'), 'Sin asignar')
})
