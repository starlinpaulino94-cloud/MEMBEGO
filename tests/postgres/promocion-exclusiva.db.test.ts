/**
 * PROMOCIONES EXCLUSIVAS · contra PostgreSQL real (Fase 3 · tarjeta 3.7).
 *
 * Solo la ve y la obtiene quien el negocio eligió. Los grupos de membresía van al día; los demás se fijan al enviarla; y
 * el aviso llega una vez y solo a los elegidos.
 */
import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { prisma } from '../../src/lib/prisma'
import { conEmpresa } from '../../src/lib/tenant'
import { contarOfertasReservadas, getPromocionesDeEmpresaParaMi } from '../../src/modules/social/queries'
import { getClientePromociones, puedeVerPromocion } from '../../src/modules/marketplace/queries'
import { adquirirPromocion } from '../../src/modules/promociones/compraService'
import { getOpcionesRegalo } from '../../src/modules/regalos/queries'
import { avisarAudiencia } from '../../src/modules/admin/audienciaAviso'
import {
  audienciaDePromocion,
  buscarPersonasDeEmpresa,
  guardarAudiencia,
  opcionesDeAudiencia,
  prepararAudiencia,
} from '../../src/modules/admin/audienciaPromocion'
import type { AudienciaElegida } from '../../src/modules/promociones/audiencia-def'

const sufijo = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
const DIA = 86_400_000
const NADIE: AudienciaElegida = { activos: false, planIds: [], grupos: [], clienteIds: [] }
after(async () => {
  await prisma.$disconnect()
})

async function negocio(etiqueta: string) {
  const { id } = await prisma.company.create({
    data: { name: `Ex ${etiqueta} ${sufijo}`, slug: `ex-${etiqueta}-${sufijo}`, type: 'restaurante', isPublished: true },
    select: { id: true },
  })
  return id
}

async function cliente(companyId: string, etiqueta: string) {
  const supabaseId = randomUUID()
  const email = `${etiqueta}-${sufijo}@prueba.test`
  const u = await prisma.user.create({ data: { supabaseId, email, name: etiqueta, role: 'CLIENTE' }, select: { id: true } })
  const c = await prisma.cliente.create({ data: { companyId, supabaseId, nombre: etiqueta, nombreBusqueda: etiqueta, email }, select: { id: true } })
  return { userId: u.id, supabaseId, clienteId: c.id, email, sesion: { supabaseId, email, metadata: { role: 'CLIENTE' as const, dbUserId: u.id } } }
}

const miembro = (companyId: string, clienteId: string, planId: string) =>
  prisma.membership.create({
    data: { companyId, clienteId, planId, estado: 'ACTIVA', fechaInicio: new Date(), fechaVencimiento: new Date(Date.now() + 20 * DIA), lavadosRestantes: 2 },
    select: { id: true },
  })

async function exclusiva(companyId: string, elegida: AudienciaElegida) {
  const audiencia = await prepararAudiencia(companyId, elegida)
  assert.ok(audiencia.ok, audiencia.ok ? '' : audiencia.error)
  const promo = await prisma.promocion.create({
    data: {
      companyId,
      titulo: `Para elegidos ${Math.random().toString(36).slice(2, 7)}`,
      descripcion: 'x',
      visibilidad: 'exclusiva',
      esComprable: true,
      // De pago: se queda en «pendiente de pago», sin pasar por la activación (que necesita una petición web).
      precio: 500,
      vigenciaDesde: new Date(Date.now() - DIA),
      vigenciaHasta: new Date(Date.now() + 30 * DIA),
    },
    select: { id: true },
  })
  if (audiencia.ok) await conEmpresa(companyId, (tx) => guardarAudiencia(tx, companyId, promo.id, audiencia.filas))
  return { id: promo.id, total: audiencia.ok ? audiencia.total : 0 }
}

const laVe = async (companyId: string, supabaseId: string, promoId: string) =>
  (await getPromocionesDeEmpresaParaMi(companyId, supabaseId)).some((p) => p.id === promoId)

test('solo la persona elegida la ve, la abre y la obtiene; a los demás no se les anuncia', async () => {
  const id = await negocio('persona')
  const [ana, luis] = [await cliente(id, 'ana-elegida'), await cliente(id, 'luis-fuera')]
  const promo = await exclusiva(id, { ...NADIE, clienteIds: [ana.clienteId] })
  assert.equal(promo.total, 1)

  const paraAna = await getPromocionesDeEmpresaParaMi(id, ana.supabaseId)
  assert.equal(paraAna.find((p) => p.id === promo.id)?.paraTi, true)
  assert.equal(await laVe(id, luis.supabaseId, promo.id), false)
  assert.ok((await getClientePromociones(ana.supabaseId)).some((p) => p.id === promo.id))
  assert.ok(!(await getClientePromociones(luis.supabaseId)).some((p) => p.id === promo.id))
  assert.equal(await contarOfertasReservadas(id), 0, 'el candado no la delata')

  const detalle = { acceso: 'exclusiva' as const, promotion: { id: promo.id, company: { id } } }
  assert.equal(await puedeVerPromocion(detalle, ana.supabaseId), true)
  assert.equal(await puedeVerPromocion(detalle, luis.supabaseId), false)
  assert.equal(await puedeVerPromocion(detalle, null), false)

  assert.deepEqual(await adquirirPromocion(luis.sesion, promo.id), { error: 'Promoción no encontrada.' })
  const alta = await adquirirPromocion(ana.sesion, promo.id)
  assert.equal('error' in alta ? alta.error : null, null)

  assert.ok(!(await getOpcionesRegalo(id)).some((o) => o.id === promo.id), 'no se regala')
})

