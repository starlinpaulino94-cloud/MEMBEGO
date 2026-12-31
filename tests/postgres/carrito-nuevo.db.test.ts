/**
 * EL CARRITO NUEVO Y COMPARTIRLO (rediseño, entrega 4.2), con dos cuentas contra la base de verdad.
 *
 * Cada prueba falla si vuelve el defecto que cierra:
 *   1 · el carrito enseña un total distinto del que cobra el servidor;
 *   2 · un enlace revela una oferta exclusiva, algo que dejó de ser público o un dato personal;
 *   3 · un enlace vencido o inventado abre algo;
 *   4 · «Pedido enviado» enseña el pedido de otra persona, o pagar pide un total distinto del que se vio;
 *   5 · las políticas de la tabla dejan ver o borrar lo que compartió otra persona.
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { prisma } from '../../src/lib/prisma'
import { conEmpresa } from '../../src/lib/tenant'
import { armarFilas, cuentaDeFila, montoDelPedido, sePuedePedir, totales, type Fila } from '../../src/modules/checkout/carrito-nuevo'
import { abrirCarritoCompartido, crearCarritoCompartido, lineasParaCompartir } from '../../src/modules/checkout/compartir'
import { carritoAlDetalle, COMO_VISITANTE, type FichaPara } from '../../src/modules/checkout/detalle'
import { agregar, CARRITO_VACIO, lineasDe, type Carrito } from '../../src/modules/checkout/domain'
import { pedidosRecienHechos } from '../../src/modules/orders/cliente-queries'
import { crearPedidoDelCarritoEnTx, resumenDelCarritoEnTx } from '../../src/modules/checkout/service'
import { leerPedidosPorProducto } from '../../src/modules/descubrir/datos'
import { crearOfertaEnTx, publicarOfertaEnTx } from '../../src/modules/deals/service'
import { cambiarEstadoItemEnTx, crearItemEnTx } from '../../src/modules/catalog/service'
import { recibirEnTx } from '../../src/modules/inventory/service'

const s = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
const slug = `nuevo-${s}`
const BASE = 'https://ejemplo.test'
const f = { admin: '', ana: '', beto: '', empresa: '', norte: '', sur: '', gorra: '', taza: '', lavado: '', clienteAna: '', clienteBeto: '' }
const aud = () => ({ actorId: f.admin, ipAddress: '127.0.0.1', userAgent: 'test' })
const en = <T>(fn: Parameters<typeof conEmpresa<T>>[1]) => conEmpresa(f.empresa, fn)
const DIA = 24 * 3_600_000

const persona = async (n: string, role: 'CLIENTE' | 'SUPERADMIN' = 'CLIENTE') =>
  (await prisma.user.create({ data: { supabaseId: `sb-cn-${n}-${s}`, email: `cn-${n}-${s}@prueba.test`, name: n, role }, select: { id: true } })).id
const ficha = async (n: string) =>
  (await prisma.cliente.create({ data: { companyId: f.empresa, supabaseId: `sb-cn-${n}-${s}`, nombre: n, email: `cn-${n}-${s}@prueba.test` }, select: { id: true } })).id
async function producto(name: string, type: 'PHYSICAL_PRODUCT' | 'SERVICE', price: number) {
  const r = await en((tx) => crearItemEnTx(tx, f.empresa, { name: `${name} ${s}`, type, price, sku: `CN-${name}-${s}`, capabilities: { availableMarketplace: true } }, aud()))
  await en((tx) => cambiarEstadoItemEnTx(tx, f.empresa, r.id, 'ACTIVE', aud()))
  return (await prisma.catalogVariant.findFirstOrThrow({ where: { catalogItemId: r.id }, select: { id: true } })).id
}
async function oferta(varianteId: string, porciento: number, extra: Partial<Parameters<typeof crearOfertaEnTx>[2]> = {}) {
  const { id } = await en((tx) =>
    crearOfertaEnTx(tx, f.empresa, { title: `Rebaja ${porciento}`, catalogVariantId: varianteId, discountType: 'PERCENT', discountValue: porciento, startsAt: new Date(Date.now() - 3_600_000), endsAt: new Date(Date.now() + 5 * DIA), maxClaims: 10, budgetTotal: 1000, ...extra }, aud())
  )
  await en((tx) => publicarOfertaEnTx(tx, f.empresa, id, aud()))
  return id
}
const de = (cliente: string): FichaPara => async () => cliente
const carritoCon = (l: Record<string, number>): Carrito =>
  Object.entries(l).reduce((c, [id, n]) => {
    const r = agregar(c, slug, id, n)
    assert.ok(r.ok)
    return r.carrito
  }, CARRITO_VACIO)
const filasDe = async (c: Carrito, quien: FichaPara, fuera: string[] = []): Promise<Fila[]> => {
  const ids = lineasDe(c, slug).map((l) => l.varianteId)
  return armarFilas(c, await carritoAlDetalle(ids, quien), new Set(ids), fuera)
}

before(async () => {
  ;[f.admin, f.ana, f.beto] = [await persona('admin', 'SUPERADMIN'), await persona('Ana Rosario'), await persona('Beto')]
  f.empresa = (
    await prisma.company.create({
      data: { name: `Nuevo ${s}`, slug, type: 'retail', ciudad: 'Santo Domingo', isPublished: true, isActive: true, esDemo: false, capacidades: { overrides: { CATALOGO_UNIFICADO: true, PEDIDOS_MEMBEGO: true } } },
      select: { id: true },
    })
  ).id
  f.norte = (await prisma.sucursal.create({ data: { companyId: f.empresa, nombre: 'Norte', activa: true }, select: { id: true } })).id
  f.sur = (await prisma.sucursal.create({ data: { companyId: f.empresa, nombre: 'Sur', activa: true }, select: { id: true } })).id
  f.gorra = await producto('Gorra', 'PHYSICAL_PRODUCT', 500)
  f.taza = await producto('Taza', 'PHYSICAL_PRODUCT', 300)
  f.lavado = await producto('Lavado', 'SERVICE', 250)
  for (const [varianteId, sucursalId, cantidad] of [[f.gorra, f.norte, 3], [f.gorra, f.sur, 7], [f.taza, f.norte, 40]] as const)
    await en((tx) => recibirEnTx(tx, f.empresa, { varianteId, sucursalId, cantidad, motivo: 'Stock de prueba' }, aud()))
  ;[f.clienteAna, f.clienteBeto] = [await ficha('Ana Rosario'), await ficha('Beto')]
  // Dos de «solo clientes nuevos»: en un pedido entra una.
  await oferta(f.gorra, 20, { newCustomersOnly: true })
  await oferta(f.taza, 10, { newCustomersOnly: true })
})

test('EL TOTAL ES EL QUE SE COBRA, con todo elegido y con cada producto por separado', async () => {
  const c = carritoCon({ [f.gorra]: 2, [f.taza]: 3, [f.lavado]: 1 })
  const ids = [f.gorra, f.taza, f.lavado]
  for (const fuera of [[], [f.gorra], [f.taza], [f.gorra, f.taza], [f.lavado]]) {
    const filas = await filasDe(c, de(f.clienteAna), fuera)
    const pantalla = totales(filas.filter((x) => !fuera.includes(x.varianteId)))
    const lineas = lineasDe(c, slug).filter((l) => !fuera.includes(l.varianteId))
    for (const sucursal of [f.norte, f.sur]) {
      const cobra = await en((tx) => resumenDelCarritoEnTx(tx, f.empresa, lineas, sucursal, { customerId: f.clienteAna }))
      // En una sucursal sin existencias el pago se detiene; el total se compara donde sí se puede pedir.
      if (!cobra.comprable) continue
      assert.equal(pantalla[0].paga.toFixed(2), cobra.total, `sin ${fuera.map((x) => ids.indexOf(x)).join(',') || 'nada'}`)
      for (const r of cobra.renglones) {
        const fila = filas.find((x) => x.varianteId === r.varianteId)!
        assert.equal(cuentaDeFila(fila.articulo!, fila.cantidad).paga.toFixed(2), r.subtotal)
      }
    }
  }
})

test('«QUEDAN N» es lo que se puede recoger en UNA sucursal; un servicio no lleva cuenta', async () => {
  const filas = await filasDe(carritoCon({ [f.gorra]: 1, [f.lavado]: 1 }), de(f.clienteAna))
  assert.deepEqual(filas.map((x) => x.articulo!.quedan), [7, null])
  await prisma.sucursal.update({ where: { id: f.sur }, data: { activa: false } })
  assert.equal((await filasDe(carritoCon({ [f.gorra]: 1 }), de(f.clienteAna)))[0].articulo!.quedan, 3, 'una sucursal cerrada no cuenta')
  await prisma.sucursal.update({ where: { id: f.sur }, data: { activa: true } })
})

test('PAGAR: se crea por el total que la persona vio, repetir el envío no lo duplica y con otro total no se crea', async () => {
  const c = carritoCon({ [f.gorra]: 1, [f.lavado]: 1 })
  const visto = montoDelPedido(await filasDe(c, de(f.clienteAna)))
  const quien = { actor: 'CLIENTE' as const, actorId: f.ana }
  const pedir = (montoVisto: string, clave: string) =>
    en((tx) => crearPedidoDelCarritoEnTx(tx, f.empresa, { customerId: f.clienteAna, locationId: f.sur, lineas: lineasDe(c, slug), metodo: 'AL_RECOGER', clave, ofertas: true, montoVisto }, quien))
  await assert.rejects(pedir((Number(visto) - 1).toFixed(2), `otro-${s}`))
  const uno = await pedir(visto, `pago-${s}`)
  assert.equal(uno.total, visto)
  assert.equal((await pedir(visto, `pago-${s}`)).pedidoId, uno.pedidoId, 'el mismo envío devuelve el mismo pedido')

  const [mio, ...mas] = await pedidosRecienHechos([f.clienteAna], [uno.pedidoId, 'no-existe'])
  assert.equal(mas.length, 0)
  assert.deepEqual([mio.id, mio.total, mio.empresaNombre, mio.itemIds.length], [uno.pedidoId, visto, `Nuevo ${s}`, 2])
  assert.deepEqual(await pedidosRecienHechos([f.clienteBeto], [uno.pedidoId]), [], 'el pedido de Ana no sale para Beto')
  assert.deepEqual(await pedidosRecienHechos([], [uno.pedidoId]), [])

  // «Popular ahora» y «lo más pedido» de Explorar cuentan pedidos por producto, no por opción.
  const { catalogItemId } = await prisma.catalogVariant.findUniqueOrThrow({ where: { id: f.gorra }, select: { catalogItemId: true } })
  assert.equal((await leerPedidosPorProducto())[catalogItemId], 1)
})

test('COMPARTIR guarda solo opciones y cantidades, vence a los 30 días y el texto lleva los precios de cualquiera', async () => {
  const ahora = new Date()
  const r = await crearCarritoCompartido(f.ana, [{ varianteId: f.gorra, cantidad: 2, precio: 1, nota: 'x' }, { varianteId: f.taza, cantidad: 1 }, { varianteId: 'no-existe', cantidad: 1 }], BASE, ahora)
  assert.ok(r)
  assert.equal(r.url, `${BASE}/c/${r.codigo}`)
  assert.match(r.texto, new RegExp(`^Mira lo que elegí en Membego:\\n- Gorra ${s}, 2 por RD\\$900\\n- Taza ${s}, 1 por RD\\$300\\nTotal: RD\\$1,200\\n`))
  const fila = await prisma.carritoCompartido.findUniqueOrThrow({ where: { codigo: r.codigo } })
  assert.deepEqual(fila.lineas, [{ varianteId: f.gorra, cantidad: 2 }, { varianteId: f.taza, cantidad: 1 }])
  assert.equal(fila.venceEn.getTime() - ahora.getTime(), 30 * DIA)
  // Beto lo abre: el primer nombre de Ana y los productos, nada más de ella.
  const visto = await abrirCarritoCompartido(r.codigo, ahora, de(f.clienteBeto))
  assert.equal(visto?.de, 'Ana')
  assert.deepEqual(visto?.filas.map((x) => [x.varianteId, x.cantidad]), [[f.gorra, 2], [f.taza, 1]])
  assert.ok(!JSON.stringify(visto).includes('Rosario') && !JSON.stringify(visto).includes('@') && !JSON.stringify(visto).includes(f.ana))
})

test('UN ENLACE VENCIDO, inventado o mal escrito no abre nada', async () => {
  const r = await crearCarritoCompartido(f.ana, [{ varianteId: f.gorra, cantidad: 1 }], BASE)
  assert.ok(await abrirCarritoCompartido(r!.codigo, new Date(Date.now() + 29 * DIA), COMO_VISITANTE))
  assert.equal(await abrirCarritoCompartido(r!.codigo, new Date(Date.now() + 30 * DIA + 1000), COMO_VISITANTE), null)
  for (const x of ['ZZZZZZZZ', r!.codigo.toLowerCase(), '%', undefined]) assert.equal(await abrirCarritoCompartido(x, new Date(), COMO_VISITANTE), null)
  assert.equal(await crearCarritoCompartido(f.ana, [{ varianteId: 'no-existe', cantidad: 1 }], BASE), null, 'sin nada que pedir no se crea')
  assert.equal(await crearCarritoCompartido(f.ana, 'basura', BASE), null)
  assert.equal(lineasParaCompartir(Array.from({ length: 500 }, (_, i) => ({ varianteId: `v${i}`, cantidad: 1 }))).length, 60, 'con tope')
})

test('UNA OFERTA EXCLUSIVA de quien comparte no viaja en el enlace ni en el texto', async () => {
  const deal = await oferta(f.lavado, 40, { audiencia: { activos: false, planIds: [], grupos: [], clienteIds: [f.clienteAna] } })
  const solo = (filas: readonly Fila[]) => filas[0].articulo!.oferta?.ahorro ?? 0
  assert.equal(solo(await filasDe(carritoCon({ [f.lavado]: 1 }), de(f.clienteAna))), 100, 'Ana sí la ve en su carrito')
  const r = await crearCarritoCompartido(f.ana, [{ varianteId: f.lavado, cantidad: 1 }], BASE)
  assert.match(r!.texto, /1 por RD\$250\n/)
  for (const quien of [de(f.clienteBeto), COMO_VISITANTE]) {
    const visto = await abrirCarritoCompartido(r!.codigo, new Date(), quien)
    assert.equal(solo(visto!.filas), 0)
    assert.ok(!JSON.stringify(visto).includes(deal))
  }
})

test('LO QUE SE OCULTA después de compartir deja de verse, y un negocio suspendido también', async () => {
  const r = await crearCarritoCompartido(f.ana, [{ varianteId: f.gorra, cantidad: 1 }, { varianteId: f.taza, cantidad: 1 }], BASE)
  const { catalogItemId } = await prisma.catalogVariant.findUniqueOrThrow({ where: { id: f.gorra }, select: { catalogItemId: true } })
  await prisma.catalogItem.update({ where: { id: catalogItemId }, data: { status: 'DRAFT' } })
  const visto = await abrirCarritoCompartido(r!.codigo, new Date(), COMO_VISITANTE)
  assert.deepEqual(visto!.filas.map((x) => x.varianteId), [f.taza])
  assert.ok(!JSON.stringify(visto).includes('Gorra'))
  // En el carrito propio sale como no disponible, sin nombre ni precio, para poder quitarlo.
  const [mia] = await filasDe(carritoCon({ [f.gorra]: 1 }), de(f.clienteAna))
  assert.equal(mia.articulo, null)
  assert.ok(!sePuedePedir(mia))
  await prisma.company.update({ where: { id: f.empresa }, data: { isActive: false } })
  assert.equal(await abrirCarritoCompartido(r!.codigo, new Date(), COMO_VISITANTE), null)
  await prisma.company.update({ where: { id: f.empresa }, data: { isActive: true } })
  await prisma.catalogItem.update({ where: { id: catalogItemId }, data: { status: 'ACTIVE' } })
})

test('LO VENCIDO de una persona se borra al compartir otra vez, sin tocar lo de las demás', async () => {
  const vencido = new Date(Date.now() - DIA)
  for (const [userId, codigo] of [[f.ana, 'VENCNANA'], [f.beto, 'VENCBETA']]) await prisma.carritoCompartido.create({ data: { userId, codigo: `${codigo}${s}`, lineas: [], venceEn: vencido } })
  await crearCarritoCompartido(f.ana, [{ varianteId: f.taza, cantidad: 1 }], BASE)
  assert.equal(await prisma.carritoCompartido.count({ where: { userId: f.ana, venceEn: { lt: new Date() } } }), 0)
  assert.equal(await prisma.carritoCompartido.count({ where: { userId: f.beto } }), 1)
})

// Roles con nombre propio: son de todo el servidor, no de esta base, y se borran al terminar.
const PUBLICO = `publico_cn_${s}`
after(async () => {
  await prisma.$executeRawUnsafe(`DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${PUBLICO}') THEN DROP OWNED BY ${PUBLICO}; DROP ROLE ${PUBLICO}; END IF; END $$`)
  await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SET LOCAL session_replication_role = replica')
    for (const t of ['order_attributions', 'membego_order_lines', 'membego_orders', 'deal_audiencia', 'deal_claims', 'deals', 'inventory_movements', 'inventory_reservations', 'inventory_levels']) await tx.$executeRawUnsafe(`DELETE FROM "${t}" WHERE "companyId" = '${f.empresa}'`)
  })
  await prisma.catalogItem.deleteMany({ where: { companyId: f.empresa } })
  await prisma.user.deleteMany({ where: { id: { in: [f.ana, f.beto] } } })
  assert.equal(await prisma.carritoCompartido.count({ where: { userId: { in: [f.ana, f.beto] } } }), 0, 'borrar la cuenta borra sus enlaces')
})

test('LAS POLÍTICAS: con el rol de la aplicación cada cuenta solo lee, escribe y borra sus enlaces; la API pública, ninguno', async () => {
  for (const rol of ['membego_app', PUBLICO])
    await prisma.$executeRawUnsafe(`DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${rol}') THEN CREATE ROLE ${rol} NOLOGIN NOBYPASSRLS; END IF; END $$`)
  await prisma.$executeRawUnsafe(`GRANT USAGE ON SCHEMA public TO membego_app, ${PUBLICO}`)
  await prisma.$executeRawUnsafe('GRANT SELECT, INSERT, UPDATE, DELETE ON "carritos_compartidos" TO membego_app')
  await prisma.$executeRawUnsafe(`GRANT SELECT ON "carritos_compartidos" TO ${PUBLICO}`)
  const politicas = readFileSync(join(__dirname, '../../prisma/migrations_manual/2026-12-rls-carritos-compartidos.sql'), 'utf8').replace(/^--.*$/gm, '')
  for (const sql of politicas.split(';').map((x) => x.trim()).filter(Boolean)) await prisma.$executeRawUnsafe(sql)

  await crearCarritoCompartido(f.beto, [{ varianteId: f.taza, cantidad: 1 }], BASE)
  const como = async (rol: string, usuario: string | null, sql: string): Promise<{ userId: string }[]> => {
    const FIN = Symbol('deshacer')
    let r: { userId: string }[] = []
    await prisma
      .$transaction(async (tx) => {
        await tx.$executeRawUnsafe(`SET LOCAL ROLE ${rol}`)
        if (usuario) await tx.$queryRaw`SELECT set_config('app.user_id', ${usuario}, true)`
        r = await tx.$queryRawUnsafe(sql)
        throw FIN
      })
      .catch((e) => {
        if (e !== FIN) throw e
      })
    return r
  }
  const todos = 'SELECT "userId" FROM "carritos_compartidos"'
  for (const yo of [f.ana, f.beto]) {
    const filas = await como('membego_app', yo, todos)
    assert.ok(filas.length > 0 && filas.every((x) => x.userId === yo))
  }
  assert.equal((await como('membego_app', null, todos)).length, 0, 'sin persona no se ve nada')
  assert.equal((await como(PUBLICO, f.ana, todos)).length, 0, 'la API pública no ve nada')
  assert.equal((await como('membego_app', f.beto, `DELETE FROM "carritos_compartidos" WHERE "userId" = '${f.ana}' RETURNING "userId"`)).length, 0)
  await assert.rejects(
    como('membego_app', f.beto, `INSERT INTO "carritos_compartidos" ("id", "codigo", "userId", "lineas", "venceEn") VALUES ('intruso-${s}', 'intruso-${s}', '${f.ana}', '[]', now()) RETURNING "userId"`),
    /row-level security/
  )
})
