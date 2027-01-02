/** EL DINERO DE LOS REPORTES · contra PostgreSQL real: cada cobro una vez, las partes suman el total y el detalle suma la cifra. */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { prisma } from '../../src/lib/prisma'
import { conEmpresa } from '../../src/lib/tenant'
import { crearTransaccionAplicada } from '../../src/lib/transactions/application/transaction-service'
import { getCobradoPorDia, getDinero } from '../../src/modules/admin/reportes/dinero'
import { DETALLES } from '../../src/modules/admin/reportes/detalles'
import { contarAuditoria, getAuditoria } from '../../src/modules/auditoria/queries'
import { leerRango } from '../../src/modules/reportes/rango'

const sufijo = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
const ZONA = 'America/Santo_Domingo'
const rango = leerRango({ rango: '7d' }, ZONA)
const ahora = new Date()
const ids: string[] = []
const sucursales: string[] = []

async function empresa(nombre: string, factor: number) {
  const companyId = (await prisma.company.create({ data: { name: nombre, slug: `${nombre}-${sufijo}`.toLowerCase(), type: 'carwash', ciudad: 'Santo Domingo', isPublished: true, isActive: true, esDemo: false }, select: { id: true } })).id
  ids.push(companyId)
  const planId = (await prisma.plan.create({ data: { companyId, nombre: 'Normal', precio: 900, vigenciaDias: 30, lavadosIncluidos: 4 }, select: { id: true } })).id
  const sucursalId = (await prisma.sucursal.create({ data: { companyId, nombre: 'Naco' }, select: { id: true } })).id
  sucursales.push(sucursalId)
  const cliente = async (n: string) => (await prisma.cliente.create({ data: { companyId, supabaseId: randomUUID(), nombre: n, nombreBusqueda: n.toLowerCase(), email: `${n}-${nombre}-${sufijo}@prueba.test`.toLowerCase() }, select: { id: true } })).id
  const membresia = (clienteId: string, montoPagado: number) => prisma.membership.create({ data: { companyId, clienteId, planId, estado: 'ACTIVA', fechaInicio: ahora, lavadosRestantes: 4, pagoConfirmado: true, montoPagado, fechaPago: ahora }, select: { id: true } })
  const venta = (clienteId: string, monto: number, membershipId: string | null, sucursal: string | null) =>
    conEmpresa(companyId, (tx) => crearTransaccionAplicada(tx, { tipo: 'SALE', companyId, sucursalId: sucursal, clienteId, empleadoId: null, caja: null, cajaSesionId: null, monto, metodoCobro: 'EFECTIVO', membershipId, snapshot: {}, auditoria: { ipAddress: null, userAgent: null }, resultado: null, userId: null }))
  const [ana, luis, eva] = [await cliente('Ana'), await cliente('Luis'), await cliente('Eva')]
  await venta(ana, 900 * factor, (await membresia(ana, 900 * factor)).id, sucursalId) // mostrador: la venta y la membresía son el mismo dinero
  await membresia(luis, 700 * factor) // pagada sin venta registrada
  await venta(eva, 250.5 * factor, null, null) // venta suelta
  return companyId
}
let a = ''
let b = ''
before(async () => {
  a = await empresa('ReporteA', 1)
  b = await empresa('ReporteB', 10)
})
after(async () => {
  const where = { companyId: { in: ids } }
  await prisma.auditLog.deleteMany({ where })
  await prisma.transaction.deleteMany({ where })
  await prisma.membership.deleteMany({ where })
  await prisma.cliente.deleteMany({ where })
  await prisma.plan.deleteMany({ where })
  await prisma.sucursal.deleteMany({ where })
  await prisma.company.deleteMany({ where: { id: { in: ids } } })
  await prisma.$disconnect()
})

test('cada cobro cuenta una vez y las partes suman el total', async () => {
  const d = await getDinero(a, rango)
  assert.equal(d.total.valor, 1850.5)
  assert.equal(d.membresias.valor, 1600)
  assert.equal(d.directas.valor, 250.5)
  assert.equal(d.caja.valor, 1150.5)
  assert.equal(d.membresias.valor + d.promociones.valor + d.directas.valor, d.total.valor)
  for (const partes of [d.porMetodo, d.porSucursal]) assert.equal(partes.reduce((s, p) => s + p.monto, 0), d.total.valor)
})

test('el día a día y el detalle suman la misma cifra', async () => {
  const serie = await getCobradoPorDia(a, rango, ZONA)
  assert.equal(serie.reduce((s, p) => s + p.monto, 0), 1850.5)
  const { filas, total } = await DETALLES.finanzas.leer(a, rango, { vista: 'TODO', buscar: '', orden: 'nuevas', verEmpleados: true }, { saltar: 0, tomar: 50 })
  assert.equal(total, 3)
  assert.equal(filas.reduce((s, f) => s + Number(f.valores.monto), 0), 1850.5)
})

test('por sucursal solo entra lo de esa sucursal, y otra empresa no suma ni con su id', async () => {
  assert.equal((await getDinero(a, rango, { sucursalId: sucursales[0] })).total.valor, 900)
  assert.equal((await getDinero(a, rango, { sucursalId: sucursales[1] })).total.valor, 0)
  assert.equal((await getDinero(b, rango)).total.valor, 18505)
})

test('todas las vistas de los cuatro detalles corren, con cada orden y con búsqueda', async () => {
  for (const d of Object.values(DETALLES))
    for (const [vista] of d.vistas)
      for (const orden of ['nuevas', 'viejas', 'az', 'za'] as const) {
        const r = await d.leer(a, rango, { vista, buscar: orden === 'az' ? 'ana' : '', orden, verEmpleados: true }, { saltar: 0, tomar: 20 })
        assert.ok(r.total >= r.filas.length, `${d.titulo} ${vista}`)
      }
})

test('la actividad corta el día en la zona del negocio y no enseña la de otra empresa', async () => {
  // Las 11 de la noche del 5 de marzo en Santo Domingo ya es día 6 en UTC.
  const fila = { accion: 'PAGO_APROBADO', entidadTipo: 'Membership', entidadId: 'x', createdAt: new Date('2026-03-06T03:00:00Z') }
  await prisma.auditLog.createMany({ data: [{ ...fila, companyId: a }, { ...fila, companyId: b }] as never })
  const dia = (d: string, zona?: string) => contarAuditoria(a, { desde: d, hasta: d, zona })
  assert.equal(await dia('2026-03-05', ZONA), 1)
  assert.equal(await dia('2026-03-06', ZONA), 0)
  assert.equal(await dia('2026-03-06'), 1, 'sin zona, como siempre: en UTC')
  const [deB] = await getAuditoria(b, { desde: '2026-03-06', hasta: '2026-03-06' }, 1)
  assert.deepEqual(await getAuditoria(a, { id: deB!.id }, 1), [])
})
