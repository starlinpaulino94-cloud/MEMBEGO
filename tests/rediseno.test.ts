import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, sep } from 'node:path'
import { auditarRediseno, leerTokens as leerTokensSinTipar } from '../scripts/contraste.mjs'
import {
  MAX_CUENTAS_REDISENO,
  REDISENO_APAGADO,
  leerConfigRediseno,
  leerCuentas,
  veElRediseno,
  type ConfigRediseno,
} from '../src/modules/rediseno/config'

/**
 * EL DISEÑO NUEVO, FASE 1 (docs/rediseno/PLAN-REDISENO.md). Se vigilan tres promesas:
 *
 *   1. APAGADO POR DEFECTO, y con dos candados: el servidor lo permite Y Administración lo enciende.
 *   2. APAGADO ES IGUAL QUE HOY: los estilos y las letras nuevas entran por una sola puerta y no tocan nada sin ella.
 *   3. SE PUEDE LEER: los mismos mínimos de contraste que el diseño de hoy, en claro, en oscuro y en la app del cliente.
 */

const leerTokens = leerTokensSinTipar as (css: string, selector: string) => Record<string, [number, number, number] | undefined>
const RUTA_CSS = 'src/components/rediseno/rediseno.css'
const CSS = readFileSync(RUTA_CSS, 'utf8')
const CSS_LIMPIO = CSS.replace(/\/\*[\s\S]*?\*\//g, '')
const sinComentarios = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

function archivos(dir: string): string[] {
  return readdirSync(dir).flatMap((e) => {
    const p = join(dir, e)
    return statSync(p).isDirectory() ? archivos(p) : [p.split(sep).join('/')]
  })
}

// ── 1. El interruptor ───────────────────────────────────────────────────────

const TODOS: ConfigRediseno = { modo: 'todos', cuentas: [] }
const CUENTAS: ConfigRediseno = { modo: 'cuentas', cuentas: ['ana@ejemplo.test'] }

test('sin la variable del servidor nadie ve el diseño nuevo, diga lo que diga la base', () => {
  for (const variable of [undefined, '', 'true', '1', 'si', 'Permitido', ' permitido']) {
    for (const config of [TODOS, CUENTAS]) {
      assert.equal(veElRediseno({ variable, config, correo: 'ana@ejemplo.test' }), false, `variable = ${String(variable)}`)
    }
  }
})

test('con la variable, manda lo que eligió Administración', () => {
  const ve = (config: ConfigRediseno, correo: string | null) => veElRediseno({ variable: 'permitido', config, correo })
  assert.equal(ve(REDISENO_APAGADO, 'ana@ejemplo.test'), false)
  assert.equal(ve({ modo: 'apagado', cuentas: CUENTAS.cuentas }, 'ana@ejemplo.test'), false, 'apagado gana a la lista')
  assert.equal(ve(CUENTAS, ' Ana@Ejemplo.test '), true, 'sin distinguir mayúsculas ni espacios')
  assert.equal(ve(CUENTAS, 'otra@ejemplo.test'), false)
  assert.equal(ve(CUENTAS, null), false, 'quien no ha entrado no está en la lista')
  assert.equal(ve(TODOS, null), true)
})

test('una fila rota o a medias se lee como apagado', () => {
  for (const valor of [null, undefined, 'todos', [], 1, {}, { modo: 'encendido' }, { modo: true }]) {
    assert.equal(leerConfigRediseno(valor).modo, 'apagado', JSON.stringify(valor))
  }
  assert.deepEqual(leerConfigRediseno({ modo: 'cuentas', cuentas: ['A@b.co', 7, 'nada', 'a@b.co'] }), { modo: 'cuentas', cuentas: ['a@b.co'] })
  const muchas = Array.from({ length: MAX_CUENTAS_REDISENO + 9 }, (_, i) => `p${i}@b.co`)
  assert.equal(leerConfigRediseno({ modo: 'cuentas', cuentas: muchas }).cuentas.length, MAX_CUENTAS_REDISENO)
})

test('la lista de correos se puede escribir con comas, espacios o una por línea', () => {
  assert.deepEqual(leerCuentas(' a@b.co, C@d.co\n\ne@f.co;a@b.co  mal '), { cuentas: ['a@b.co', 'c@d.co', 'e@f.co'], malas: ['mal'] })
})

test('la acción y las dos pantallas comprueban el servidor y el rol; la de piezas, además, que la cuenta lo tenga', () => {
  const accion = sinComentarios(readFileSync('src/modules/rediseno/acciones.ts', 'utf8'))
  assert.ok(accion.indexOf("role !== 'SUPERADMIN'") < accion.indexOf('sinEmpresa('), 'autoriza antes de tocar la base')
  assert.ok(accion.indexOf('!redisenoPermitidoAqui()') < accion.indexOf('sinEmpresa('))
  for (const f of ['src/app/(superadmin)/superadmin/rediseno/page.tsx', 'src/app/(rediseno)/superadmin/rediseno/piezas/page.tsx']) {
    const src = sinComentarios(readFileSync(f, 'utf8'))
    assert.match(src, /if \(!redisenoPermitidoAqui\(\)\) notFound\(\)\s+const user = await requireRole\('SUPERADMIN'\)/, f)
  }
  assert.match(readFileSync('src/app/(rediseno)/superadmin/rediseno/piezas/page.tsx', 'utf8'), /if \(!\(await redisenoEncendido\(user\.email\)\)\) notFound\(\)/)
})

// ── 2. Apagado es igual que hoy ─────────────────────────────────────────────

test('los estilos y las letras nuevas solo entran por `AmbitoRediseno`', () => {
  const fuentes = [...archivos('src'), ...archivos('packages/ui/src')].filter((f) => /\.(tsx?|css)$/.test(f))
  const quien = (re: RegExp) => fuentes.filter((f) => re.test(sinComentarios(readFileSync(f, 'utf8')))).sort()
  const AMBITO = 'src/components/rediseno/AmbitoRediseno.tsx'
  assert.deepEqual(quien(/rediseno\.css/), [AMBITO])
  assert.deepEqual(quien(/\b(?:Figtree|Gabarito)\b/), ['src/components/rediseno/fuentes.ts'])
  assert.deepEqual(quien(/rediseno\/fuentes|figtree\./), [AMBITO])
  assert.deepEqual(quien(/data-rediseno/), [AMBITO, RUTA_CSS])
})

/**
 * QUIÉN ENCIENDE EL ÁMBITO. En la fase 1, solo la página interna de piezas. Cada fase añade aquí las suyas, junto con su
 * comparación de capturas con el interruptor apagado.
 */
const PANTALLAS_CON_REDISENO = ['src/app/(rediseno)/superadmin/rediseno/piezas/page.tsx']

test('solo las pantallas ya rediseñadas usan el ámbito, y todas preguntan antes por el interruptor', () => {
  const usan = archivos('src').filter((f) => f.endsWith('.tsx') && /rediseno\/AmbitoRediseno'/.test(readFileSync(f, 'utf8'))).sort()
  assert.deepEqual(usan, PANTALLAS_CON_REDISENO)
  for (const f of usan) assert.match(readFileSync(f, 'utf8'), /redisenoEncendido\(/, f)
})

test('cada regla de `rediseno.css` cuelga del ámbito', () => {
  // Las reglas de primer nivel son las que empiezan en la columna cero.
  const primerNivel = [...CSS_LIMPIO.matchAll(/^([^\s}][^{]*)\{/gm)].map((m) => m[1].trim())
  assert.ok(primerNivel.length >= 6, 'no se leyeron las reglas')
  for (const s of primerNivel) assert.match(s, /^:root(?:\.dark)?:has\(\[data-rediseno(?:="(?:cliente|panel)")?\]\)$/, s)
})

test('las piezas que nombra `rediseno.css` existen: si una cambia de nombre, no pierde el diseño en silencio', () => {
  const piezas = archivos('packages/ui/src/ui').map((f) => readFileSync(f, 'utf8')).join('\n') + readFileSync('src/components/rediseno/GaleriaPiezas.tsx', 'utf8')
  for (const [, slot] of CSS_LIMPIO.matchAll(/data-slot="([\w-]+)"/g)) {
    assert.ok(piezas.includes(`data-slot="${slot}"`), `ninguna pieza lleva data-slot="${slot}"`)
  }
  for (const attr of ['data-variant', 'data-size', 'data-side', 'data-tono', 'data-etiqueta', 'data-activo']) {
    assert.ok(piezas.includes(`${attr}={`), `ninguna pieza escribe ${attr}`)
  }
})

test('el botón se reconoce por llevar variante y tamaño: ninguna otra pieza lleva las dos', () => {
  const conLasDos = archivos('packages/ui/src/ui').filter((f) => {
    const src = sinComentarios(readFileSync(f, 'utf8'))
    return /\bdata-variant=/.test(src) && /\bdata-size=/.test(src)
  })
  assert.deepEqual(conLasDos.sort(), ['alert-dialog', 'button', 'pagination'].map((n) => `packages/ui/src/ui/${n}.tsx`))
  assert.doesNotMatch(CSS_LIMPIO, /data-slot="button"/, 'el que abre una hoja lleva el data-slot de la hoja y se quedaría con el diseño viejo')
})

// ── 3. Se puede leer, y es el color de la guía ──────────────────────────────

test('todos los pares de texto y fondo cumplen su mínimo en los tres temas nuevos', () => {
  const { todos, fallos } = auditarRediseno(CSS) as { todos: unknown[]; fallos: { tema: string; que: string; ratio: number; minimo: number }[] }
  assert.ok(todos.length > 100, 'se midieron muy pocos pares')
  assert.deepEqual(fallos.map((f) => `${f.tema}: ${f.que} = ${f.ratio.toFixed(2)}:1 (min ${f.minimo})`), [])
})

test('la medida de contraste detecta un par malo en el diseño nuevo', () => {
  const roto = CSS.replace('--muted-foreground: oklch(0.4655', '--muted-foreground: oklch(0.8655')
  assert.ok((auditarRediseno(roto) as { fallos: unknown[] }).fallos.length > 0)
})

test('los colores son los de GUIA-DISENO.md', () => {
  const t = leerTokens(CSS, ':root:has([data-rediseno])')
  const hex = ([L, C, H]: [number, number, number]) => {
    const [a, b] = [C * Math.cos((H * Math.PI) / 180), C * Math.sin((H * Math.PI) / 180)]
    const [l, m, s] = [
      (L + 0.3963377774 * a + 0.2158037573 * b) ** 3,
      (L - 0.1055613458 * a - 0.0638541728 * b) ** 3,
      (L - 0.0894841775 * a - 1.291485548 * b) ** 3,
    ]
    return [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ].map((v) => Math.round(255 * Math.min(1, Math.max(0, v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055))))
  }
  const guia: Record<string, string> = {
    '--primary': '4B1FD1',
    '--primary-soft': 'ECE7FF',
    '--foreground': '15101F',
    '--muted-foreground': '5C5668',
    '--background': 'F4F3F7',
    '--rd-linea': 'E7E4ED',
    '--rd-amarillo': 'FFC828',
    '--success': '0B6B45',
    '--destructive': 'C4182B',
  }
  for (const [token, valor] of Object.entries(guia)) {
    const real = hex(t[token]!)
    const esperado = [0, 2, 4].map((i) => parseInt(valor.slice(i, i + 2), 16))
    assert.ok(real.every((v, i) => Math.abs(v - esperado[i]) <= 1), `${token} = ${real} y la guía dice ${esperado}`)
  }
})
