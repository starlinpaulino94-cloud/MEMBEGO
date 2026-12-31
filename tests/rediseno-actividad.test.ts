import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import {
  cuandoFue, cuandoFueConHora, cuentaDeFactura, destinoDelPago, DIAS_DEL_ENLACE_COMPARTIDO, estadoDeVisita, lineaDelSuceso, porFecha, sinRechazoRepetido, SUCESOS_POR_PAGINA, topeDeSucesos, visitaPorConfirmar,
} from '../src/modules/cliente/actividad-nucleo'

/** REDISEÑO · «Actividad y dinero» (fase 5, entrega 5.5). */

const leer = (ruta: string) => readFileSync(ruta, 'utf8')
const PAGINAS = 'src/app/(cliente)/cliente'
const PIEZAS = 'src/components/cliente/actividad'
const AHORA = new Date('2026-12-31T14:00:00Z')

test('las fechas se dicen en hora dominicana: hoy, ayer o el día', () => {
  assert.equal(cuandoFue(new Date('2026-12-31T04:30:00Z'), AHORA), 'Hoy')
  assert.equal(cuandoFue(new Date('2026-12-31T03:30:00Z'), AHORA), 'Ayer', 'a las 11:30 p. m. de allá todavía era ayer')
  assert.match(cuandoFue(new Date('2026-12-18T15:00:00Z'), AHORA), /^18 dic/)
  assert.match(cuandoFue(new Date('2025-12-18T15:00:00Z'), AHORA), /2025/, 'de otro año, con su año')
  assert.match(cuandoFueConHora(new Date('2026-12-31T13:40:00Z'), AHORA), /^Hoy, 9:40/)
  assert.equal(cuandoFueConHora(new Date('2026-12-30T13:40:00Z'), AHORA), 'Ayer')
})

test('una visita pide confirmación solo si hay una compra que confirmar, y dice lo que pasó después', () => {
  const v = { status: 'CLOSED', ancillaryTotal: '180.00', customerConfirmedAt: null, disputasAbiertas: 0 }
  assert.ok(visitaPorConfirmar(v))
  const dice = (cambio: Partial<typeof v> | { customerConfirmedAt: Date }) => estadoDeVisita({ ...v, ...cambio }).texto
  assert.equal(dice({}), 'Por confirmar')
  assert.equal(dice({ ancillaryTotal: '0.00' }), 'Registrada')
  assert.equal(dice({ status: 'OPEN' }), 'Registrada', 'el negocio todavía la tiene abierta')
  assert.equal(dice({ customerConfirmedAt: AHORA }), 'Confirmada')
  assert.equal(dice({ disputasAbiertas: 1 }), 'Reportada')
  assert.equal(dice({ status: 'CANCELLED' }), 'Cancelada')
})

test('el mismo rechazo no sale dos veces, y los de antes no se pierden', () => {
  const r = (id: string, membresiaId: string, dia: number) => ({ id, membresiaId, estado: 'RECHAZADO' as const, fecha: new Date(2026, 11, dia) })
  const bitacora = [r('viejo', 'm1', 1), r('nuevo', 'm1', 9), r('otra', 'm2', 5)]
  assert.deepEqual(sinRechazoRepetido(bitacora, new Set(['m1'])).map((x) => x.id), ['viejo', 'otra'])
  assert.equal(sinRechazoRepetido(bitacora, new Set()).length, 3, 'si ya se corrigió, quedan todos')
})

test('el pago de un pedido abre su comprobante; los demás, su detalle', () => {
  assert.equal(destinoDelPago({ ref: 'p-1', documento: { tipo: 'comprobante', href: '/x' } }), '/x')
  assert.equal(destinoDelPago({ ref: 'v-1', documento: { tipo: 'factura', href: '/f' } }), '/cliente/pagos/v-1')
  assert.equal(destinoDelPago({ ref: 'm-1', documento: null }), '/cliente/pagos/m-1')
})

test('la factura en pantalla hace la misma cuenta que la hoja impresa', () => {
  const t = (total: string | null, lineas: { descripcion: string; cantidad: number; precioUnitario: number; descuento: number; total: number }[] = []) =>
    cuentaDeFactura({ lineas, transaccion: { total, servicio: 'Lavado' } as never })
  assert.deepEqual(t('950'), { lineas: [{ descripcion: 'Lavado', cantidad: 1, importe: 950 }], subtotal: 950, descuentos: 0, total: 950 })
  const dos = t('0', [{ descripcion: 'A', cantidad: 2, precioUnitario: 100, descuento: 50, total: 150 }, { descripcion: 'B', cantidad: 1, precioUnitario: 30, descuento: 0, total: 30 }])
  assert.deepEqual([dos.subtotal, dos.descuentos, dos.total], [230, 50, 180])
  const hoja = leer('src/components/facturas/FacturaSheet.tsx')
  for (const regla of ['a + l.precioUnitario * l.cantidad', 'a + l.descuento', 'a + l.total', "t.servicio ?? t.promocion ?? t.plan ?? 'Servicio'"]) assert.ok(hoja.includes(regla), `la hoja ya no usa ${regla}: cambia las dos`)
})

