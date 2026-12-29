/**
 * OFERTAS EXCLUSIVAS · contra PostgreSQL real (Fase 3 · tarjeta 3.7, segunda parte).
 *
 * Solo la ve, la obtiene y paga su precio quien el negocio eligió. Los grupos de membresía van al día; los demás se fijan
 * al publicar; el aviso llega una vez y solo a los elegidos; y publicada no puede volverse pública.
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { prisma } from '../../src/lib/prisma'
import { conEmpresa } from '../../src/lib/tenant'
import { cambiarEstadoItemEnTx, crearItemEnTx } from '../../src/modules/catalog/service'
import { actualizarOfertaEnTx, crearOfertaEnTx, motivoNoReclamarEnTx, publicarOfertaEnTx, reclamarOfertaEnTx } from '../../src/modules/deals/service'
import { contarAudienciaDeOfertaEnTx, eleccionDeOfertaEnTx } from '../../src/modules/deals/audiencia'
import { avisarOfertaExclusiva } from '../../src/modules/deals/aviso'
import { ofertasPublicas } from '../../src/modules/deals/publico'
import { leerOfertaNueva } from '../../src/modules/deals/formulario'
import { preciosParaLaPersonaEnTx } from '../../src/modules/checkout/service'
import type { AudienciaElegida } from '../../src/modules/promociones/audiencia-def'

const sufijo = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
const slug = `oex-${sufijo}`
const DIA = 86_400_000
const NADIE: AudienciaElegida = { activos: false, planIds: [], grupos: [], clienteIds: [] }
const f = { usuario: '', empresa: '', sucursal: '', gorra: '', plan: '' }

type Transaccion = Parameters<Parameters<typeof conEmpresa>[1]>[0]
const en = <T>(fn: (tx: Transaccion) => Promise<T>) => conEmpresa(f.empresa, fn)
const aud = () => ({ actorId: f.usuario, ipAddress: '127.0.0.1', userAgent: 'test' })

async function persona(etiqueta: string, creada = new Date(Date.now() - 90 * DIA), companyId = f.empresa) {
  const supabaseId = randomUUID()
  const email = `${etiqueta}-${sufijo}@prueba.test`
  const u = await prisma.user.create({ data: { supabaseId, email, name: etiqueta, role: 'CLIENTE' }, select: { id: true } })
  const c = await prisma.cliente.create({ data: { companyId, supabaseId, nombre: etiqueta, nombreBusqueda: etiqueta.toLowerCase(), email, createdAt: creada }, select: { id: true } })
  return { userId: u.id, supabaseId, id: c.id }
}
const miembro = (clienteId: string) =>
  prisma.membership.create({ data: { companyId: f.empresa, clienteId, planId: f.plan, estado: 'ACTIVA', fechaInicio: new Date(), fechaVencimiento: new Date(Date.now() + 20 * DIA), lavadosRestantes: 2 }, select: { id: true } })

async function borrador(audiencia: AudienciaElegida | null) {
  const { id } = await en((tx) =>
    crearOfertaEnTx(tx, f.empresa, { title: `Solo tuya ${Math.random().toString(36).slice(2, 7)}`, catalogVariantId: f.gorra, discountType: 'PERCENT', discountValue: 50, startsAt: new Date(Date.now() - 3_600_000), endsAt: null, maxClaims: 10, budgetTotal: 1000, audiencia }, aud())
  )
  return id
}
const publicar = (id: string) => en((tx) => publicarOfertaEnTx(tx, f.empresa, id, aud()))

const laVe = async (dealId: string, supabaseId?: string) =>
  (await ofertasPublicas({ companySlug: slug, limite: 60, ...(supabaseId ? { para: { supabaseId } } : {}) })).find((o) => o.id === dealId)
const precio = async (clienteId: string | null) => (await en((tx) => preciosParaLaPersonaEnTx(tx, f.empresa, [f.gorra], clienteId)))[f.gorra]!.precio
const reclamar = (dealId: string, customerId: string) => en((tx) => reclamarOfertaEnTx(tx, f.empresa, { dealId, customerId, locationId: f.sucursal }))

before(async () => {
  f.usuario = (await prisma.user.create({ data: { supabaseId: `sb-oex-${sufijo}`, email: `oex-${sufijo}@prueba.test`, name: 'Oex', role: 'SUPERADMIN' }, select: { id: true } })).id
  f.empresa = (await prisma.company.create({ data: { name: `Exclusivas ${sufijo}`, slug, type: 'retail', ciudad: 'Santo Domingo', isPublished: true, isActive: true, esDemo: false }, select: { id: true } })).id
  f.sucursal = (await prisma.sucursal.create({ data: { companyId: f.empresa, nombre: 'Principal', activa: true }, select: { id: true } })).id
  f.plan = (await prisma.plan.create({ data: { companyId: f.empresa, nombre: 'Plan Brillo', precio: 900, vigenciaDias: 30, lavadosIncluidos: 4 }, select: { id: true } })).id
  const item = await en((tx) => crearItemEnTx(tx, f.empresa, { name: `Gorra ${sufijo}`, type: 'SERVICE', price: 500, sku: `OEX-${sufijo}`, capabilities: { availableMarketplace: true } }, aud()))
  await en((tx) => cambiarEstadoItemEnTx(tx, f.empresa, item.id, 'ACTIVE', aud()))
  f.gorra = (await prisma.catalogVariant.findFirstOrThrow({ where: { catalogItemId: item.id }, select: { id: true } })).id
})

after(async () => {
  await prisma.$disconnect()
})

test('solo la persona elegida la ve, paga su precio y la obtiene; para las demás no existe', async () => {
  const ana = await persona('Ana')
  const beto = await persona('Beto')
  const id = await borrador({ ...NADIE, clienteIds: [ana.id] })
  await publicar(id)

  assert.equal(await laVe(id), undefined, 'sin sesión no aparece')
  assert.equal(await laVe(id, beto.supabaseId), undefined, 'quien no fue elegido no la ve')
  assert.equal((await laVe(id, ana.supabaseId))?.paraTi, true)
  assert.equal((await laVe(id, ana.supabaseId))?.precioAhora, '250.00')

  assert.equal(await precio(beto.id), '500.00', 'su carrito cobra el precio normal')
  assert.equal(await precio(null), '500.00')
  assert.equal(await precio(ana.id), '250.00')

  // Aunque conozca el identificador, para quien no fue elegido «no existe».
  await assert.rejects(reclamar(id, beto.id), { codigo: 'OFERTA_NO_ENCONTRADA' })
  assert.equal((await en((tx) => motivoNoReclamarEnTx(tx, f.empresa, id, new Date(), { supabaseId: beto.supabaseId })))?.codigo, 'OFERTA_NO_ENCONTRADA')
  assert.equal((await en((tx) => motivoNoReclamarEnTx(tx, f.empresa, id)))?.codigo, 'OFERTA_NO_ENCONTRADA')
  assert.equal(await en((tx) => motivoNoReclamarEnTx(tx, f.empresa, id, new Date(), { supabaseId: ana.supabaseId })), null)
  assert.ok((await reclamar(id, ana.id)).orderId)
  assert.equal(await prisma.dealClaim.count({ where: { dealId: id } }), 1)
})

test('los grupos de membresía van al día', async () => {
  const carla = await persona('Carla')
  const id = await borrador({ ...NADIE, planIds: [f.plan] })
  // Al publicar tiene que haber alguien.
  await assert.rejects(publicar(id), { codigo: 'OFERTA_INVALIDA' })
  const dario = await persona('Dario')
  await miembro(dario.id)
  await publicar(id)
  assert.equal(await laVe(id, carla.supabaseId), undefined)
  assert.ok(await laVe(id, dario.supabaseId))
  const m = await miembro(carla.id)
  assert.ok(await laVe(id, carla.supabaseId), 'entró al plan después de publicar')
  await prisma.membership.update({ where: { id: m.id }, data: { estado: 'CANCELADA' } })
  assert.equal(await laVe(id, carla.supabaseId), undefined, 'salió del plan')
})

test('un grupo como «nuevos» se fija al publicar, no al crear', async () => {
  const id = await borrador({ ...NADIE, grupos: ['nuevos'] })
  // Llega después de crear el borrador y antes de publicarlo: entra.
  const eva = await persona('Eva', new Date())
  assert.deepEqual((await en((tx) => eleccionDeOfertaEnTx(tx, f.empresa, id))).grupos, ['nuevos'], 'el borrador recuerda el grupo elegido')
  await publicar(id)
  const fran = await persona('Fran', new Date())
  assert.ok(await laVe(id, eva.supabaseId))
  assert.equal(await laVe(id, fran.supabaseId), undefined, 'llegó después de publicarla')
  assert.equal(await prisma.dealAudiencia.count({ where: { dealId: id, tipo: 'GRUPO' } }), 0)
})

test('solo se elige entre clientes del propio negocio', async () => {
  const otra = (await prisma.company.create({ data: { name: `Otra ${sufijo}`, slug: `oex-otra-${sufijo}`, type: 'retail' }, select: { id: true } })).id
  const ajeno = await persona('Ajeno', new Date(), otra)
  await assert.rejects(borrador({ ...NADIE, clienteIds: [ajeno.id] }), { codigo: 'OFERTA_INVALIDA' })
})

test('publicada no cambia quién la ve (ni por el servicio ni por la base)', async () => {
  const gala = await persona('Gala')
  const id = await borrador({ ...NADIE, clienteIds: [gala.id] })
  // En borrador sí se puede: pública y vuelta a exclusiva.
  await en((tx) => actualizarOfertaEnTx(tx, f.empresa, id, { audiencia: null }, aud()))
  assert.equal((await prisma.deal.findUniqueOrThrow({ where: { id } })).visibilidad, 'publica')
  await en((tx) => actualizarOfertaEnTx(tx, f.empresa, id, { audiencia: { ...NADIE, clienteIds: [gala.id] } }, aud()))
  await publicar(id)
  assert.equal(await en((tx) => contarAudienciaDeOfertaEnTx(tx, f.empresa, id)), 1)
  await assert.rejects(en((tx) => actualizarOfertaEnTx(tx, f.empresa, id, { audiencia: null }, aud())), { codigo: 'CAMBIO_NO_PERMITIDO' })
  await assert.rejects(prisma.deal.update({ where: { id }, data: { visibilidad: 'publica' } }), /deals_inmutable/)
})

test('el aviso llega una vez, solo a los elegidos y respetando «no quiero promociones»', async () => {
  const hugo = await persona('Hugo')
  const ines = await persona('Ines')
  const juan = await persona('Juan')
  await prisma.cliente.update({ where: { id: ines.id }, data: { notifPromos: false } })
  const id = await borrador({ ...NADIE, clienteIds: [hugo.id, ines.id] })
  assert.equal(await avisarOfertaExclusiva(f.empresa, id), 0, 'un borrador no avisa')
  await publicar(id)
  assert.equal(await avisarOfertaExclusiva(f.empresa, id), 1)
  assert.equal(await avisarOfertaExclusiva(f.empresa, id), 0, 'no se repite')
  const avisos = await prisma.notificacion.findMany({ where: { dedupeKey: `oferta-exclusiva:${id}` } })
  assert.deepEqual(avisos.map((a) => a.userId), [hugo.userId])
  assert.equal(avisos[0]!.href, `/cliente/empresas/${slug}#ofertas`)
  assert.equal(await prisma.notificacion.count({ where: { userId: juan.userId } }), 0)
})

test('el formulario no convierte en pública una elección que no entiende', () => {
  const base = { title: 'x', catalogVariantId: 'v', discountType: 'PERCENT', discountValue: '10', maxClaims: '1', budgetTotal: '100' }
  const publica = leerOfertaNueva(base)
  assert.ok(publica.ok && publica.valor.audiencia === undefined)
  assert.equal(leerOfertaNueva({ ...base, audiencia: 'todos' }).ok, false)
  assert.equal(leerOfertaNueva({ ...base, audiencia: { ...NADIE } }).ok, false, 'exclusiva sin nadie')
  assert.equal(leerOfertaNueva({ ...base, audiencia: { clienteIds: 'c1' } }).ok, false)
})
