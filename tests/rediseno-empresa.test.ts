import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import {
  CLAVES_BADGE,
  breadcrumbs,
  pestanasDeModulo,
  resolverRuta,
  rutasOfrecidas,
  visibleWorkspaces,
  workspaceLanding,
  type CapacidadNav,
  type ContextoNav,
} from '../src/components/layout/nav-config'
import { bloquesDelResumen, bloquesDelResumenNuevo } from '../src/modules/admin/resumen/bloques'
import { detalleDePagos, fraseDeExistencias, pasosAMostrar, siguientePaso, sinCosto, sumarDinero, trazoDeVentas, venceElInventario, ventasPorHora } from '../src/modules/admin/resumen/inicio-nuevo-nucleo'
import type { AdminSection } from '../src/lib/auth/permissions'
import { ADMIN_ROLES, type AppRole } from '../src/types'

/** EL PANEL DE LA EMPRESA EN EL DISEÑO NUEVO (fase 6): el menú no pierde ni regala pantallas, y el Inicio respeta los permisos. */

// Primero los de línea: uno dice «/admin/*» y, al revés, se tragaba el archivo entero hasta el siguiente cierre.
const sinComentarios = (s: string) => s.replace(/(^|[^:])\/\/.*$/gm, '$1').replace(/\/\*[\s\S]*?\*\//g, '')
const leer = (f: string) => sinComentarios(readFileSync(f, 'utf8'))

// ── 1. El menú ──────────────────────────────────────────────────────────────

const CAPACIDADES: CapacidadNav[] = [
  'CITAS',
  'SEGUIMIENTO',
  'RULETA',
  'EXCURSIONES',
  'POS_CAJA',
  'CRM',
  'PUBLICACIONES',
  'MENSAJERIA',
  'CATALOGO_UNIFICADO',
  'PEDIDOS_MEMBEGO',
  'DEALS_MARKETPLACE',
  'MEMBEGO_SUPPLIER',
  'HOME_BUILDER',
]
const ROLES: AppRole[] = [...new Set<AppRole>([...ADMIN_ROLES, 'EMPLEADO'])]
/** Sin dato de capacidades, con todas, con ninguna y con cada una por separado. */
const EMPRESAS: (CapacidadNav[] | undefined)[] = [undefined, CAPACIDADES, [], ...CAPACIDADES.map((c) => [c])]
const unicas = (c: ContextoNav) => [...new Set(rutasOfrecidas(c))].sort()

/**
 * Pantallas a las que hoy se llega desde DENTRO de otra (botones de Reportes, del portal de proveedor, o la portada, que solo
 * existe con el diseño nuevo), o que nacen del diseño aprobado («Visitas de hoy», con su Revertir: decisión del 30 de diciembre
 * de 2026; antes era un recuadro al pie del escáner). El menú nuevo las pone como pestañas, pero solo a quien ya tiene la pantalla de la que cuelgan.
 */
/** «Ajustar usos» salió de la ficha de cada miembro a su propia pantalla; «Mensajes» avisa a un grupo, como Notificaciones, y la ve quien ve esa. */
const NUEVAS: Record<string, string> = { '/admin/membresias/ajuste': '/admin/membresias', '/admin/whatsapp': '/admin/notificaciones' }
const CUELGA_DE = (ruta: string) =>
  NUEVAS[ruta] ??
  (ruta === '/admin/personalizacion/portada' ? '/admin/personalizacion' : ruta === '/admin/scanner/visitas' ? '/admin/scanner' : (ruta.match(/^\/admin\/(?:reportes|supply)(?=\/)/)?.[0] ?? null))

test('el menú nuevo ofrece las mismas pantallas que el de hoy, para cada rol y cada empresa: ni una menos, ni una de más', () => {
  for (const role of ROLES) {
    for (const capacidades of EMPRESAS) {
      const ctx: ContextoNav = { role, scope: 'COMPANY', capacidades }
      const quien = `${role} con ${capacidades ? capacidades.join('+') || 'ninguna capacidad' : 'capacidades sin leer'}`
      const hoy = unicas(ctx)
      const nuevas = unicas({ ...ctx, menuNuevo: true })
      assert.deepEqual(hoy.filter((r) => !nuevas.includes(r)), [], `${quien}: se pierden`)
      assert.deepEqual(nuevas.filter((r) => !hoy.includes(r) && !hoy.includes(CUELGA_DE(r) ?? '')), [], `${quien}: sobran`)
    }
  }
})

test('una pantalla negada a una persona tampoco está en el menú nuevo', () => {
  const ctx: ContextoNav = { role: 'GERENTE', scope: 'COMPANY', capacidades: CAPACIDADES, menuNuevo: true }
  for (const ruta of unicas(ctx)) {
    assert.ok(!unicas({ ...ctx, ocultas: [ruta] }).includes(ruta), ruta)
  }
})

test('los grupos son los nueve de la demo y «Aplicaciones», en su orden', () => {
  const [empresa] = visibleWorkspaces({ role: 'ADMINISTRADOR', scope: 'COMPANY', capacidades: CAPACIDADES, menuNuevo: true })
  assert.deepEqual(
    empresa!.groups.map((g) => [g.label, g.items.map((i) => i.label)]),
    [
      ['Menú', ['Inicio', 'Pedidos', 'Productos', 'Ofertas', 'Membresías', 'Clientes', 'Marketing', 'Reportes', 'Ajustes']],
      ['Aplicaciones', ['Citas', 'Caja', 'Excursiones', 'Prospectos', 'Inventario avanzado', 'Integraciones', 'Entregas Membego']],
    ]
  )
})

test('ninguna pantalla sale dos veces en el menú nuevo', () => {
  for (const role of ROLES) {
    const rutas = rutasOfrecidas({ role, scope: 'COMPANY', capacidades: CAPACIDADES, menuNuevo: true })
    assert.deepEqual(rutas.filter((r, i) => rutas.indexOf(r) !== i), [], role)
  }
})

test('cada pantalla del menú nuevo resalta su grupo, tiene su pestaña encendida y su camino', () => {
  const ctx: ContextoNav = { role: 'ADMINISTRADOR', scope: 'COMPANY', capacidades: CAPACIDADES, menuNuevo: true }
  for (const ruta of unicas(ctx)) {
    assert.ok(resolverRuta(ruta, ctx), `${ruta} no resalta nada en el menú`)
    assert.ok(breadcrumbs(ruta, ctx).length > 0, ruta)
    const barra = pestanasDeModulo(ruta, ctx)
    if (barra) assert.equal(barra.pestanas.filter((p) => p.activa).length, 1, `${ruta}: una sola pestaña encendida`)
  }
})

test('quien solo es proveedor de Membego conserva su menú de siempre', () => {
  const ctx: ContextoNav = { role: 'ADMINISTRADOR', scope: 'COMPANY', capacidades: ['MEMBEGO_SUPPLIER'], soloProveedor: true }
  assert.deepEqual(unicas({ ...ctx, menuNuevo: true }), unicas(ctx))
  assert.deepEqual(visibleWorkspaces({ ...ctx, menuNuevo: true }).map((w) => w.id), visibleWorkspaces(ctx).map((w) => w.id))
})

test('entrar a la empresa aterriza en el Inicio, o en lo primero que esa persona puede abrir', () => {
  for (const role of ADMIN_ROLES) {
    const ctx: ContextoNav = { role, scope: 'COMPANY', capacidades: CAPACIDADES, menuNuevo: true }
    for (const w of visibleWorkspaces(ctx)) assert.ok(rutasOfrecidas(ctx).includes(workspaceLanding(w, ctx)!), `${role} · ${w.id}`)
  }
})

test('los contadores del menú nuevo son reales y apagado no cuestan nada', () => {
  assert.ok(CLAVES_BADGE.includes('pedidosNuevos'))
  const badges = leer('src/modules/navegacion/badges.ts')
  assert.match(badges, /if \(conPedidos && companyId\) tareas\.push\(\{ clave: 'pedidosNuevos'/)
  assert.match(badges, /conPedidos = false/)
  assert.match(leer('src/app/(admin)/layout.tsx'), /\{ conPedidos: nuevo \}/)
})

// ── 2. El marco ─────────────────────────────────────────────────────────────

test('el layout de la empresa pregunta por el interruptor: apagado, el marco es el de hoy', () => {
  const src = leer('src/app/(admin)/layout.tsx')
  assert.match(src, /redisenoEncendido\(user\.email\)/)
  assert.match(src, /ctx: nuevo \? \{ \.\.\.ctxDeHoy, menuNuevo: true \} : ctxDeHoy/)
  assert.match(src, /if \(nuevo\) \{\s*return \(\s*<PuertaRediseno superficie="panel">\s*<MarcoEmpresa \{\.\.\.marco\}>\{contenido\}<\/MarcoEmpresa>/)
  assert.match(src, /return \(\s*<AppShell \{\.\.\.marco\} sedeEmpresa=\{sedeEmpresaActiva\}>\s*\{contenido\}/)
})

test('el marco nuevo conserva lo que hace el de hoy: avisos, barra de carga, conmutador, buscador y campana', () => {
  const marco = leer('src/components/layout/MarcoEmpresa.tsx')
  for (const cosa of ['<NavProgress />', '<NotificacionesPush />', 'data-superficie="panel"', '<AppHeader', 'conmutadorEmpresa ??', 'pestanasDeModulo(']) {
    assert.ok(marco.includes(cosa), `falta ${cosa}`)
  }
  // Las pantallas salen de nav-config: una ruta escrita aquí sería un segundo menú.
  assert.doesNotMatch(marco, /['"]\/admin\//)
  const cabecera = leer('src/components/layout/AppHeader.tsx')
  for (const cosa of ['<NotificationBell', '<ThemeToggle />', '<CommandPalette ctx={ctx} />', '<MenuUsuario']) assert.ok(cabecera.includes(cosa), cosa)
  assert.match(cabecera, /\{marca \? null : <BotonComoSeHace \/>\}/)
  assert.match(cabecera, /puedeCanjear && !marca/)
})

// ── 3. El Inicio ────────────────────────────────────────────────────────────

const conSecciones = (...s: AdminSection[]) => ({ puede: (x: AdminSection) => s.includes(x), conFinanzas: false, conEmpleados: false })

test('el Inicio nuevo abre cada bloque con el mismo permiso que el Resumen de hoy', () => {
  const nada = bloquesDelResumenNuevo(conSecciones())
  assert.deepEqual([nada.hoy, nada.mes, nada.graficas, nada.grafica], [[], [], [], null])
  const todas: AdminSection[] = ['pagos', 'riesgo', 'scanner', 'citas', 'promociones', 'membresias', 'clientes', 'audiencia']
  const todo = bloquesDelResumenNuevo(conSecciones(...todas))
  assert.deepEqual(todo.hoy, ['pagos', 'riesgo', 'mostrador', 'promosVencen'])
  assert.deepEqual(todo.graficas, ['canjes', 'registros'])
  // Cada bloque desaparece al quitar su sección, y solo él.
  for (const [seccion, bloque] of [['pagos', 'pagos'], ['riesgo', 'riesgo'], ['promociones', 'promosVencen']] as const) {
    assert.ok(!bloquesDelResumenNuevo(conSecciones(...todas.filter((s) => s !== seccion))).hoy.includes(bloque), bloque)
  }
  assert.ok(!todo.mes.includes('interacciones'), 'no hay de dónde medirlas: no se pinta «Sin dato»')
  // El de hoy no cambia: sigue con sus topes y una sola gráfica.
  const hoy = bloquesDelResumen(conSecciones(...todas))
  assert.equal(hoy.hoy.length, 3)
  assert.equal(hoy.graficas, undefined)
})

test('el dinero del Inicio solo se pide para quien puede verlo, y con la cuenta de Finanzas', () => {
  const pagina = leer('src/app/(admin)/admin/dashboard/page.tsx')
  assert.match(pagina, /\{ dinero: conFinanzas, pedidos: ve\('\/admin\/pedidos-membego'\), inventario: ve\('\/admin\/inventario'\), ofertar, citas: ve\('\/admin\/citas'\) \}/)
  assert.match(pagina, /const ofertar = ve\('\/admin\/deals'\) && crearOferta/)
  const carga = leer('src/modules/admin/resumen/inicio-nuevo.ts')
  assert.match(carga, /import \{ cobrosEntre, totalCobrado \} from '@\/modules\/admin\/reportes\/dinero'/)
  assert.doesNotMatch(carga, /montoPagado|pagoConfirmado/, 'qué cuenta como cobrado lo dice Finanzas, no esta pantalla')
})

test('todo enlace del Inicio nuevo pasa por el permiso de su pantalla', () => {
  for (const f of readdirSync('src/components/admin/inicio-nuevo')) {
    const src = leer(`src/components/admin/inicio-nuevo/${f}`)
    for (const [ruta] of src.replace(/^import .*$/gm, '').matchAll(/\/admin\/[\w-]+/g)) {
      const comprobada = src.includes(`ve('${ruta}`) || src.includes(`ir('${ruta}`)
      // Los pedidos, las existencias y la oferta llegan ya filtrados desde la página (ver la prueba de arriba).
      const desdeLaPagina = ['/admin/pedidos-membego', '/admin/inventario', '/admin/deals', '/admin/catalogo', '/admin/scanner'].includes(ruta)
      assert.ok(comprobada || desdeLaPagina, `${f}: ${ruta}`)
    }
  }
})

test('la curva de ventas termina en la hora actual y usa la hora del negocio', () => {
  const tz = 'America/Santo_Domingo'
  const ahora = new Date('2027-01-05T18:30:00Z') // 2:30 p. m. en Santo Domingo
  const horas = ventasPorHora([{ monto: 100, fecha: new Date('2027-01-05T13:10:00Z') }, { monto: 50.5, fecha: new Date('2027-01-05T18:05:00Z') }], ahora, tz)
  assert.deepEqual(horas, [0, 100, 0, 0, 0, 0, 50.5], 'de las 8 a las 14')
  assert.equal(ventasPorHora([{ monto: 10, fecha: new Date('2027-01-05T09:00:00Z') }], ahora, tz).length, 10, 'una venta a las 5 de la mañana adelanta el inicio')
  // De madrugada, sin ventas, sigue habiendo una línea que dibujar.
  assert.ok(ventasPorHora([], new Date('2027-01-05T04:10:00Z'), tz).length >= 2)
  assert.equal(sumarDinero([0.1, 0.2, 0.3]), 0.6)
})

test('sin ventas la curva es plana, y nunca dibuja un número que no existe', () => {
  assert.equal(trazoDeVentas([0, 0]), 'M0 108C300 108 300 108 600 108L600 120L0 120Z')
  assert.match(trazoDeVentas([0, 10, 5]), /^M0 108C[\d. ]+ 20C/)
  for (const h of [[], [5], [0, 3, 9]]) assert.doesNotMatch(trazoDeVentas(h), /NaN|Infinity/)
})

test('cada pedido abierto dice su siguiente paso; entregar se hace con el QR', () => {
  assert.deepEqual((['AWAITING_MERCHANT', 'IN_PROGRESS', 'READY', 'COMPLETED', 'CANCELLED'] as const).map(siguientePaso), ['aceptar', 'listo', 'entregar', null, null])
})

test('las frases del Inicio dicen uno y varios, y callan lo que es cero', () => {
  assert.equal(detalleDePagos({ transferencias: 3, sucursal: 1, compras: 0, cambios: 1 }), '3 transferencias, 1 en sucursal, 1 cambio de plan')
  assert.equal(fraseDeExistencias([{ nombre: 'Café', quedan: 1 }, { nombre: 'Cera', quedan: 0 }], 5), 'Café, queda 1. Cera, agotado. Y 3 más')
  assert.equal(fraseDeExistencias([], 0), '')
})

test('«Termina de configurar» enseña lo último hecho y lo que sigue, con lo obligatorio primero', () => {
  const p = (key: string, done: boolean, requeridoParaPublicar = false) => ({ key, done, requeridoParaPublicar })
  const salida = pasosAMostrar([p('a', true), p('b', true), p('c', true), p('d', false), p('e', false, true), p('f', false), p('g', false)])
  assert.deepEqual(salida.map((x) => x.key), ['b', 'c', 'e', 'd', 'f'])
})

test('Inventario: lo ya vencido y lo que no tiene costo se dicen, nunca se callan', () => {
  assert.equal(venceElInventario(0, 0), 'Nada')
  assert.equal(venceElInventario(0, 2), '2 ya vencidos')
  assert.equal(venceElInventario(2, 1), '2 lotes, 1 ya vencido')
  assert.equal(sinCosto(0), '')
  assert.equal(sinCosto(null), '')
  assert.equal(sinCosto(7), ', sin contar 7 sin costo')
})

test('«Campañas segmentadas» vive dentro de «Campañas»; quien solo tiene aquella conserva su pestaña', () => {
  const ctx: ContextoNav = { role: 'ADMIN_EMPRESA', scope: 'COMPANY', menuNuevo: true }
  const barra = pestanasDeModulo('/admin/audiencia/campanas', ctx)!
  assert.ok(!barra.pestanas.some((p) => p.href === '/admin/audiencia/campanas'))
  assert.equal(barra.pestanas.find((p) => p.activa)?.href, '/admin/campanas')
  const sola = pestanasDeModulo('/admin/audiencia/campanas', { ...ctx, ocultas: ['/admin/campanas'] })
  assert.ok(!sola || sola.pestanas.some((p) => p.href === '/admin/audiencia/campanas' && p.activa))
})

test('sin el editor de inicio, la pestaña «Portada» no se ofrece: la pantalla no existe', () => {
  const con = (capacidades: CapacidadNav[]) => rutasOfrecidas({ role: 'ADMIN_EMPRESA', scope: 'COMPANY', menuNuevo: true, capacidades }).includes('/admin/personalizacion/portada')
  assert.ok(con(['HOME_BUILDER']))
  assert.ok(!con([]))
})

test('toda capacidad que esconde algo del menú llega al menú: si falta en la lista, la pantalla desaparece para todos', () => {
  const tipo = /export type CapacidadNav =([\s\S]*?)\n\n/.exec(leer('src/components/layout/nav-config.ts'))![1]!
  const lista = /CAPACIDADES_DEL_MENU[^=]*= \[([\s\S]*?)\n\]/.exec(leer('src/modules/navegacion/contexto.ts'))![1]!
  for (const [, c] of tipo.matchAll(/'(\w+)'/g)) assert.ok(lista.includes(`'${c}'`), c)
})