test('el historial enseña 30 y va de 30 en 30; lo que no es un número no lo rompe', () => {
  assert.equal(topeDeSucesos(undefined), SUCESOS_POR_PAGINA)
  assert.equal(topeDeSucesos('60'), 60)
  for (const raro of ['-5', 'abc', '1.5', '0']) assert.equal(topeDeSucesos(raro), SUCESOS_POR_PAGINA)
  assert.equal(topeDeSucesos('999999'), 600)
  assert.equal(lineaDelSuceso({ fecha: new Date('2026-12-30T13:40:00Z'), monto: 'RD$950' }, AHORA), 'Ayer, RD$950')
  assert.deepEqual(porFecha([{ fecha: new Date(1) }, { fecha: new Date(3) }, { fecha: new Date(2) }]).map((x) => x.fecha.getTime()), [3, 2, 1])
})

test('el enlace que se comparte dura lo que dice la pantalla, y el de la app sigue durando 20 minutos', async () => {
  process.env.COMPROBANTES_SECRET ??= 'secreto-de-prueba'
  const { firmarEnlaceComprobante, pedidoDeRef, refDePedido, verificarEnlaceComprobante, VIGENCIA_ENLACE_MIN } = await import('../src/modules/transacciones/enlaceComprobante')
  const minutos = DIAS_DEL_ENLACE_COMPARTIDO * 24 * 60
  const t0 = AHORA.getTime()
  const token = firmarEnlaceComprobante(refDePedido('cabc123'), t0, minutos)
  assert.equal(verificarEnlaceComprobante(token, t0 + (minutos - 1) * 60_000), 'pedido_cabc123')
  assert.equal(verificarEnlaceComprobante(token, t0 + (minutos + 1) * 60_000), null)
  assert.equal(verificarEnlaceComprobante(firmarEnlaceComprobante('cabc123', t0), t0 + (VIGENCIA_ENLACE_MIN + 1) * 60_000), null)
  assert.equal(verificarEnlaceComprobante(token.replace('pedido_cabc123', 'cabc123'), t0), null, 'el sello de un pedido no abre otra cosa')
  assert.equal(pedidoDeRef('pedido_cabc123'), 'cabc123')
  assert.equal(pedidoDeRef('cabc123'), null)
  assert.match(leer(`${PIEZAS}/AccionesDeDocumento.tsx`), /Quien tenga el enlace puede verlo durante \{DIAS_DEL_ENLACE_COMPARTIDO\} días/)
})

test('cada pantalla pregunta por el interruptor antes de pintar, y las que solo existen en el diseño nuevo vuelven a la de hoy', () => {
  for (const p of ['visitas', 'visitas/[id]', 'pagos', 'historial', 'novedades', 'pagos/comprobante/[id]']) assert.match(leer(`${PAGINAS}/${p}/page.tsx`), /redisenoEncendido\(user\.email\)/, p)
  assert.match(leer(`${PAGINAS}/pagos/[ref]/page.tsx`), /redisenoEncendido\(user\.email\)\)\) redirect\('\/cliente\/pagos'\)/)
  assert.match(leer(`${PAGINAS}/avisos/page.tsx`), /redisenoEncendido\(user\.email\)\)\) redirect\('\/cliente\/novedades'\)/)
})

test('cada dato es de quien lo pide', () => {
  const datos = leer('src/modules/cliente/actividad.ts')
  assert.match(datos, /customerId: \{ in: \[\.\.\.de\] \}/, 'el comprobante de un pedido, solo entre sus fichas')
  assert.match(leer(`${PAGINAS}/pagos/comprobante/[id]/page.tsx`), /comprobanteDePedido\(pedido, await misClienteIds\(user\.supabaseId\)\)/)
  assert.match(leer(`${PAGINAS}/pagos/[ref]/page.tsx`), /\(await misPagos\(user\)\)\.find/, 'el detalle sale de la lista de la propia persona')
  assert.match(leer('src/app/comprobante/[token]/page.tsx'), /verificarEnlaceComprobante\(token\)[\s\S]*'ENLACE_FIRMADO'/)
  assert.match(datos, /notificacion\.findMany\(\{ where: \{ userId, \.\.\.NOTIFICACIONES_VISIBLES \}/, 'lo eliminado no vuelve')
})

test('los avisos se eliminan uno a uno o todos, y eliminarlos todos se pregunta antes', () => {
  const s = leer(`${PIEZAS}/AvisosNuevos.tsx`)
  assert.match(s, /eliminarNotificacion\(abierto\.id\)/)
  assert.match(s, /onClick=\{\(\) => setTodos\(true\)\}/)
  assert.match(s, /¿Eliminar todos tus avisos\?/)
  assert.match(s, /if \(!r\.ok\) \{\s+toast\.error/, 'si no se pudo, se dice')
})

test('la factura se sigue imprimiendo por el canal de siempre y los avisos del banco se conservan', () => {
  assert.match(leer(`${PIEZAS}/AccionesDeDocumento.tsx`), /<AreaDeImpresion papel="carta" solicitud=\{solicitud\}[\s\S]*<FacturaSheet ticket=\{ticket\}/)
  assert.match(leer(`${PAGINAS}/pagos/page.tsx`), /aviso=\{aviso \? \{ titulo: aviso\.titulo/)
  assert.ok(existsSync(`${PIEZAS}/ResponderVisita.tsx`))
})
