import { ATAJOS_DE_CUENTA, OPCIONES } from '../src/modules/cliente/cuenta-nucleo'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, sep } from 'node:path'
import { auditarRediseno, leerTokens as leerTokensSinTipar } from '../scripts/contraste.mjs'
import { DESTINOS_CLIENTE, DESTINOS_CLIENTE_NUEVO, esDestinoActivo } from '../src/components/layout/destinos-cliente'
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
 * QUIÉN ENCIENDE EL ÁMBITO. En la fase 1, la página interna de piezas; en la 2, el portal del cliente entero (su marco: encabezado y
 * barra). Cada fase añade aquí las suyas, junto con su comparación de capturas con el interruptor apagado.
 */
const PANTALLAS_CON_REDISENO = ['src/app/(admin)/layout.tsx', 'src/app/(cliente)/layout.tsx', 'src/app/(rediseno)/superadmin/rediseno/piezas/page.tsx', 'src/app/comprobante/[token]/page.tsx']
const PUERTA = 'src/components/rediseno/PuertaRediseno.tsx'

test('solo las pantallas ya rediseñadas usan el ámbito, y todas preguntan antes por el interruptor', () => {
  const usan = archivos('src').filter((f) => f.endsWith('.tsx') && f !== PUERTA && /rediseno\/(?:AmbitoRediseno|PuertaRediseno)'/.test(readFileSync(f, 'utf8'))).sort()
  assert.deepEqual(usan, PANTALLAS_CON_REDISENO)
  for (const f of usan) assert.match(readFileSync(f, 'utf8'), /redisenoEncendido\(/, f)
})

test('una pantalla que hoy tiene otro diseño entra por la puerta que se carga aparte: apagado, no descarga los estilos nuevos', () => {
  assert.match(readFileSync(PUERTA, 'utf8'), /dynamic\(\(\) => import\('\.\/AmbitoRediseno'\)/)
  const layout = readFileSync('src/app/(cliente)/layout.tsx', 'utf8')
  assert.match(layout, /<PuertaRediseno superficie="cliente">/)
  assert.doesNotMatch(layout, /AmbitoRediseno/, 'importarlo directo mete `rediseno.css` en la página de todos')
})

// ── 2b. El marco del cliente (fase 2) ───────────────────────────────────────

const nuevo = (label: string) => DESTINOS_CLIENTE_NUEVO.find((d) => d.label === label)!
const encendidos = (ruta: string) => DESTINOS_CLIENTE_NUEVO.filter((d) => esDestinoActivo(ruta, d)).map((d) => d.label)

test('la barra nueva son los cinco aprobados, en ese orden', () => {
  assert.deepEqual(DESTINOS_CLIENTE_NUEVO.map((d) => d.label), ['Inicio', 'Explorar', 'Mi QR', 'Carrito', 'Cuenta'])
  assert.equal(nuevo('Carrito').href, '/cliente/carrito')
  assert.equal(nuevo('Cuenta').href, '/cliente/menu', '«Cuenta» es el Menú de hoy: ninguna de sus filas se pierde')
})

test('cada pantalla del cliente enciende como mucho un destino, y ninguna que hoy encienda uno se queda sin ninguno', () => {
  const raiz = 'src/app/(cliente)'
  const rutas = archivos(raiz)
    .filter((f) => f.endsWith('/page.tsx'))
    .map((f) => f.slice(raiz.length, -'/page.tsx'.length).replace(/\/\([^)]+\)/g, '').replace(/\[[^\]]+\]/g, 'x'))
  assert.ok(rutas.length > 40, 'no se leyeron las pantallas')
  for (const r of rutas) {
    assert.ok(encendidos(r).length <= 1, `${r} enciende ${encendidos(r).join(' y ')}`)
    if (DESTINOS_CLIENTE.some((d) => esDestinoActivo(r, d))) assert.equal(encendidos(r).length, 1, `${r} no enciende ninguno`)
  }
})

/** Todo a lo que se llega desde «Cuenta»: sus tarjetas y atajos, y «Todas mis opciones». */
const ENTRADAS_DE_CUENTA = new Set([
  ...[...readFileSync('src/components/cliente/cuenta/CuentaNueva.tsx', 'utf8').matchAll(/href(?:: '|=")(\/[^'"]+)/g)].map((m) => m[1]!),
  ...ATAJOS_DE_CUENTA.map((a) => a.href),
  ...OPCIONES.flatMap((g) => g.filas.map((f) => f.href)),
])

test('la lista de «Mis negocios» es de Cuenta; la página de un negocio es de Explorar', () => {
  assert.deepEqual(encendidos('/cliente/empresas'), ['Cuenta'])
  assert.deepEqual(encendidos('/cliente/empresas/mi-negocio'), ['Explorar'])
  const menu = readFileSync('src/app/(cliente)/cliente/menu/page.tsx', 'utf8')
  assert.match(menu, /if \(await redisenoEncendido\(user\.email\)\) return <Cuenta /, 'apagado, el Menú queda como hoy')
  assert.ok(ENTRADAS_DE_CUENTA.has('/cliente/empresas'), 'ya no está en la barra: tiene que estar en Cuenta')
})

test('lo que salió del Inicio nuevo tiene su entrada en Cuenta', () => {
  for (const ruta of ['empresas', 'planes', 'novedades', 'invita-y-gana', 'excursiones', 'cerca', 'cupones', 'bonos', 'mis-promociones', 'pedidos', 'guardados']) {
    assert.ok(ENTRADAS_DE_CUENTA.has(`/cliente/${ruta}`), `/cliente/${ruta} se queda sin entrada`)
  }
})

test('el Inicio nuevo pinta solo las secciones de la demo', () => {
  const inicio = readFileSync('src/components/cliente/inicio-nuevo/InicioNuevo.tsx', 'utf8')
  const bloques = [...inicio.matchAll(/id="(inicio-[a-z-]+)"/g)].map((m) => m[1])
  assert.deepEqual(bloques, ['inicio-relampago', 'inicio-membresia', 'inicio-menos', 'inicio-negocios'])
  for (const ruta of ['/cliente/empresas', '/cliente/planes', '/cliente/novedades', '/cliente/excursiones', '/cliente/invita-y-gana']) {
    assert.ok(!inicio.includes(ruta), `${ruta} no la dibuja la demo en el Inicio`)
  }
})

test('el marco nuevo conserva todo lo que hace el de hoy', () => {
  const hoy = sinComentarios(readFileSync('src/components/layout/CustomerShell.tsx', 'utf8'))
  const marco = sinComentarios(readFileSync('src/components/layout/MarcoCliente.tsx', 'utf8'))
  for (const cosa of [
    'action="/cliente/buscar"',
    'role="search"',
    'id="buscador-membego"',
    'data-testid="campana-avisos"',
    'data-testid="campana-sin-leer"',
    'href="/cliente/cerca"',
    '<BannerDemo ',
    '<NotificacionesPush flotante />',
    'con-dock-inferior',
    '<SentryUserSync',
  ]) {
    assert.ok(hoy.includes(cosa), `el marco de hoy ya no tiene ${cosa}: actualiza los dos`)
    assert.ok(marco.includes(cosa), `falta ${cosa}`)
  }
  // La campana: hoy los avisos salen arriba de «Novedades»; en el diseño nuevo tienen su pantalla y «Novedades» está en Cuenta.
  assert.ok(hoy.includes('href="/cliente/novedades"'))
  assert.ok(marco.includes('href="/cliente/avisos"'))
  // Lo único que no lleva: la demo no dibuja el micrófono (decisión de Starlin, 30-12-2026). Apagado, sigue.
  assert.ok(hoy.includes('<BotonVoz inputId="buscador-membego"'))
  assert.ok(!marco.includes('BotonVoz'))
  assert.match(marco, /<ExcursionCarritoWrapper>[\s\S]*<NavegacionCliente[\s\S]*<BarraCliente \/>[\s\S]*<\/ExcursionCarritoWrapper>/)
  const barra = sinComentarios(readFileSync('src/components/layout/BarraCliente.tsx', 'utf8'))
  assert.match(barra, /unidades \+ items\.length/, 'un solo carrito: productos y excursiones')
  assert.match(barra, /aria-current=\{activo \? 'page' : undefined\}/)
  assert.match(barra, /safe-area-inset-bottom/)
  assert.match(CSS_LIMPIO, /--dock-inferior: 5\.5rem/, 'la barra flotante es más alta: el hueco del contenido y los avisos salen de aquí')
})

/** Archivos ya pasados al diseño nuevo. Sus letras salen de las clases de la guía (`text-h1`…`text-overline`), no de tamaños sueltos. */
const YA_REDISENADOS = [
  'src/components/layout/MarcoCliente.tsx',
  'src/components/layout/BarraCliente.tsx',
  ...archivos('src/components/cliente/inicio-nuevo'),
  ...archivos('src/components/cliente/descubrir'),
  ...archivos('src/components/cliente/cuenta'),
  'src/components/layout/MarcoEmpresa.tsx',
  ...archivos('src/components/admin/inicio-nuevo'),
]

test('lo ya rediseñado no lleva tamaños de letra puestos a mano', () => {
  for (const f of YA_REDISENADOS) {
    const src = sinComentarios(readFileSync(f, 'utf8')).replace('supports-[-webkit-touch-callout:none]:text-base', '')
    assert.deepEqual(src.match(/\btext-(?:xs|sm|base|lg|\d?xl|\[[\d.]+(?:px|rem)\])(?![\w-])/g) ?? [], [], f)
  }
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

// ── 4. Las medidas compactas de la guía (29 de diciembre de 2026) ───────────

/** Lo que declara una regla de `rediseno.css`, buscada por el texto exacto de su selector. La primera que aparece: la de base. */
function declarado(selector: string, propiedad: string): string | undefined {
  const i = CSS_LIMPIO.indexOf(`${selector} {`)
  assert.ok(i >= 0, `no existe la regla ${selector}`)
  const cuerpo = CSS_LIMPIO.slice(CSS_LIMPIO.indexOf('{', i) + 1, CSS_LIMPIO.indexOf('}', i))
  return cuerpo.match(new RegExp(`(?:^|[;\\s])${propiedad}:\\s*([^;]+);`))?.[1]
}
const BOTON = '& [data-variant]:where([data-size])'
const CAMPO = '& :is([data-slot="input"], [data-slot="select-nativo"], [data-slot="select-trigger"], [data-slot="textarea"])'

test('las medidas son las de GUIA-DISENO.md', () => {
  const guia: [que: string, selector: string, propiedad: string, px: number][] = [
    ['texto', '& body', 'font-size', 14],
    ['título de pantalla del cliente', '& .text-h1', 'font-size', 20],
    ['sección del cliente', '& .text-h2', 'font-size', 18],
    ['cifra grande', '& .text-kpi', 'font-size', 23],
    ['precio de tarjeta', '& [data-slot="price"][data-size="lg"] > span', 'font-size', 16],
    ['precio de ficha', '& [data-slot="price"][data-size="xl"] > span', 'font-size', 30],
    ['título de tarjeta', '& [data-slot="card-title"]', 'font-size', 16],
    ['tabla', '& [data-slot="tabla"] table', 'font-size', 13],
    ['botón pequeño', `${BOTON}:not([data-variant="link"])`, 'min-height', 38],
    ['botón principal', `${BOTON}:is([data-size="lg"], [data-size="xl"]):not([data-variant="link"])`, 'min-height', 46],
    ['botón de ícono', `${BOTON}:is([data-size="icon"], [data-size="icon-sm"])`, 'height', 40],
    ['campo', CAMPO, 'min-height', 44],
    ['radio del campo', CAMPO, 'border-radius', 13],
    ['chip', '& [data-slot="chip"]', 'min-height', 38],
    ['radio del chip', '& [data-slot="chip"]', 'border-radius', 13],
    ['radio de la etiqueta', '& [data-slot="promo-badge"]', 'border-radius', 7],
    ['radio del botón principal', ':root:has([data-rediseno])', '--rd-radio-boton', 16],
  ]
  // Los tokens de radio viven en el segundo bloque `:root:has([data-rediseno])`: se leen aparte.
  const token = (n: string) => CSS_LIMPIO.match(new RegExp(`${n}:\\s*([\\d.]+rem)`))?.[1]
  for (const [que, selector, propiedad, px] of guia) {
    const valor = propiedad.startsWith('--') ? token(propiedad) : declarado(selector, propiedad)
    assert.equal(valor, `${px / 16}rem`, que)
  }
  assert.equal(token('--rd-radio-tarjeta'), `${21 / 16}rem`)
  assert.equal(token('--rd-radio-hoja'), `${30 / 16}rem`)
  const panel = CSS_LIMPIO.slice(CSS_LIMPIO.indexOf(':root:has([data-rediseno="panel"]) {\n  --rd-radio-tarjeta'))
  assert.match(panel, /--rd-radio-tarjeta: 1\.4375rem;[\s\S]*?\.text-h1 \{ font-size: 1\.5625rem; \}/, 'tarjeta 23 y título 25 en el panel')
})

test('ninguna letra baja de 12, todas respetan el tamaño del teléfono, y 12 no se usa en ayudas, errores ni precios', () => {
  const letras = [...CSS_LIMPIO.matchAll(/font-size:\s*([^;]+);/g)].map((m) => m[1].trim())
  assert.ok(letras.length > 30, 'no se leyeron los tamaños')
  for (const l of letras.filter((v) => v !== 'max(1rem, 16px)')) {
    assert.match(l, /^[\d.]+rem$/, `${l}: los tamaños van en rem`)
    assert.ok(parseFloat(l) >= 0.75, `${l} es menos de 12`)
  }
  // `text-caption` escribe la ayuda y el error de cada campo, y el precio tachado.
  assert.equal(declarado('& :is(.text-small, .text-caption)', 'font-size'), '0.8125rem')
  assert.match(readFileSync('packages/ui/src/ui/campo.tsx', 'utf8'), /id=\{idError\} role="alert" className="text-caption/)
  assert.match(CSS_LIMPIO, /@supports \(-webkit-touch-callout: none\) \{[^}]*font-size: max\(1rem, 16px\)/, 'en iPhone los campos van a 16')
})

test('lo que se toca con el dedo responde en 44 como mínimo, aunque se vea más pequeño', () => {
  const dedo = CSS_LIMPIO.slice(CSS_LIMPIO.indexOf('@media (pointer: coarse)'))
  const inset = (re: RegExp) => 2 * 16 * parseFloat(dedo.match(re)![1])
  assert.ok(38 + inset(/data-slot="chip"\][^{]*::after \{[^}]*inset: -([\d.]+)rem;/) >= 44, 'botón, chip y selector')
  assert.ok(26 + inset(/data-slot="switch"\]::after \{[^}]*inset: -([\d.]+)rem 0;/) >= 44, 'interruptor')
})

test('con el diseño nuevo, lo que es fijo dentro de una pantalla se queda en la pantalla y los avisos tienen su estilo', () => {
  // La transición de entrada con `both` deja una transformación puesta: la barra de pedido, la de reservar y la felicitación
  // acababan al final de la página. Con «reducir movimiento» no se nota, así que una captura no basta para vigilarlo.
  assert.match(CSS, /\.animate-slide-up \{ animation-fill-mode: backwards; \}/)
  for (const [ruta, pieza] of [
    ['src/components/system/AvisoFlotante.tsx', 'aviso-flotante'],
    ['src/components/system/InstalarApp.tsx', 'aviso-instalar'],
    ['src/components/invitaciones/CelebracionOverlay.tsx', 'celebracion'],
  ]) {
    assert.ok(readFileSync(ruta, 'utf8').includes(`data-pieza="${pieza}"`), ruta)
    assert.ok(CSS.includes(`[data-pieza="${pieza}"]`), pieza)
  }
})
