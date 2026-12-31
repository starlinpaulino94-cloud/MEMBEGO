import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ATAJOS_DE_CUENTA, cuantos, detalleDelVehiculo, inicioDelAnio, nombreDelVehiculo, OPCIONES, opcionesVisibles, pasosDeLaGuia, textoDelAhorro, textoDePuntos, zonaEnTexto } from '../src/modules/cliente/cuenta-nucleo'

/** REDISEÑO · la Cuenta (fase 5, entrega 5.1). */

const leer = (ruta: string) => readFileSync(join(process.cwd(), ruta), 'utf8')
const CLIENTE = 'src/app/(cliente)/cliente'
const CUENTA = 'src/components/cliente/cuenta'
/** El código, sin lo que cuentan los comentarios. */
const codigo = (ruta: string) => leer(ruta).replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '')
const enlaces = (src: string) => [...src.matchAll(/href(?:: '|="|=\{')(\/[^'"]*)/g)].map((m) => m[1]!)

const EN_OPCIONES = OPCIONES.flatMap((g) => g.filas.map((f) => f.href))
const EN_CUENTA = [...enlaces(leer(`${CUENTA}/CuentaNueva.tsx`)), ...ATAJOS_DE_CUENTA.map((a) => a.href)]
const EN_AJUSTES = enlaces(leer(`${CUENTA}/AjustesNuevos.tsx`))

test('ninguna opción del Menú de siempre se queda sin entrada en la Cuenta nueva', () => {
  const menu = codigo(`${CLIENTE}/menu/page.tsx`)
  const deHoy = enlaces(menu.slice(menu.indexOf('const FILAS'), menu.indexOf('async function Cuenta')))
  assert.ok(deHoy.length >= 13, 'no se leyeron las filas del Menú')
  for (const href of [...deHoy, '/cliente/ajustes']) assert.ok([...EN_CUENTA, ...EN_OPCIONES].includes(href), `${href} se queda sin entrada`)
})

test('lo que se hace en la Configuración y el Perfil de siempre tiene su entrada en los Ajustes nuevos', () => {
  for (const href of ['/cliente/perfil', '/cliente/ajustes/ubicacion', '/cliente/ajustes/contrasena', '/cliente/ajustes/tarjetas', '/cliente/vehiculos', '/cliente/identidad', '/descargar', '/privacy', '/eliminar-cuenta']) {
    assert.ok(EN_AJUSTES.includes(href), `${href} se queda sin entrada`)
  }
  assert.match(leer(`${CUENTA}/AjustesNuevos.tsx`), /<form method="post" action="\/auth\/salir">/, 'cerrar sesión')
})

test('lo que es de la persona no se esconde aunque el negocio activo no lo use; lo del negocio sí', () => {
  const todas = opcionesVisibles(EN_OPCIONES).flatMap((g) => g.filas.map((f) => f.href))
  for (const href of ['/cliente/empresas', '/cliente/cupones', '/cliente/bonos', '/cliente/invita-y-gana', '/cliente/excursiones', '/cliente/ajustes']) assert.ok(todas.includes(href), href)
  assert.ok(!todas.includes('/cliente/ruleta'))
  assert.ok(!opcionesVisibles([], ['/cliente/identidad']).some((g) => g.filas.some((f) => f.href === '/cliente/identidad')), 'sin verificación disponible no se ofrece')
})

test('ninguna opción se repite', () => {
  assert.equal(new Set(EN_OPCIONES).size, EN_OPCIONES.length)
})

test('el ahorro solo sale cuando lo hubo y nunca suma dos monedas', () => {
  assert.equal(textoDelAhorro([]), null)
  assert.equal(textoDelAhorro([{ moneda: 'DOP', monto: 0 }]), null)
  assert.match(textoDelAhorro([{ moneda: 'DOP', monto: 1250 }])!, /1,250/)
  const dos = textoDelAhorro([{ moneda: 'DOP', monto: 100 }, { moneda: 'USD', monto: 20 }])!
  assert.ok(/100/.test(dos) && /20/.test(dos) && !/120/.test(dos), dos)
})

test('el año empieza a medianoche en República Dominicana', () => {
  assert.equal(inicioDelAnio(new Date('2027-01-01T03:59:00Z')).toISOString(), '2026-01-01T04:00:00.000Z')
  assert.equal(inicioDelAnio(new Date('2027-01-01T04:00:00Z')).toISOString(), '2027-01-01T04:00:00.000Z')
})

test('los puntos son de cada negocio: con varios no se suman', () => {
  assert.equal(textoDePuntos([]), null)
  assert.match(textoDePuntos([240])!, /240 puntos/)
  const varios = textoDePuntos([240, 100])!
  assert.ok(!varios.includes('340'), varios)
  assert.match(varios, /2 negocios/)
})

test('una cuenta que no se pudo leer no dice cero', () => {
  assert.equal(cuantos(null, 'activa', 'activas'), null)
  assert.equal(cuantos(1, 'activa', 'activas'), '1 activa')
  assert.equal(cuantos(0, 'activa', 'activas'), '0 activas')
})

test('el vehículo se describe sin huecos', () => {
  const kia = { marca: 'Kia', modelo: 'K5', categoria: 'Sedán', anio: 2021, color: 'Gris', placa: 'A123456' }
  assert.equal(nombreDelVehiculo(kia), 'Kia K5')
  assert.equal(detalleDelVehiculo(kia), 'Sedán, 2021, Gris, placa A123456')
  const soloPlaca = { marca: 'Sin marca', modelo: 'Sin modelo', categoria: 'Sedán', anio: 2026, color: 'Sin color', placa: 'A1' }
  assert.equal(nombreDelVehiculo(soloPlaca), 'Vehículo')
  assert.equal(detalleDelVehiculo(soloPlaca), 'Sedán, placa A1', 'el relleno de la base no se enseña como si fuera un dato')
})

test('la zona dice lo más preciso y lo que le sigue', () => {
  assert.equal(zonaEnTexto(null), null)
  assert.equal(zonaEnTexto({ city: { name: 'Higüey' }, region: { name: 'La Altagracia' } }), 'Higüey, La Altagracia')
  assert.equal(zonaEnTexto({ sectorNameRaw: 'Bávaro', city: { name: 'Higüey' }, region: { name: 'La Altagracia' } }), 'Bávaro, Higüey')
})

test('los primeros pasos marcan lo hecho', () => {
  const nada = pasosDeLaGuia({ intereses: false, sigue: false, uso: false })
  assert.equal(nada.filter((p) => p.hecho).length, 1, 'crear la cuenta ya está hecho')
  assert.ok(pasosDeLaGuia({ intereses: true, sigue: true, uso: true }).every((p) => p.hecho))
})

test('cada pantalla existente entra al diseño nuevo solo con el interruptor, y las rutas nuevas llevan a la de hoy cuando está apagado', () => {
  for (const ruta of ['menu', 'ajustes', 'perfil', 'vehiculos', 'intereses', 'identidad', 'ayuda', 'ayuda/[id]']) {
    assert.match(leer(`${CLIENTE}/${ruta}/page.tsx`), /await redisenoEncendido\(user\.email\)/, ruta)
  }
  for (const [ruta, hoy] of [['menu/opciones', '/cliente/menu'], ['menu/primeros-pasos', '/cliente/menu'], ['menu/siguiendo', '/cliente/empresas'], ['ajustes/ubicacion', '/cliente/ajustes'], ['ajustes/contrasena', '/cliente/ajustes'], ['ajustes/tarjetas', '/cliente/ajustes']] as const) {
    const src = leer(`${CLIENTE}/${ruta}/page.tsx`)
    assert.ok(src.includes(`if (!(await redisenoEncendido(user.email))) redirect('${hoy}')`), ruta)
    assert.match(src, /requireRole\('CLIENTE'\)/, ruta)
  }
})

test('guardar el perfil no borra lo que su formulario no enseña', () => {
  const perfil = leer(`${CUENTA}/PerfilNuevo.tsx`)
  for (const campo of ['ciudad', 'notifPromos', 'notifRecordatorios', 'avatarUrl']) assert.ok(perfil.includes(`type="hidden" name="${campo}"`), campo)
  for (const campo of ['nombre', 'telefono', 'fechaNacimiento', 'genero']) assert.ok(perfil.includes(`name="${campo}"`), campo)
})

test('un aviso se guarda para quien tiene la sesión y con el estado que quedó, nunca «al revés de como estaba»', () => {
  const accion = codigo('src/modules/cliente/avisosActions.ts')
  assert.match(accion, /const user = await getUser\(\)\n  if \(!user \|\| user\.metadata\.role !== 'CLIENTE'\) return/)
  assert.match(accion, /guardarAviso\(aviso: AvisoPersonal, encendido: boolean\)/)
  assert.ok(!/clienteId: string|supabaseId: string/.test(accion), 'la persona no viaja desde el navegador')
})

test('lo que la demo dibuja y la app no hace no sale: direcciones ni mesas', () => {
  const todo = ['CuentaNueva', 'OpcionesNuevas', 'AjustesNuevos'].map((f) => codigo(`${CUENTA}/${f}.tsx`)).join('\n') + codigo('src/modules/cliente/cuenta-nucleo.ts')
  assert.doesNotMatch(todo, /[Dd]irecciones|[Mm]esa\b|Estado de mis pedidos/)
})

test('la ubicación que se guarda como principal nace marcada: sin eso, guardar borraba la zona de la persona', () => {
  const servicio = codigo('src/modules/geo/ubicaciones/service.ts')
  const alta = servicio.slice(servicio.indexOf('customerLocation.create'), servicio.indexOf('return row.id'))
  assert.match(alta, /isPrimary: data\.esPrimaria/)
})
