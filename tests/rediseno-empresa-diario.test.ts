import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { formatMoneyExacto } from '../src/lib/format'
import { colorDePersona, COLORES_DE_PERSONA, dia, direccion, enFrase, entreDias, GRUPOS_DE_PEDIDOS, iniciales, texto } from '../src/modules/admin/diario/nucleo'
import { armarCsv, textoCsv } from '../src/lib/csv'
import { FUNCIONES_POR_SECCION } from '../src/lib/auth/funciones'
import { funcionPermitida, permisosDesdeSeleccion } from '../src/lib/auth/permissions'
import { ESTADOS } from '../src/modules/orders/domain'
import { leerFiltrosDePedidos } from '../src/modules/orders/filtros-empresa'
import { ESTADOS_DE_COMPROBANTE, importeDe, leerFiltrosDeComprobantes, leerFiltrosDeMovimientos, quienYDonde, selloDeComprobante, selloDeMovimiento } from '../src/modules/registros/panel-nuevo'
import { TEXTO_DE_ERROR } from '../src/modules/scanner/errores'
import { quedan, SELLO_DE_ERROR, textoDePendientes, usosDelRegalo } from '../src/modules/scanner/resultado-nuevo'
import { cifrasDeVisitas, detalleDeVisita, ESTADO_DE_VISITA, sePuedeRevertir } from '../src/modules/visitas/hoy-nucleo'
import { CAPACIDADES_POR_TIPO, CLAVES_CAPACIDAD } from '../src/modules/catalog/domain'
import { ETIQUETA_CAPACIDAD } from '../src/modules/catalog/formato'
import {
  atributosEnTexto,
  compararNombres,
  conCategoriaPrincipal,
  nombresJuntos,
  pestanaDe,
  precioUnico,
  quienLoVe,
  separarNombres,
  textoEnAtributos,
  unidades,
} from '../src/modules/catalog/producto-nuevo'
import { contarCambio, leerFiltrosDeProductos } from '../src/modules/comercio/productos-nuevo'

/** EL TRABAJO DIARIO EN EL DISEÑO NUEVO (fase 6 · entrega 2): pedidos, visitas, pagos, movimientos, comprobantes, escáner y productos. */

const leer = (f: string) => readFileSync(f, 'utf8')

// ── Lo que llega por la dirección ───────────────────────────────────────────

test('un día de la dirección solo vale si existe', () => {
  assert.equal(dia('2026-12-30'), '2026-12-30')
  for (const malo of ['2026-02-30', '30/12/2026', '2026-1-3', '', undefined]) assert.equal(dia(malo), undefined)
})

test('el tramo de días incluye los dos extremos en la hora del negocio', () => {
  const t = entreDias('2026-12-30', '2026-12-31', 'America/Santo_Domingo')
  assert.equal(t?.gte?.toISOString(), '2026-12-30T04:00:00.000Z')
  assert.equal(t?.lt?.toISOString(), '2027-01-01T04:00:00.000Z')
  assert.equal(entreDias(undefined, undefined, 'America/Santo_Domingo'), undefined)
})

test('la dirección de un filtro no arrastra los vacíos, y el texto libre se recorta', () => {
  assert.equal(direccion('/admin/registros', { q: 'Ana', tipo: '', desde: undefined, grupo: ['usado', 'x'] }), '/admin/registros?q=Ana&grupo=usado')
  assert.equal(direccion('/admin/registros', {}), '/admin/registros')
  assert.equal(texto(['  hola  ', 'otro']), 'hola')
  assert.equal(texto('x'.repeat(500)).length, 80)
})

test('las letras y el color de una persona son estables', () => {
  assert.equal(iniciales('Marta  Pérez Díaz'), 'MP')
  assert.equal(iniciales('   '), '?')
  assert.equal(colorDePersona('Marta'), colorDePersona('Marta'))
  assert.ok(colorDePersona('Marta') < COLORES_DE_PERSONA)
  assert.equal(enFrase('Hoy, 9:12 a. m.'), 'hoy, 9:12 a. m.')
})

// ── Pedidos ─────────────────────────────────────────────────────────────────

