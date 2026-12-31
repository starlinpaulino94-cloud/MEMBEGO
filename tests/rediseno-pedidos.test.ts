import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { leerNotaDelPedido, notaDelPedido } from '../src/modules/checkout/domain'
import { ESTADO_PARA_EL_CLIENTE, motivoEnFrase, TITULO_PARA_EL_CLIENTE } from '../src/modules/orders/formato'
import { filasDeCompras, presentarCompra } from '../src/modules/supply-v2/commerce/compras-nuevo'
import type { CompraCliente } from '../src/modules/supply-v2/commerce/queries'

/** REDISEÑO · «Mis pedidos», el pedido, «Compras Membego» y «Reservar» (fase 4, entrega 4.4). */

const leer = (ruta: string) => readFileSync(join(process.cwd(), ruta), 'utf8')

test('la nota del pedido se separa en cómo paga y lo que escribió la persona, y es lo contrario de armarla', () => {
  assert.deepEqual(leerNotaDelPedido(notaDelPedido('TRANSFERENCIA', 'paso a las 5')), { pago: 'transferencia', recado: 'paso a las 5' })
  assert.deepEqual(leerNotaDelPedido(notaDelPedido('AL_RECOGER', '')), { pago: 'recoger', recado: null })
  assert.deepEqual(leerNotaDelPedido('Tóqueme el timbre'), { pago: null, recado: 'Tóqueme el timbre' })
  assert.deepEqual(leerNotaDelPedido(null), { pago: null, recado: null })
})

test('un motivo sigue la frase en minúscula y sin punto doble; unas siglas se respetan', () => {
  assert.equal(motivoEnFrase('Modelo de exhibición. '), 'modelo de exhibición')
  assert.equal(motivoEnFrase('ITBIS incluido'), 'ITBIS incluido')
  assert.equal(motivoEnFrase(''), '')
})

test('todos los estados de un pedido tienen título y sello', () => {
  assert.deepEqual(Object.keys(TITULO_PARA_EL_CLIENTE).sort(), Object.keys(ESTADO_PARA_EL_CLIENTE).sort())
})

const derecho = (id: string, status: string) => ({ id, status, producto: `Lavado ${id}`, proveedor: 'Car Town', precio: '900.00', expiresAt: null, issuedAt: new Date(0), imagen: null, redencion: null })
const compra = (c: Partial<CompraCliente>) =>
  ({
    id: 'c1',
    number: 'CO-1',
    status: 'PENDING',
    total: '1800.00',
    currency: 'DOP',
    membresia: null,
    lineas: [{ titulo: 'Lavado', proveedor: 'Car Town', quantity: 2, imagen: '/foto.webp' }],
    derechos: [],
    ...c,
  }) as unknown as CompraCliente

test('Compras Membego: una fila por beneficio; lo que todavía no dio ninguno sale una sola vez, con el estado del pago', () => {
  const pendiente = filasDeCompras([compra({})])
  assert.deepEqual(
    pendiente.map((f) => [f.titulo, f.negocio, f.precio, f.sello.texto, f.esBeneficio]),
    [['2 × Lavado', 'Car Town', '1800.00', 'Pendiente de pago', false]]
  )
  const pagada = filasDeCompras([compra({ status: 'PAID', derechos: [derecho('a', 'ACTIVE'), derecho('b', 'REDEEMED')] as CompraCliente['derechos'] })])
  assert.deepEqual(
    pagada.map((f) => [f.titulo, f.precio, f.sello.texto, f.imagen]),
    [
      ['Lavado a', '900.00', 'Activa', '/foto.webp'],
      ['Lavado b', '900.00', 'Usada', '/foto.webp'],
    ]
  )
  assert.ok(pagada.every((f) => f.compraId === 'c1'))
})

test('una membresía comprada se llama como su plan', () => {
  const m = compra({ lineas: [], membresia: { plan: 'Oro', programa: 'Membego', negocio: 'Car Town', dias: 30 } })
  assert.deepEqual(presentarCompra(m), { titulo: 'Oro', negocio: 'Car Town', imagen: null })
})

test('las cinco pantallas exigen sesión de cliente y solo cambian con el interruptor', () => {
  for (const pagina of ['pedidos/page', 'pedidos/[id]/page', 'compras/page', 'compras/[id]/page', 'carrito/excursiones/page']) {
    const s = leer(`src/app/(cliente)/cliente/${pagina}.tsx`)
    assert.match(s, /requireRole\('CLIENTE'\)/, pagina)
    assert.match(s, /if \(await redisenoEncendido\(user\.email\)\)/, pagina)
  }
})

test('lo que no se decidió no se dibuja: ni «Tuve un problema», ni «Ver comprobante», ni pago con tarjeta de excursiones', () => {
  const s = ['pedidos/PedidoNuevo', 'pedidos/AccionesDelPedido', 'compras/CompraNueva', 'excursiones/ReservarNuevo'].map((x) => leer(`src/components/cliente/${x}.tsx`)).join('\n')
  assert.doesNotMatch(s, /Tuve un problema|Ver comprobante|con tarjeta|ONLINE_SIMULADO|domicilio/i)
})
