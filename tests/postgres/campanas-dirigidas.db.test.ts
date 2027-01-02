/**
 * ENVÍO DE UNA CAMPAÑA DIRIGIDA · contra PostgreSQL real.
 *
 * El reparto nunca se había ejecutado: su consulta pedía columnas que no existen y la campaña quedaba «activa» sin que le
 * llegara a nadie. Aquí se envía de verdad (sin cola: corre en línea) y se mira a quién le llegó, con qué estado y cuántas veces.
 */
import { test, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { prisma } from '../../src/lib/prisma'
import { CampanaDirigidaService, activarCampanasProgramadas } from '../../src/modules/geo/segmentacion/campanas'
import { procesarLoteCampana } from '../../src/modules/geo/segmentacion/entrega'

delete process.env.QSTASH_TOKEN
delete process.env.RESEND_API_KEY

const sufijo = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
const f = { empresa: '', segmento: '', usuarios: [] as string[], correos: [] as string[] }
const fetchReal = globalThis.fetch

async function persona(nombre: string, { consiente = true, correo = true }: { consiente?: boolean; correo?: boolean } = {}) {
  const supabaseId = randomUUID()
  const email = `${nombre}-${sufijo}@prueba.test`
  const u = await prisma.user.create({ data: { supabaseId, email, name: nombre, role: 'CLIENTE' }, select: { id: true } })
  f.usuarios.push(u.id)
  if (consiente) await prisma.geoConsent.create({ data: { userId: u.id, tipo: 'MARKETING_GEO', estado: 'ACTIVE', version: '1.0', canal: 'perfil' } })
  return (await prisma.cliente.create({ data: { companyId: f.empresa, supabaseId, nombre, nombreBusqueda: nombre, email: correo ? email : '' } as never, select: { id: true } })).id
}
const crear = (extra: Partial<Parameters<typeof CampanaDirigidaService.crear>[2]> = {}) =>
  CampanaDirigidaService.crear(f.empresa, '', { nombre: `C ${sufijo}`, mensaje: 'Hola', canales: ['IN_APP'], segmentoId: f.segmento, maxPorDia: 1, maxPorSemana: 2, ...extra })
const entregas = (campanaId: string) => prisma.campanaEntrega.findMany({ where: { campanaId } })
const avisos = () => prisma.notificacion.findMany({ where: { userId: { in: f.usuarios } } })
const estado = async (id: string) => (await prisma.campanaDirigida.findUniqueOrThrow({ where: { id } })).estado

before(async () => {
  f.empresa = (await prisma.company.create({ data: { name: 'camp', slug: `camp-${sufijo}`, type: 'carwash', isPublished: true, isActive: true, esDemo: false } as never, select: { id: true } })).id
  f.segmento = (await prisma.savedSegment.create({ data: { companyId: f.empresa, name: 'Todos', estado: 'ACTIVO' } as never, select: { id: true } })).id
  for (const n of ['ana', 'beto', 'cami', 'dani', 'eva']) await persona(n)
  await persona('sin-permiso', { consiente: false })
})
beforeEach(async () => {
  await prisma.notificacion.deleteMany({ where: { userId: { in: f.usuarios } } })
  await prisma.campanaDirigida.deleteMany({ where: { companyId: f.empresa } })
})
after(async () => {
  globalThis.fetch = fetchReal
  await prisma.campanaDirigida.deleteMany({ where: { companyId: f.empresa } })
  await prisma.savedSegment.deleteMany({ where: { companyId: f.empresa } })
  await prisma.notificacion.deleteMany({ where: { userId: { in: f.usuarios } } })
  await prisma.cliente.deleteMany({ where: { companyId: f.empresa } })
  await prisma.user.deleteMany({ where: { id: { in: f.usuarios } } })
  await prisma.company.deleteMany({ where: { id: f.empresa } })
  await prisma.$disconnect()
})

test('activar envía el aviso a todos los que aceptaron, y solo a ellos, con enlace al negocio', async () => {
  const id = await crear()
  const est = await CampanaDirigidaService.activar(f.empresa, id)
  assert.equal(est.totalElegibles, 5)
  assert.deepEqual((await entregas(id)).map((e) => e.estado), Array(5).fill('ENVIADA'))
  const a = await avisos()
  assert.equal(a.length, 5)
  assert.ok(a.every((n) => n.href === `/cliente/empresas/camp-${sufijo}` && n.titulo === `C ${sufijo}`))
  assert.equal(await estado(id), 'ACTIVA')
})

test('el mismo lote dos veces no avisa dos veces; volver a activar el mismo día respeta el máximo por día', async () => {
  const id = await crear()
  await CampanaDirigidaService.activar(f.empresa, id)
  const { id: activacion } = await prisma.campanaAudienciaSnapshot.findFirstOrThrow({ where: { campanaId: id } })
  await Promise.all([procesarLoteCampana(id, 0, activacion), procesarLoteCampana(id, 0, activacion)])
  assert.equal((await avisos()).length, 5)
  assert.equal((await entregas(id)).length, 5)
  await assert.rejects(CampanaDirigidaService.activar(f.empresa, id), /ya está activa/)
  await CampanaDirigidaService.pausar(f.empresa, id)
  await CampanaDirigidaService.activar(f.empresa, id)
  assert.equal((await avisos()).length, 5)
})

test('otro día se puede volver a enviar, hasta el máximo por semana', async () => {
  const id = await crear()
  const otraVez = async () => {
    await CampanaDirigidaService.pausar(f.empresa, id)
    await CampanaDirigidaService.activar(f.empresa, id)
  }
  const haceDias = (n: number) => prisma.$executeRaw`UPDATE campana_entregas SET "createdAt" = "createdAt" - make_interval(days => ${n}::int) WHERE "campanaId" = ${id}`
  await CampanaDirigidaService.activar(f.empresa, id)
  await haceDias(2)
  await otraVez()
  assert.equal((await avisos()).length, 10)
  await haceDias(2)
  await otraVez()
  assert.equal((await avisos()).length, 10, 'la tercera de la semana no sale')
  await haceDias(6)
  await otraVez()
  assert.equal((await avisos()).length, 15)
})

test('correo: quien no tiene queda excluido con su motivo, lo que sale se anota y lo cortado a mitad se termina', async () => {
  const sin = await persona('sin-correo', { correo: false })
  const id = await crear({ canales: ['IN_APP', 'EMAIL'] })
  await CampanaDirigidaService.activar(f.empresa, id)
  // Sin el servicio de correo configurado no se dice «enviada».
  assert.ok((await entregas(id)).filter((e) => e.canal === 'EMAIL' && e.clienteId !== sin).every((e) => e.estado === 'FALLIDA' && e.motivoExclusion === 'CORREO_SIN_CONFIGURAR'))
  assert.equal((await entregas(id)).find((e) => e.canal === 'EMAIL' && e.clienteId === sin)?.motivoExclusion, 'SIN_CORREO')

  process.env.RESEND_API_KEY = 'prueba'
  globalThis.fetch = (async (_u: unknown, o: { body: string }) => {
    f.correos.push(JSON.parse(o.body).to)
    return new Response('{}', { status: 200 })
  }) as never
  const otra = await crear({ canales: ['EMAIL'] })
  await CampanaDirigidaService.activar(f.empresa, otra)
  assert.equal(f.correos.length, 5)
  assert.equal((await entregas(otra)).filter((e) => e.estado === 'ENVIADA').length, 5)
  // Como si el proceso se hubiera caído antes de mandar uno: el reintento manda ese y ninguno más.
  const una = (await entregas(otra)).find((e) => e.estado === 'ENVIADA')!
  await prisma.campanaEntrega.update({ where: { id: una.id }, data: { estado: 'PENDIENTE', enviadaAt: null } })
  await procesarLoteCampana(otra, 0)
  assert.equal(f.correos.length, 6)
  delete process.env.RESEND_API_KEY
  globalThis.fetch = fetchReal
  await prisma.cliente.delete({ where: { id: sin } })
})

test('programar guarda la fecha y no acepta una pasada; el cron envía la de su hora y deja quieta la vieja', async () => {
  const sinFecha = await crear()
  await assert.rejects(CampanaDirigidaService.programar(f.empresa, sinFecha), /Elige el día/)
  await assert.rejects(CampanaDirigidaService.programar(f.empresa, sinFecha, new Date(Date.now() - 1000)), /ya pasó/)
  const manana = new Date(Date.now() + 86_400_000)
  const id = await crear({ programadaEn: manana })
  await CampanaDirigidaService.programar(f.empresa, id)
  assert.equal((await prisma.campanaDirigida.findUniqueOrThrow({ where: { id } })).programadaEn?.getTime(), manana.getTime())
  await activarCampanasProgramadas()
  assert.equal(await estado(id), 'PROGRAMADA', 'todavía no es su hora')
  const mover = (dias: number) => prisma.campanaDirigida.update({ where: { id }, data: { programadaEn: new Date(Date.now() - dias * 86_400_000 - 60_000) } })
  await mover(30)
  await activarCampanasProgramadas()
  assert.equal(await estado(id), 'PROGRAMADA', 'la de hace un mes no sale sola')
  await mover(0)
  await activarCampanasProgramadas()
  assert.equal(await estado(id), 'ACTIVA')
  assert.equal((await avisos()).length, 5)
})

test('estimar cuenta y guarda sin enviar; pausar y finalizar solo desde donde toca', async () => {
  const id = await crear()
  assert.equal((await CampanaDirigidaService.estimar(f.empresa, id)).totalElegibles, 5)
  assert.equal((await CampanaDirigidaService.obtener(f.empresa, id))?.snapshots[0]?.totalElegibles, 5)
  assert.equal(await estado(id), 'BORRADOR')
  assert.equal((await avisos()).length, 0)
  await assert.rejects(CampanaDirigidaService.pausar(f.empresa, id), /Solo se pausa/)
  await assert.rejects(CampanaDirigidaService.finalizar(f.empresa, id))
  await assert.rejects(CampanaDirigidaService.activar('otra-empresa', id), /no existe/)
})