test('cada estado de un pedido cae en algún botón, y lo inventado se ignora', () => {
  // «Creado» dura lo que dura guardar el pedido: en la misma operación pasa a esperar a la tienda.
  const cubiertos = new Set(['CREATED', ...GRUPOS_DE_PEDIDOS.flatMap((g) => g.estados)])
  assert.deepEqual(ESTADOS.filter((e) => !cubiertos.has(e)), [])
  const f = leerFiltrosDePedidos({ grupo: 'nada', estado: 'NADA', origen: 'toString', desde: 'ayer' })
  assert.deepEqual([f.grupo, f.estado, f.origen, f.desde], ['', undefined, undefined, undefined])
  assert.deepEqual(leerFiltrosDePedidos({ grupo: 'abiertos', estado: 'READY' }).estados, ['READY'], 'el estado elegido manda sobre el botón')
})

// ── Visitas de hoy ──────────────────────────────────────────────────────────

test('las cifras de visitas no cuentan lo revertido ni lo anulado', () => {
  const filas = [
    { clase: 'membresia', estado: 'usado' },
    { clase: 'membresia', estado: 'revertida' },
    { clase: 'promocion', estado: 'entregado' },
    { clase: 'promocion', estado: 'anulada' },
    { clase: 'pedido', estado: 'entregado' },
  ] as const
  assert.deepEqual(cifrasDeVisitas(filas), { visitas: 3, conMembresia: 1, conPromocion: 1 })
  assert.deepEqual(filas.map(sePuedeRevertir), [true, false, false, false, false], 'solo un uso de membresía en pie')
  assert.equal(Object.keys(ESTADO_DE_VISITA).length, 4)
})

test('lo que queda de un plan se dice sin inventar', () => {
  assert.equal(detalleDeVisita('Plan mensual', true, 2), 'Plan mensual, le quedan 2')
  assert.equal(detalleDeVisita('Plan mensual', true, 1), 'Plan mensual, le queda 1')
  assert.equal(detalleDeVisita('Plan mensual', true, 0), 'Plan mensual, no le quedan')
  assert.equal(detalleDeVisita('Ilimitado', false, 0), 'Ilimitado', 'un plan sin límite no cuenta usos')
})

test('revertir una visita: de entrada solo dueño y gerente, con guardia y motivo en el servidor', () => {
  const puede = (rol: 'ADMIN_EMPRESA' | 'GERENTE' | 'SUPERVISOR' | 'CAJERO' | 'RECEPCION', permisos?: Parameters<typeof funcionPermitida>[3]) => funcionPermitida(rol, 'scanner', 'revertir', permisos)
  assert.deepEqual([puede('ADMIN_EMPRESA'), puede('GERENTE'), puede('SUPERVISOR'), puede('CAJERO'), puede('RECEPCION')], [true, true, false, false, false])
  assert.equal(puede('CAJERO', { v: 1, funciones: { scanner: { revertir: true } } }), true, 'se le puede dar a una persona')
  assert.equal(puede('GERENTE', { v: 1, funciones: { scanner: { revertir: false } } }), false, 'y quitar a otra')
  assert.ok(FUNCIONES_POR_SECCION.scanner?.some((f) => f.codigo === 'revertir' && f.disenoNuevo))
  const guardado = permisosDesdeSeleccion('CAJERO', { secciones: { scanner: true }, funcionesNegadas: {}, funcionesConcedidas: { scanner: ['revertir'], pagos: ['aprobar'] } })
  assert.deepEqual(guardado?.funciones, { scanner: { revertir: true } }, 'conceder solo vale en lo que se concede')
  const accion = leer('src/modules/visitas/revertir-accion.ts')
  assert.match(accion, /requireSection\('scanner', 'revertir'\)/)
  assert.ok(accion.indexOf('requireSection(') < accion.indexOf('revertirVisita({'), 'primero el permiso')
})

// ── Movimientos y comprobantes ──────────────────────────────────────────────

test('un enlace guardado de Comprobantes (`?ver=ventas`) abre lo mismo', () => {
  assert.equal(leerFiltrosDeComprobantes({ ver: 'ventas' }).grupo, 'ventas')
  assert.equal(leerFiltrosDeComprobantes({ grupo: 'tarjeta', ver: 'ventas' }).grupo, 'tarjeta')
  assert.equal(leerFiltrosDeComprobantes({ estado: 'enviada' }).situacion, undefined, 'no hay estado «Enviada»')
  assert.equal(leerFiltrosDeMovimientos({ tipo: 'constructor', metodo: 'x' }).tipo, undefined)
  assert.deepEqual(ESTADOS_DE_COMPROBANTE.map((e) => e.texto), ['Pagada', 'Gratis', 'Revertida', 'Cancelada'])
})

