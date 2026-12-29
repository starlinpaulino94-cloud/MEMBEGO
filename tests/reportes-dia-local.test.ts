/**
 * EL DÍA DE UN REPORTE ES EL DEL NEGOCIO.
 *
 * Las fechas se guardan en UTC en columnas SIN zona. Convertirlas exige dos pasos: `AT TIME ZONE 'UTC'` (esto es UTC) y
 * luego `AT TIME ZONE <zona>`. Con solo el segundo, PostgreSQL lee la hora guardada como si ya fuera local y la desplaza al
 * revés: en República Dominicana, lo de las 10 de la noche caía en el día siguiente.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

function archivos(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const ruta = join(dir, n)
    return statSync(ruta).isDirectory() ? archivos(ruta) : /\.tsx?$/.test(n) ? [ruta] : []
  })
}

test('ninguna consulta pasa una columna a la zona del negocio sin decir antes que está en UTC', () => {
  const malas = archivos(join(process.cwd(), 'src')).flatMap((ruta) =>
    readFileSync(ruta, 'utf8')
      .split('\n')
      .flatMap((linea, i) => (/"\w+"\)? AT TIME ZONE \$\{/.test(linea) ? [`${ruta}:${i + 1}: ${linea.trim()}`] : []))
  )
  assert.deepEqual(malas, [])
})