test('el grupo de un plan va al día; el de «sin visitas» se fija al enviarla', async () => {
  const id = await negocio('grupos')
  const plan = await prisma.plan.create({ data: { companyId: id, nombre: 'Plan Brillo', precio: 900, vigenciaDias: 30, lavadosIncluidos: 4 } })
  const [conPlan, sinVisitas] = [await cliente(id, 'con-plan'), await cliente(id, 'sin-visitas')]
  const membresia = await miembro(id, conPlan.clienteId, plan.id)

  const delPlan = await exclusiva(id, { ...NADIE, planIds: [plan.id] })
  const deActivos = await exclusiva(id, { ...NADIE, activos: true })
  const dormidos = await exclusiva(id, { ...NADIE, grupos: ['inactivos'] })
  assert.equal(delPlan.total, 1)
  assert.equal(dormidos.total, 2, 'nadie ha venido todavía')

  const tardio = await cliente(id, 'llego-despues')
  assert.equal(await laVe(id, tardio.supabaseId, dormidos.id), false, 'el grupo quedó fijado')
  assert.equal(await laVe(id, sinVisitas.supabaseId, dormidos.id), true)
  // Guardar otra vez con el mismo grupo no cambia su lista.
  const otraVez = await prepararAudiencia(id, { ...NADIE, grupos: ['inactivos'] }, dormidos.id)
  assert.equal(otraVez.ok && otraVez.total, 2)

  assert.equal(await laVe(id, tardio.supabaseId, delPlan.id), false)
  await miembro(id, tardio.clienteId, plan.id)
  assert.equal(await laVe(id, tardio.supabaseId, delPlan.id), true, 'entra al hacerse del plan')
  assert.equal(await laVe(id, tardio.supabaseId, deActivos.id), true)
  await prisma.membership.update({ where: { id: membresia.id }, data: { fechaVencimiento: new Date(Date.now() - DIA) } })
  assert.equal(await laVe(id, conPlan.supabaseId, delPlan.id), false, 'sale al vencer')
  assert.equal(await laVe(id, conPlan.supabaseId, deActivos.id), false)
})

test('se elige solo entre los clientes del negocio, y la audiencia guardada se puede volver a abrir', async () => {
  const [id, ajeno] = [await negocio('propio'), await negocio('ajeno')]
  const mio = await cliente(id, `rosa-propia`)
  const otro = await cliente(ajeno, `rosa-ajena`)
  assert.deepEqual((await buscarPersonasDeEmpresa(id, 'rosa')).map((p) => p.id), [mio.clienteId])
  assert.deepEqual(await prepararAudiencia(id, { ...NADIE, clienteIds: [otro.clienteId] }), { ok: false, error: 'Ahora mismo no hay nadie en lo que elegiste.' })
  assert.equal((await opcionesDeAudiencia(id)).grupos.nuevos, 1)

  const promo = await exclusiva(id, { ...NADIE, clienteIds: [mio.clienteId, otro.clienteId], grupos: ['nuevos'] })
  const guardada = await audienciaDePromocion(id, promo.id)
  assert.deepEqual(guardada.personas.map((p) => p.id), [mio.clienteId])
  assert.deepEqual(guardada.grupos, ['nuevos'])
})

test('el aviso llega solo a los elegidos, una vez, y respeta a quien no quiere promociones', async () => {
  const id = await negocio('aviso')
  const [ana, luis, calla] = [await cliente(id, 'avisada'), await cliente(id, 'no-avisado'), await cliente(id, 'sin-avisos')]
  await prisma.cliente.update({ where: { id: calla.clienteId }, data: { notifPromos: false } })
  const promo = await exclusiva(id, { ...NADIE, clienteIds: [ana.clienteId, calla.clienteId] })

  assert.equal(await avisarAudiencia(id, promo.id), 1)
  assert.equal(await avisarAudiencia(id, promo.id), 0)
  const de = (userId: string) => prisma.notificacion.count({ where: { userId, dedupeKey: `promo-exclusiva:${promo.id}` } })
  assert.deepEqual([await de(ana.userId), await de(luis.userId), await de(calla.userId)], [1, 0, 0])
})