test('los sellos y los importes dicen lo que pasó', () => {
  const r = { estadoLabel: 'Pendiente' }
  assert.equal(selloDeMovimiento({ ...r, tipo: 'SALE', estado: 'APPLIED' }).texto, 'Pagado')
  assert.equal(selloDeMovimiento({ ...r, tipo: 'MEMBERSHIP_REDEMPTION', estado: 'APPLIED' }).texto, 'Usado')
  assert.equal(selloDeMovimiento({ ...r, tipo: 'SALE', estado: 'PENDING' }).texto, 'Pendiente')
  assert.equal(selloDeComprobante({ ...r, tipo: 'PROMOTION_USE', estado: 'APPLIED', monto: 0 }).texto, 'Gratis')
  assert.equal(selloDeComprobante({ ...r, tipo: 'PROMOTION_USE', estado: 'APPLIED', monto: 200 }).texto, 'Pagada')
  const dinero = (n: number) => `RD$${n}`
  assert.equal(importeDe({ tipo: 'SALE', monto: null }, dinero), 'Sin monto', 'una venta sin monto no es gratis')
  assert.equal(importeDe({ tipo: 'REWARD_REDEMPTION', monto: null }, dinero), 'Sin costo')
  assert.equal(quienYDonde({ cliente: null, empleado: 'Pedro', sucursal: 'Bávaro' }), 'Cliente sin cuenta, atendió Pedro, Bávaro')
})

