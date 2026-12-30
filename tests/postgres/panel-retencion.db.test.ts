/**
 * PANEL DE RETENCIÓN (tarjeta 8.1) · los números contra PostgreSQL real.
 *
 * Quién sigue activo, a quién se le vence, quién se fue sin renovar y cómo van renovaciones y visitas por mes en la zona del
 * negocio. Y la vista por negocio del superadmin.
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { prisma } from '../../src/lib/prisma'
import { getPanelMensual, ultimosMeses } from '../../src/modules/riesgo/panel-mensual'
import { getPanelPlataforma } from '../../src/modules/riesgo/panel-plataforma'
import { getRetencion } from '../../src/modules/riesgo/retencion'

const sufijo = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
const dia = 86_400_000
/** Un 15 a mediodía: ni el mes ni los 7 días dependen de cuándo corra la prueba. */
const ahora = new Date('2026-06-15T16:00:00Z')
const hace = (d: number) => new Date(ahora.getTime() - d * dia)
const f = { empresa: '', plan: '' }

async function cliente(nombre: string, telefono: string | null = '8095550101') {
  const supabaseId = randomUUID()
  return (
    await prisma.cliente.create({
      data: { companyId: f.empresa, supabaseId, nombre, telefono, email: `${supabaseId.slice(0, 8)}-${sufijo}@prueba.test` },
      select: { id: true },
    })
  ).id
}

const membresia = (clienteId: string, estado: 'ACTIVA' | 'VENCIDA' | 'CANCELADA' | 'PENDIENTE_PAGO', vence: Date | null) =>
  prisma.membership.create({
    data: { companyId: f.empresa, clienteId, planId: f.plan, estado, fechaVencimiento: vence },
    select: { id: true },
  })

before(async () => {
  f.empresa = (await prisma.company.create({ data: { name: `Ret ${sufijo}`, slug: `ret-${sufijo}`, type: 'salon', isActive: true, isPublished: true }, select: { id: true } })).id
  f.plan = (await prisma.plan.create({ data: { companyId: f.empresa, nombre: 'Básico', precio: 500 }, select: { id: true } })).id

  const activa = await cliente('Activa')
  const m = await membresia(activa, 'ACTIVA', hace(-20))
  const porVencer = await cliente('Por vencer')
  await membresia(porVencer, 'ACTIVA', hace(-3))
  const seFueEsteMes = await cliente('Se fue este mes')
  await membresia(seFueEsteMes, 'VENCIDA', hace(5))
  // Sigue en ACTIVA porque el cron aún no pasó.
  await membresia(await cliente('Se fue antes'), 'ACTIVA', hace(40))
  await membresia(await cliente('Pagó y espera'), 'PENDIENTE_PAGO', hace(60))
  await membresia(await cliente('Renovó'), 'ACTIVA', hace(-30))
  await membresia(await cliente('Canceló'), 'CANCELADA', hace(10))
  await membresia(await cliente('Hace mucho'), 'VENCIDA', hace(200))

  // 1 de junio a las 02:00 UTC = 31 de mayo a las 10 p. m. en Santo Domingo.
  const fronteriza = new Date('2026-06-01T02:00:00Z')
  await prisma.visit.create({ data: { clienteId: activa, membershipId: m.id, servicio: 'Lavado', fechaVisita: fronteriza } })
  await prisma.visit.create({ data: { clienteId: activa, membershipId: m.id, servicio: 'Lavado', fechaVisita: hace(2) } })
  await prisma.membresiaEvento.create({ data: { companyId: f.empresa, membershipId: m.id, clienteId: activa, tipo: 'RENOVADA', origen: 'CRON', ocurridoEn: fronteriza } })
})

after(async () => {
  await prisma.$disconnect()
})

test('activas, por vencer y a quién contactar', async () => {
  const p = await getPanelMensual(f.empresa, 'America/Santo_Domingo', ahora)
  assert.equal(p.activas, 3)
  assert.equal(p.porVencer7, 1)
  assert.deepEqual(p.sinRenovar.map((c) => c.nombre), ['Se fue este mes', 'Se fue antes', 'Pagó y espera'])
  assert.equal(p.totalSinRenovar, 3)
  assert.equal(p.vencidasEsteMes, 1)
  assert.deepEqual(p.sinRenovar.map((c) => c.pagoPorRevisar), [false, false, true])
  assert.equal(p.sinRenovar[0]!.plan, 'Básico')
  assert.equal(p.sinRenovar[1]!.vencio.getTime(), hace(40).getTime())
})

test('cada renovación y visita cae en el mes del negocio, no en el de UTC', async () => {
  const p = await getPanelMensual(f.empresa, 'America/Santo_Domingo', ahora)
  assert.deepEqual(p.meses.map((x) => x.mes), ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06'])
  assert.deepEqual(p.meses.slice(-2), [
    { mes: '2026-05', renovaciones: 1, visitas: 1 },
    { mes: '2026-06', renovaciones: 0, visitas: 1 },
  ])
  assert.equal(p.renovacionesDesde, '2026-05')
  assert.deepEqual(ultimosMeses(new Date('2026-01-01T02:00:00Z'), 'America/Santo_Domingo', 2), ['2025-11', '2025-12'])
})

test('la tasa de renovación cuenta a quien renovó (antes daba siempre 0)', async () => {
  const r = await getRetencion(f.empresa, 90, ahora)
  assert.equal(r.renovadas, 1)
  assert.equal(r.vencidas, 4, 'la renovada más las tres sin renovar')
})

test('la vista del superadmin trae el mismo negocio con los mismos números', async () => {
  const p = await getPanelPlataforma(ahora)
  const n = p.negocios.find((x) => x.id === f.empresa)!
  assert.deepEqual(
    { activas: n.activas, porVencer7: n.porVencer7, sinRenovar: n.sinRenovar, visitasMes: n.visitasMes, renovacionesMes: n.renovacionesMes, publicado: n.publicado },
    { activas: 3, porVencer7: 1, sinRenovar: 3, visitasMes: 1, renovacionesMes: 0, publicado: true }
  )
  assert.ok(p.negociosPublicados >= 1)
  assert.equal(p.pedidosPorSemana.length, 4)
})
