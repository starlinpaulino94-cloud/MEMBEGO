/**
 * Contrato retail del cliente (F1 · Stitch S01–S04).
 *
 * Destinos fijos (Inicio · Marketplace · Mi QR · Mis negocios · Menú), carcasa propia
 * del cliente, Inter y azules comerciales en ámbito .retail. AppShell quedó
 * para el personal, sin dock inferior.
 *
 * Ejecutar: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  DESTINOS_CLIENTE,
  esDestinoActivo,
} from '../src/components/layout/destinos-cliente'

const RAIZ = join(__dirname, '..')
const leer = (r: string) => readFileSync(join(RAIZ, r), 'utf8')

test('la navegación del cliente es una lista fija, en su orden', () => {
  // Fase 3 · tarjeta 3.1: el Marketplace (lo de todos) y «Mis negocios» (lo propio) sustituyen a
  // «Cuenta» y «Beneficios». Lo que esta prueba protege es que la lista sea la MISMA para todas las
  // empresas y en todos los tamaños, y que nadie la reordene sin querer.
  assert.deepEqual(
    DESTINOS_CLIENTE.map((d) => d.href),
    [
      '/cliente/inicio',
      '/cliente/explorar?ver=ofertas',
      '/cliente/qr',
      '/cliente/empresas',
      '/cliente/menu',
    ]
  )
  assert.deepEqual(
    DESTINOS_CLIENTE.map((d) => d.label),
    ['Inicio', 'Marketplace', 'Mi QR', 'Mis negocios', 'Menú']
  )
})

test('cada destino apunta a una pantalla que existe', () => {
  // Un destino sin página es un enlace a un 404 en la barra principal de la
  // app. Se comprueba contra el árbol de rutas, no contra una lista a mano.
  for (const d of DESTINOS_CLIENTE) {
    const ruta = d.href.split('?')[0]!.replace(/^\//, '')
    assert.ok(
      existsSync(join(RAIZ, 'src', 'app', '(cliente)', ruta, 'page.tsx')),
      `«${d.label}» apunta a ${d.href} y ahí no hay pantalla`
    )
  }
})

test('una ruta que cuelga de un destino lo marca activo; una parecida no', () => {
  const [inicio, market, qr, negocios, menu] = DESTINOS_CLIENTE
  assert.ok(inicio && market && qr && negocios && menu)
  assert.equal(esDestinoActivo('/cliente/explorar', market), true, 'La consulta del enlace no cuenta.')
  assert.equal(esDestinoActivo('/cliente/promociones/abc', market), true, 'Los enlaces de antes siguen teniendo pestaña.')
  assert.equal(esDestinoActivo('/cliente/empresas/mi-negocio', negocios), true)
  assert.equal(esDestinoActivo('/cliente/perfil', menu), true, '«Cuenta» vive dentro de Menú.')
  assert.equal(esDestinoActivo('/cliente/pagos/abc', menu), true)
  assert.equal(esDestinoActivo('/cliente/tarjetas', menu), true, '«Mis tarjetas» vive dentro de Menú.')
  assert.equal(esDestinoActivo('/mis-membresias', qr), true, 'La wallet vive bajo Mi QR.')
  // `/cliente/perfilado` NO es `/cliente/perfil`: el prefijo se compara por
  // segmento, no por texto, o media app se marcaría activa a la vez.
  assert.equal(esDestinoActivo('/cliente/perfilado', menu), false)
  assert.equal(esDestinoActivo('/cliente/ofertas-membego', market), false)
  assert.equal(esDestinoActivo('/cliente/inicio', menu), false)
})

test('dock y pestañas leen la misma lista, y el dock no vuelve a ser variable', () => {
  const dock = leer('src/components/layout/BottomNav.tsx')
  const tabs = leer('src/components/layout/TabsEscritorio.tsx')
  assert.match(dock, /DESTINOS_CLIENTE/)
  assert.match(tabs, /DESTINOS_CLIENTE/)
  assert.doesNotMatch(dock, /FLEX_CANDIDATOS|qrHref|hiddenNav/)
  assert.match(dock, /--dock-inferior/)
})

test('las pestañas de escritorio dicen en cuál estás', () => {
  const tabs = leer('src/components/layout/TabsEscritorio.tsx')
  assert.match(
    tabs,
    /aria-current=\{activo \? 'page' : undefined\}/,
    'Sin `aria-current` las cinco pestañas se ven y se anuncian iguales.'
  )
})

test('existen las rutas /cliente/menu y /cliente/qr', () => {
  assert.ok(existsSync(join(RAIZ, 'src/app/(cliente)/cliente/menu/page.tsx')))
  assert.ok(existsSync(join(RAIZ, 'src/app/(cliente)/cliente/qr/page.tsx')))
  assert.ok(existsSync(join(RAIZ, 'src/app/(cliente)/cliente/tarjetas/page.tsx')))
})

test('el layout del cliente usa CustomerShell + Inter + retail, no AppShell', () => {
  const src = leer('src/app/(cliente)/layout.tsx')
  assert.match(src, /CustomerShell/)
  assert.match(src, /Inter\(/)
  assert.match(src, /retail/)
  assert.doesNotMatch(src, /AppShell/)
})

test('CustomerShell: header, ubicación, pestañas y dock', () => {
  const src = leer('src/components/layout/CustomerShell.tsx')
  assert.match(src, /action="\/cliente\/buscar"/)
  assert.match(src, /href="\/cliente\/cerca"/)
  // El círculo de perfil SALIÓ de la cabecera (2026-10-30): solo quedan buscador,
  // campana y carrito. El perfil sigue alcanzable desde «Menú» → «Mi cuenta».
  assert.doesNotMatch(src, /href="\/cliente\/perfil"/, 'el avatar volvió a la cabecera: sobra, «Mi cuenta» está en Menú')
  assert.match(
    leer('src/app/(cliente)/cliente/menu/page.tsx'),
    /href: '\/cliente\/perfil', label: 'Mi cuenta'/,
    'Sin la fila en Menú no hay forma de llegar al perfil.'
  )
  assert.ok(DESTINOS_CLIENTE.some((d) => d.href === '/cliente/menu'))
  // El atajo al escáner SALIÓ de la cabecera con el rediseño del Inicio, y no
  // se perdió: «Mi QR» es uno de los destinos del dock, que se alcanza desde
  // cualquier pantalla. Lo que hay que vigilar es eso —que siga alcanzable—, no
  // que el enlace esté en un sitio concreto.
  assert.doesNotMatch(src, /href="\/cliente\/qr"/, 'el atajo volvió a la cabecera: sobra, ya está en el dock')
  assert.ok(
    DESTINOS_CLIENTE.some((d) => d.href === '/cliente/qr'),
    'Mi QR desapareció del dock y tampoco está en la cabecera: no hay forma de llegar'
  )
  assert.match(src, /<BottomNav \/>/)
  assert.match(src, /<TabsEscritorio \/>/)
  assert.match(src, /con-dock-inferior/)
  // El aviso de empresa de práctica se pintaba dos veces: arriba del contenido
  // y otra vez bajo el dock. Uno solo, y por encima de lo que avisa.
  assert.equal(
    src.match(/<BannerDemo /g)?.length,
    1,
    'El banner de demo se pinta una sola vez.'
  )
})

test('AppShell ya no pinta dock inferior', () => {
  const src = leer('src/components/layout/AppShell.tsx')
  assert.doesNotMatch(src, /BottomNav|qrHref|BOTTOM_NAV_ROLES|hasBottomNav/)
})

test('el ámbito retail existe con tokens de una sola fuente', () => {
  const css = leer('src/app/globals.css')
  assert.match(css, /\.retail \{/)
  assert.match(css, /\.retail-header/)
  assert.match(css, /--color-retail-blue: #0284c7/)
})

// ── D10 · un solo Inicio ─────────────────────────────────────────────────────
//
// Había dos: el retail solo aparecía si la empresa había publicado
// composición, y el resto del tiempo se veía la pantalla anterior íntegra.
// Estas guardias vigilan que no vuelvan a ser dos, y que las seis capacidades
// que solo vivían en la vieja sigan teniendo casa.

test('la pantalla anterior del Inicio ya no existe, ni nadie la nombra', () => {
  assert.equal(
    existsSync(join(RAIZ, 'src/components/cliente/inicio/InicioPrevio.tsx')),
    false,
    'InicioPrevio era el Inicio anterior completo; D10 lo retira.'
  )
  const page = leer('src/app/(cliente)/cliente/inicio/page.tsx')
  assert.match(page, /InicioRetail/)
  assert.doesNotMatch(
    page,
    /InicioPrevio/,
    'El Inicio no puede volver a tener una pantalla de respaldo con el diseño viejo.'
  )
})

test('el diseño del Inicio es el estado por defecto, no un premio por publicar', () => {
  // Segunda corrección de D10. La primera dejó un solo Inicio, pero los siete
  // bloques solo se veían con composición publicada; sin ella caía a un carril
  // de ofertas que era la pantalla vieja con otro nombre — y en una base donde
  // nadie ha publicado, el diseño no lo veía NADIE.
  const pantalla = leer('src/components/cliente/inicio/InicioRetail.tsx')
  assert.match(
    pantalla,
    /comercial: InicioVista\n/,
    'La mitad comercial ya no es opcional: la vista siempre existe.'
  )
  assert.doesNotMatch(
    pantalla,
    /RetailOfertas/,
    'El respaldo de ofertas era la pantalla vieja con otro nombre.'
  )
  assert.equal(
    existsSync(join(RAIZ, 'src/components/cliente/inicio/RetailOfertas.tsx')),
    false
  )
  const lectura = leer('src/modules/home/lectura.ts')
  assert.match(
    lectura,
    /publicada\?\.tipos \?\? TIPOS_BLOQUE/,
    'Sin composición, los bloques son los siete del contrato con datos del marketplace.'
  )
  assert.match(
    lectura,
    /heroesPorDefecto/,
    'El hero por defecto sale de las promociones destacadas: contenido real.'
  )
  // Rediseño violeta (2026-09-10): la wallet salió del Inicio — su pantalla
  // es /mis-membresias. Que la vista comercial siempre exista sigue vigente.
  assert.match(pantalla, /InicioComercial/, 'La mitad comercial es la pantalla.')
})

test('las capacidades del Inicio anterior siguen teniendo dónde vivir', () => {
  const src = leer('src/components/cliente/inicio/InicioRetail.tsx')
  for (const [capacidad, marca] of [
    // El motor de experiencias habla por el POPUP: su héroe se retiró del
    // Inicio por decisión del usuario (2026-09-10).
    ['motor de experiencias (aviso)', /PopupInteligente/],
    ['invitación (referidos)', /VibeReferidos/],
  ] as const) {
    assert.match(src, marca, `Se perdió la capacidad: ${capacidad}.`)
  }
  // «Primeros pasos» salió del Inicio (el dueño no quiere nada pendiente fijo
  // ahí, 2026-12-24) y vive en el Menú.
  assert.match(leer('src/app/(cliente)/cliente/menu/page.tsx'), /OnboardingClienteFirstVisit/, 'Se perdió la capacidad: onboarding.')
  assert.doesNotMatch(src, /Onboarding/, 'El Inicio no lleva pasos pendientes fijos.')
  // La WALLET vive en su pantalla (rediseño violeta: el Inicio ya no la trae).
  assert.match(
    leer('src/app/(cliente)/mis-membresias/page.tsx'),
    /WalletStack/,
    'La wallet perdió su pantalla.'
  )
  // Las NOVEDADES de empresas seguidas tienen pantalla propia (la campana).
  assert.match(
    leer('src/app/(cliente)/cliente/novedades/page.tsx'),
    /FeedNovedades/,
    'El feed de novedades perdió su pantalla.'
  )
  // La prueba social (EN VIVO) NO está en la lista: se retiró del Inicio por
  // decisión del usuario (2026-09-09). Que no vuelva por accidente.
  assert.equal(
    existsSync(join(RAIZ, 'src/components/engagement/PruebaSocial.tsx')),
    false,
    'La sección EN VIVO se retiró del Inicio; su componente no debe volver.'
  )
  assert.equal(
    existsSync(join(RAIZ, 'src/components/cliente/inicio/RetailExperiencia.tsx')),
    false,
    'El héroe del motor se retiró del Inicio (el popup basta); no debe volver.'
  )
  // La gamificación no tiene sección propia: su chip de puntos viaja en la
  // cabecera de la pantalla de la wallet.
  assert.match(leer('src/app/(cliente)/mis-membresias/page.tsx'), /gamificacion/)
})

test('el Inicio no repite el buscador ni el saludo que ya da la carcasa', () => {
  const src = leer('src/components/cliente/inicio/InicioRetail.tsx')
  assert.doesNotMatch(src, /Buscador/, 'El buscador vive en CustomerShell; repetirlo es navegación duplicada.')
  assert.doesNotMatch(src, /Cerca de m/, 'La barra de ubicación ya está en la carcasa.')
  assert.equal(
    existsSync(join(RAIZ, 'src/components/cliente/inicio/BuscadorSimple.tsx')),
    false,
    'El buscador del Inicio anterior duplicaba el de la cabecera.'
  )
})

// ── Utilidades que no existen ────────────────────────────────────────────────
//
// `--primary-soft` y `--primary-hover` son variables CSS, pero el tema las
// registra como colores con el prefijo `brand-`. Escribir `bg-primary-soft`
// compila, no avisa y NO PINTA NADA: el icono de Mi QR salió sin su fondo y la
// franja de ofertas relámpago sin el suyo, y solo se vio en una captura.
//
// Esta guardia mira el alias, no el estilo: si alguien añade un alias nuevo al
// tema, aquí se añade su nombre y sigue valiendo.

test('nadie usa el nombre corto de un color que el tema registra con prefijo', () => {
  const alias = ['primary-soft', 'primary-hover']
  const culpables: string[] = []
  const revisar = (dir: string) => {
    for (const entrada of readdirSync(join(RAIZ, dir), { withFileTypes: true })) {
      const rel = `${dir}/${entrada.name}`
      if (entrada.isDirectory()) revisar(rel)
      else if (/\.tsx?$/.test(entrada.name)) {
        const src = readFileSync(join(RAIZ, rel), 'utf8')
        for (const a of alias) {
          // El prefijo `brand-` delante es el uso correcto y no cuenta.
          if (new RegExp(`(?<!brand-)\b(bg|text|border|ring)-${a}\b`).test(src)) {
            culpables.push(`${rel} → ${a}`)
          }
        }
      }
    }
  }
  revisar('src')
  assert.deepEqual(
    culpables,
    [],
    'Estas clases no existen y fallan en silencio; usa el prefijo `brand-`:\n  ' +
      culpables.join('\n  ')
  )
})