test('un texto de un cliente no llega a Excel como fórmula', () => {
  assert.equal(textoCsv('=HYPERLINK("x")'), '\'=HYPERLINK("x")')
  assert.equal(textoCsv('@SUM(1)'), "'@SUM(1)")
  assert.equal(textoCsv('+1 (809) 555-0101'), '+1 (809) 555-0101', 'un teléfono se queda igual')
  assert.equal(textoCsv(null), '')
  assert.ok(armarCsv(['A', 'B'], [['x', 1]]).endsWith('A;B\nx;1'))
  for (const ruta of ['pedidos-membego', 'facturas']) assert.match(leer(`src/app/(admin)/admin/${ruta}/export/route.ts`), /textoCsv\(/, ruta)
})

// ── Escáner ─────────────────────────────────────────────────────────────────

test('cada motivo de rechazo tiene su sello', () => {
  assert.deepEqual(Object.keys(TEXTO_DE_ERROR).toSorted(), Object.keys(SELLO_DE_ERROR).toSorted())
})

test('las cuentas del escáner se leen bien en singular y en plural', () => {
  assert.deepEqual([quedan(0), quedan(1), quedan(2)], ['No quedan usos.', 'Queda 1 uso.', 'Quedan 2 usos.'])
  assert.equal(usosDelRegalo(1, 2, 'MENSUAL'), '1 de 2 al mes')
  assert.equal(usosDelRegalo(1, 2, 'OTRO'), '1 de 2')
  assert.equal(textoDePendientes(1, false), '1 canje guardado, se envía al volver la conexión')
  assert.equal(textoDePendientes(2, true), '2 canjes guardados, se envían en un momento')
})

test('las dos pantallas del escáner leen con el mismo cerebro, y la nueva suelta también el regalo', () => {
  for (const f of ['src/components/scanner/ScannerClient.tsx', 'src/components/admin/diario/escaner/EscanerNuevo.tsx']) assert.match(leer(f), /useEscaner\(modoDefault\)/, f)
  assert.match(leer('src/components/admin/diario/escaner/EscanerNuevo.tsx'), /alSeguir: \(\) => \{\s*e\.reset\(\)/)
})

// ── Productos ───────────────────────────────────────────────────────────────

const v = (name: string, price = '100.00', isDefault = false) => ({ name, price, isDefault })

test('«S, M, L»: se separan sin repetir, y quitar uno no lo borra solo', () => {
  assert.deepEqual(separarNombres(' S, M , m,, L '), ['S', 'M', 'L'])
  assert.equal(nombresJuntos([v('Estándar', '1', true), v('S'), v('M')]), 'S, M')
  assert.equal(nombresJuntos([v('M, Rojo')]), null, 'un nombre con coma se partiría en dos')
  assert.deepEqual(compararNombres([v('S'), v('M')], ['s', 'XL']), { crear: ['XL'], faltan: ['M'] })
})

test('el precio se cambia de una vez solo si todas las variantes cuestan igual', () => {
  assert.equal(precioUnico([v('S'), v('M')]), '100.00')
  assert.equal(precioUnico([v('S'), v('M', '120.00')]), null)
  assert.equal(precioUnico([]), null)
})

test('cambiar la categoría del formulario respeta las demás', () => {
  assert.deepEqual(conCategoriaPrincipal(['a', 'b'], 'a'), ['a', 'b'])
  assert.deepEqual(conCategoriaPrincipal(['a', 'b'], 'c'), ['c', 'b'])
  assert.deepEqual(conCategoriaPrincipal(['a', 'b'], 'b'), ['b'])
  assert.deepEqual(conCategoriaPrincipal(['a', 'b'], ''), ['b'])
})

test('los atributos van y vuelven sin perder nada', () => {
  const a = { talla: 'M', color: 'azul, claro' }
  assert.deepEqual(textoEnAtributos(atributosEnTexto(a)), a)
  assert.deepEqual(textoEnAtributos('talla: M\nsuelto\ncolor: Rojo'), { talla: 'M', color: 'Rojo' })
  assert.deepEqual(textoEnAtributos(''), {})
})

test('cuántos tienes: un entero de cero en adelante', () => {
  assert.deepEqual(['0', ' 12 ', '', '-1', '1.5', '12345678'].map(unidades), [0, 12, null, null, null, null])
})

test('«Quién lo ve» dice lo que de verdad pasa', () => {
  assert.match(quienLoVe('ACTIVE', true, true), /todos/)
  assert.match(quienLoVe('ACTIVE', false, true), /solo para la caja/)
  assert.match(quienLoVe('ACTIVE', false, false), /no lo ve nadie/)
  assert.match(quienLoVe('DRAFT', true, true), /equipo/)
})

test('los filtros y las pestañas ignoran lo que no existe', () => {
  assert.deepEqual(leerFiltrosDeProductos({ q: ' ', tipo: 'X', estado: 'ACTIVE', existencias: 'MUCHO' }), { q: undefined, tipo: undefined, estado: 'ACTIVE', existencias: undefined })
  assert.equal(pestanaDe('fotos'), 'fotos')
  assert.equal(pestanaDe('otra'), '')
})

test('el historial dice los dos precios, y de qué variante', () => {
  const d = (m: string) => `RD$${Number(m)}`
  const cambio = { accion: 'CATALOG_VARIANT_CHANGED' as const, payload: { accion: 'editada', antes: { price: '650.00' }, despues: { price: '700.00' } } }
  assert.equal(contarCambio(cambio, d), 'Precio de RD$650 a RD$700')
  assert.equal(contarCambio(cambio, d, 'XL'), 'Precio de XL, de RD$650 a RD$700')
  assert.match(contarCambio({ ...cambio, payload: { ...cambio.payload, despues: { price: '650.00' } } }, d), /^Variante editada/)
})

test('los interruptores de «Opciones» son los del producto, ni uno más', () => {
  assert.deepEqual(Object.keys(ETIQUETA_CAPACIDAD).toSorted(), [...CLAVES_CAPACIDAD].toSorted())
  for (const c of Object.values(CAPACIDADES_POR_TIPO)) assert.deepEqual(Object.keys(c).toSorted(), [...CLAVES_CAPACIDAD].toSorted())
})

// ── El interruptor ──────────────────────────────────────────────────────────

test('cada pantalla del trabajo diario entra por el interruptor', () => {
  for (const r of ['pedidos-membego', 'pedidos-membego/[pedidoId]', 'scanner', 'scanner/visitas', 'pagos', 'registros', 'facturas', 'catalogo', 'catalogo/nuevo', 'catalogo/[id]']) {
    assert.match(leer(`src/app/(admin)/admin/${r}/page.tsx`), /await redisenoEncendido\(/, r)
  }
})

test('el dinero del panel no se redondea: los centavos salen cuando los hay', () => {
  const ver = (n: number | string) => formatMoneyExacto(n, { moneda: 'DOP', idioma: 'es-DO' })
  assert.deepEqual([650, '650.50', 0.4, '-50', 1234.999].map(ver), ['RD$650', 'RD$650.50', 'RD$0.40', '-RD$50', 'RD$1,235'])
  const carpeta = 'src/components/admin/diario'
  const pantallas = readdirSync(carpeta, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.tsx')).map((f) => `${carpeta}/${f}`)
  assert.ok(pantallas.length > 10)
  for (const f of [...pantallas, 'src/components/admin/inicio-nuevo/PedidosPorAtender.tsx']) assert.doesNotMatch(leer(f), /\bformatMoney\(/, `${f}: usa formatMoneyExacto`)
})
