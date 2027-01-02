/**
 * EL SEMÁFORO DEL CLIENTE, DICHO DOS VECES · contra PostgreSQL real.
 *
 * `clasificarCliente` decide el estado de una persona ya leída; `whereEstadoCliente` lo filtra y lo cuenta en la base. Aquí se crean
 * personas a cada lado de todas las fronteras y se exige que los dos digan lo mismo de cada una.
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { prisma } from '../../src/lib/prisma'
import { conEmpresa } from '../../src/lib/tenant'
import { crearTransaccionAplicada } from '../../src/lib/transactions/application/transaction-service'
import { SELECT_CLASIFICABLE, semaforoDeFila } from '../../src/modules/riesgo/clasificar'
import { whereEstadoCliente } from '../../src/modules/riesgo/estado-where'
import { cobradoDeMembresias } from '../../src/modules/admin/reportes/dinero'
import { ESTADOS_CLIENTE, resolverUmbrales } from '../../src/modules/riesgo/semaforo'

const sufijo = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
const DIA = 86_400_000
const MIN = 60_000
const ahora = new Date()
const u = resolverUmbrales(null)
const f = { empresa: '', plan: '', ilimitado: '' }

before(async () => {
  f.empresa = (await prisma.company.create({ data: { name: `Semáforo ${sufijo}`, slug: `sem-${sufijo}`, type: 'carwash', ciudad: 'Santo Domingo', isPublished: true, isActive: true, esDemo: false }, select: { id: true } })).id
  const plan = (nombre: string, esIlimitado: boolean) => prisma.plan.create({ data: { companyId: f.empresa, nombre, precio: 900, vigenciaDias: 30, lavadosIncluidos: 4, esIlimitado }, select: { id: true } })
  f.plan = (await plan('Normal', false)).id
  f.ilimitado = (await plan('Sin límite', true)).id

  const cerca = (n: number) => [n * DIA - MIN, n * DIA + MIN]
  const visitas = [null, 0, ...[u.riesgoDias, u.riesgoDias + 1, u.dormidoDias, u.dormidoDias + 1].flatMap(cerca)]
  const vence = [null, ...cerca(0), ...cerca(u.venceDias), ...cerca(-u.perdidoDias), ...cerca(-(u.perdidoDias + 1))]
  const personas: { visita: number | null; membresia: { estado: string; vence: number | null; usos: number; ilimitado: boolean } | null }[] = visitas.map((visita) => ({ visita, membresia: null }))
  for (const visita of visitas)
    for (const v of vence)
      for (const [estado, usos, ilimitado] of [['ACTIVA', 2, false], ['ACTIVA', 0, false], ['ACTIVA', 0, true], ['VENCIDA', 2, false], ['CANCELADA', 0, false]] as const)
        personas.push({ visita, membresia: { estado, vence: v, usos, ilimitado } })

  const clientes = personas.map((_, i) => ({ id: randomUUID(), companyId: f.empresa, supabaseId: randomUUID(), nombre: `p${i}`, nombreBusqueda: `p${i}`, email: `p${i}-${sufijo}@prueba.test` }))
  await prisma.cliente.createMany({ data: clientes })
  const membresias = personas.flatMap((p, i) =>
    p.membresia
      ? [{ id: randomUUID(), companyId: f.empresa, clienteId: clientes[i].id, planId: p.membresia.ilimitado ? f.ilimitado : f.plan, estado: p.membresia.estado as 'ACTIVA', fechaInicio: ahora, fechaVencimiento: p.membresia.vence === null ? null : new Date(ahora.getTime() + p.membresia.vence), lavadosRestantes: p.membresia.usos }]
      : []
  )
  await prisma.membership.createMany({ data: membresias })
  const deCliente = new Map(membresias.map((m) => [m.clienteId, m.id]))
  await prisma.visit.createMany({
    data: personas.flatMap((p, i) => (p.visita === null || !deCliente.has(clientes[i].id) ? [] : [{ clienteId: clientes[i].id, membershipId: deCliente.get(clientes[i].id)!, companyId: f.empresa, servicio: 'Lavado', fechaVisita: new Date(ahora.getTime() - p.visita) }])) as never,
  })
})

after(async () => {
  await prisma.transaction.deleteMany({ where: { companyId: f.empresa } })
  await prisma.visit.deleteMany({ where: { cliente: { companyId: f.empresa } } })
  await prisma.membership.deleteMany({ where: { companyId: f.empresa } })
  await prisma.cliente.deleteMany({ where: { companyId: f.empresa } })
  await prisma.plan.deleteMany({ where: { companyId: f.empresa } })
  await prisma.company.deleteMany({ where: { id: f.empresa } })
  await prisma.$disconnect()
})

test('contar en la base y clasificar persona a persona dan lo mismo en todas las fronteras', async () => {
  await conEmpresa(f.empresa, async (tx) => {
    const todos = await tx.cliente.findMany({ where: { companyId: f.empresa }, select: { id: true, nombre: true, ...SELECT_CLASIFICABLE } })
    assert.ok(todos.length > 400)
    const vistos = new Set<string>()
    for (const estado of ESTADOS_CLIENTE) {
      const base = (await tx.cliente.findMany({ where: { companyId: f.empresa, ...whereEstadoCliente(estado, u, ahora) }, select: { id: true } })).map((c) => c.id).sort()
      const unoAUno = todos.filter((c) => semaforoDeFila(c, u, ahora).estado === estado).map((c) => c.id).sort()
      assert.ok(unoAUno.length > 0, `la prueba no tiene a nadie ${estado}`)
      const nombres = new Map(todos.map((c) => [c.id, `${c.nombre} ${JSON.stringify([c.memberships, c.visits])}`]))
      assert.deepEqual(base.filter((x) => !unoAUno.includes(x)).map((x) => nombres.get(x)).slice(0, 3), [], `${estado}: sobran`)
      assert.deepEqual(unoAUno.filter((x) => !base.includes(x)).map((x) => nombres.get(x)).slice(0, 3), [], `${estado}: faltan`)
      for (const x of base) vistos.add(x)
    }
    assert.equal(vistos.size, todos.length, 'cada persona cae en un estado')
  })
})

test('«Cobrado este mes» cuenta cada cobro una vez: la venta registrada y el pago guardado en la membresía son el mismo dinero', async () => {
  const desde = new Date(ahora.getTime() - DIA)
  const hasta = new Date(ahora.getTime() + DIA)
  const [conVenta, sinVenta] = await prisma.membership.findMany({ where: { companyId: f.empresa }, take: 2, select: { id: true, clienteId: true } })
  for (const m of [conVenta!, sinVenta!]) await prisma.membership.update({ where: { id: m.id }, data: { pagoConfirmado: true, montoPagado: 900, fechaPago: ahora } })
  await conEmpresa(f.empresa, (tx) => crearTransaccionAplicada(tx, { tipo: 'SALE', companyId: f.empresa, sucursalId: null, clienteId: conVenta!.clienteId, empleadoId: null, caja: null, cajaSesionId: null, monto: 900, metodoCobro: 'EFECTIVO', membershipId: conVenta!.id, snapshot: {}, auditoria: { ipAddress: null, userAgent: null }, resultado: null, userId: null }))
  assert.equal(await conEmpresa(f.empresa, (tx) => cobradoDeMembresias(tx, f.empresa, desde, hasta)), 1800)
})
