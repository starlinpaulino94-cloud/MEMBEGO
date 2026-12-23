/**
 * SEGUIR ES UNIRSE (decisión 0.1) · contra PostgreSQL real.
 *
 * Un toque en «Seguir» deja a la persona como cliente de la empresa —con su ficha y su regalo de bienvenida— sin pedirle
 * nada. Dejar de seguir corta los avisos y no borra la ficha ni la membresía; volver a seguir no repite el regalo.
 */
import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { prisma } from '../../src/lib/prisma'
import { toggleSeguirEmpresaDirecto, toggleFavoritaEmpresaDirecto } from '../../src/modules/social/directo'

const sufijo = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
after(async () => {
  await prisma.$disconnect()
})

async function empresa(etiqueta: string, extra: { isPublished?: boolean; regalo?: boolean } = {}) {
  const c = await prisma.company.create({
    data: {
      name: `Seguir ${etiqueta} ${sufijo}`,
      slug: `seguir-${etiqueta}-${sufijo}`,
      type: 'restaurante',
      isPublished: extra.isPublished ?? true,
    },
    select: { id: true },
  })
  if (extra.regalo) {
    await prisma.campanaInvitacion.create({
      data: {
        companyId: c.id,
        slug: `regalo-${etiqueta}-${sufijo}`,
        nombre: 'Bienvenida',
        titulo: 'Bienvenida',
        descripcion: 'Regalo de bienvenida',
        metaRegistros: 1,
        beneficioInvitante: {},
        beneficioInvitado: { descripcion: 'Un postre gratis', valor: '1' },
        fechaInicio: new Date(Date.now() - 86_400_000),
        fechaFin: new Date(Date.now() + 86_400_000),
        estado: 'ACTIVA',
      },
    })
  }
  return c.id
}

async function persona(etiqueta: string, role: 'CLIENTE' | 'ADMINISTRADOR' = 'CLIENTE') {
  const supabaseId = randomUUID()
  const u = await prisma.user.create({
    data: { supabaseId, email: `${etiqueta}-${sufijo}@prueba.test`, name: `Persona ${etiqueta}`, role },
    select: { id: true },
  })
  return { userId: u.id, supabaseId }
}

const estado = async (p: { userId: string; supabaseId: string }, companyId: string) => ({
  fichas: await prisma.cliente.findMany({ where: { supabaseId: p.supabaseId, companyId }, select: { id: true, nombre: true } }),
  sigue: (await prisma.companyFollow.count({ where: { userId: p.userId, companyId } })) === 1,
  regalos: await prisma.benefitGrant.count({
    where: {
      companyId,
      subscriberId: { in: (await prisma.cliente.findMany({ where: { supabaseId: p.supabaseId }, select: { id: true } })).map((c) => c.id) },
    },
  }),
})

test('un toque en «Seguir» crea la ficha, sigue y entrega la bienvenida', async () => {
  const [ana, id] = [await persona('ana'), await empresa('toque', { regalo: true })]

  assert.deepEqual(await toggleSeguirEmpresaDirecto(ana.userId, id), { following: true })

  const e = await estado(ana, id)
  assert.equal(e.sigue, true)
  assert.equal(e.fichas.length, 1)
  assert.equal(e.fichas[0].nombre, 'Persona ana')
  assert.equal(e.regalos, 1)
})

test('dejar de seguir conserva la ficha, y volver a seguir no repite el regalo', async () => {
  const [ana, id] = [await persona('vuelve'), await empresa('vuelta', { regalo: true })]
  await toggleSeguirEmpresaDirecto(ana.userId, id)

  assert.deepEqual(await toggleSeguirEmpresaDirecto(ana.userId, id), { following: false })
  let e = await estado(ana, id)
  assert.equal(e.sigue, false)
  assert.equal(e.fichas.length, 1)

  assert.deepEqual(await toggleSeguirEmpresaDirecto(ana.userId, id), { following: true })
  e = await estado(ana, id)
  assert.equal(e.fichas.length, 1)
  assert.equal(e.regalos, 1)
})

test('marcar favorita sin seguir también une', async () => {
  const [ana, id] = [await persona('favorita'), await empresa('favorita')]

  assert.deepEqual(await toggleFavoritaEmpresaDirecto(ana.userId, id), { following: true, esFavorita: true })

  const e = await estado(ana, id)
  assert.equal(e.fichas.length, 1)
  assert.equal(e.sigue, true)
})

test('dos toques a la vez no crean dos fichas ni fallan', async () => {
  const [ana, id] = [await persona('doble'), await empresa('doble')]

  const r = await Promise.all([toggleSeguirEmpresaDirecto(ana.userId, id), toggleSeguirEmpresaDirecto(ana.userId, id)])

  assert.deepEqual(r.map((x) => x.error), [undefined, undefined])
  assert.equal((await estado(ana, id)).fichas.length, 1)
})

test('a una empresa fuera de la vitrina no se une nadie, pero sí se puede dejar de seguirla', async () => {
  const ana = await persona('oculta')
  const oculta = await empresa('oculta', { isPublished: false })

  assert.match((await toggleSeguirEmpresaDirecto(ana.userId, oculta)).error ?? '', /no disponible/i)
  assert.equal((await estado(ana, oculta)).fichas.length, 0)

  await prisma.companyFollow.create({ data: { userId: ana.userId, companyId: oculta } })
  assert.deepEqual(await toggleSeguirEmpresaDirecto(ana.userId, oculta), { following: false })
})

test('una cuenta que no es de cliente no se convierte en cliente al seguir', async () => {
  const [admin, id] = [await persona('admin', 'ADMINISTRADOR'), await empresa('admin')]

  assert.match((await toggleSeguirEmpresaDirecto(admin.userId, id)).error ?? '', /cliente/i)
  assert.equal((await estado(admin, id)).fichas.length, 0)
})
