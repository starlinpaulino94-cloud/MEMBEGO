/**
 * LA PÁGINA DE CADA NEGOCIO · contra PostgreSQL real (Fase 3 · tarjeta 3.2).
 *
 * El candado cuenta solo lo que un negocio reserva a sus clientes; el estado es el de la persona que mira; y quien seguía
 * un negocio sin ser cliente puede unirse sin dejar de seguirlo.
 */
import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { prisma } from '../../src/lib/prisma'
import { contarOfertasReservadas } from '../../src/modules/social/queries'
import { getEstadoEnNegocio } from '../../src/modules/social/mis-negocios'
import { unirseASeguidaDirecto } from '../../src/modules/social/directo'
import { adquirirPromocion } from '../../src/modules/promociones/compraService'

const sufijo = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
const DIA = 86_400_000
after(async () => {
  await prisma.$disconnect()
})

async function empresa(etiqueta: string) {
  const c = await prisma.company.create({
    data: { name: `PE ${etiqueta} ${sufijo}`, slug: `pe-${etiqueta}-${sufijo}`, type: 'restaurante', isPublished: true },
    select: { id: true },
  })
  return c.id
}

async function persona(etiqueta: string) {
  const supabaseId = randomUUID()
  const u = await prisma.user.create({
    data: { supabaseId, email: `${etiqueta}-${sufijo}@prueba.test`, name: etiqueta, role: 'CLIENTE' },
    select: { id: true },
  })
  return { userId: u.id, supabaseId }
}

test('el candado cuenta las ofertas reservadas y vigentes, nada más', async () => {
  const id = await empresa('candado')
  const promo = (visibilidad: string, hasta = 30) =>
    prisma.promocion.create({
      data: {
        companyId: id,
        titulo: `${visibilidad} ${hasta}`,
        descripcion: 'x',
        visibilidad,
        vigenciaDesde: new Date(Date.now() - 2 * DIA),
        vigenciaHasta: new Date(Date.now() + hasta * DIA),
      },
    })
  assert.equal(await contarOfertasReservadas(id), 0)
  await promo('privada')
  await promo('privada', -1) // vencida
  await promo('publica') // ya la ve cualquiera
  await promo('desbloqueo') // unirse no la abre
  assert.equal(await contarOfertasReservadas(id), 1)
})

test('el estado es el de quien mira, y sin relación no hay estado', async () => {
  const id = await empresa('estado')
  const [ana, otra] = [await persona('ana'), await persona('otra')]
  const plan = await prisma.plan.create({ data: { companyId: id, nombre: 'Plan Mesa', precio: 900, vigenciaDias: 30, lavadosIncluidos: 4 } })
  const ficha = await prisma.cliente.create({ data: { companyId: id, supabaseId: otra.supabaseId, nombre: 'x', email: `otra-${sufijo}@prueba.test` } })
  await prisma.membership.create({
    data: { companyId: id, clienteId: ficha.id, planId: plan.id, estado: 'ACTIVA', fechaInicio: new Date(), fechaVencimiento: new Date(Date.now() + DIA * 20), lavadosRestantes: 2 },
  })
  const de = (p: { supabaseId: string }, sigo: boolean, esCliente: boolean) =>
    getEstadoEnNegocio({ supabaseId: p.supabaseId, companyId: id, sigo, esCliente })

  assert.equal(await de(ana, false, false), null)
  assert.match((await de(ana, true, false))!.texto, /^La sigues · planes desde /)
  assert.equal((await de(otra, false, true))!.texto, 'Plan Mesa activo · te quedan 2 usos')
})

test('quien ya la seguía sin ser cliente se une y la sigue siguiendo', async () => {
  const id = await empresa('antigua')
  const ana = await persona('antigua')
  await prisma.companyFollow.create({ data: { userId: ana.userId, companyId: id } })

  assert.deepEqual(await unirseASeguidaDirecto(ana.userId, id), { following: true })
  assert.equal(await prisma.cliente.count({ where: { supabaseId: ana.supabaseId, companyId: id } }), 1)
  assert.equal(await prisma.companyFollow.count({ where: { userId: ana.userId, companyId: id } }), 1)
})

test('una promoción privada la obtiene quien sigue el negocio, sin membresía; nadie más', async () => {
  const id = await empresa('privada')
  const [ana, otra] = [await persona('sigue'), await persona('no-sigue')]
  const promo = await prisma.promocion.create({
    data: {
      companyId: id,
      titulo: 'Solo seguidores',
      descripcion: 'x',
      visibilidad: 'privada',
      esComprable: true,
      // De pago: se queda en «pendiente de pago», sin pasar por la activación (que necesita una petición web).
      precio: 500,
      vigenciaDesde: new Date(Date.now() - DIA),
      vigenciaHasta: new Date(Date.now() + 30 * DIA),
    },
  })
  const sesion = (p: { userId: string; supabaseId: string }, correo: string) => ({
    supabaseId: p.supabaseId,
    email: `${correo}-${sufijo}@prueba.test`,
    metadata: { role: 'CLIENTE' as const, dbUserId: p.userId },
  })

  assert.deepEqual(await adquirirPromocion(sesion(otra, 'no-sigue'), promo.id), {
    error: 'Sigue a este negocio para obtener esta promoción.',
  })
  assert.equal(await prisma.cliente.count({ where: { supabaseId: otra.supabaseId, companyId: id } }), 0)

  await unirseASeguidaDirecto(ana.userId, id)
  const alta = await adquirirPromocion(sesion(ana, 'sigue'), promo.id)
  assert.equal('error' in alta ? alta.error : null, null)
  assert.equal(await prisma.productoCompra.count({ where: { promocionId: promo.id, cliente: { supabaseId: ana.supabaseId } } }), 1)
})
