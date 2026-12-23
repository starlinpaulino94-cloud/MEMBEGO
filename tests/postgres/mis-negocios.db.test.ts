/**
 * «MIS NEGOCIOS» Y EL CONTEO DE PROMOCIONES · contra PostgreSQL real.
 *
 * Cada fila dice lo de ESTA persona: su membresía y las ofertas que ella puede ver. La membresía y las privadas de
 * otra persona no aparecen. Y las tarjetas de la vitrina cuentan las promociones vigentes (la columna nunca se llenó).
 */
import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { prisma } from '../../src/lib/prisma'
import { getMisNegocios } from '../../src/modules/social/mis-negocios'
import { getCompanyPublic, getCompanyStats } from '../../src/modules/marketplace/queries'

const sufijo = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
const DIA = 86_400_000
after(async () => {
  await prisma.$disconnect()
})

async function empresa(etiqueta: string) {
  const slug = `mn-${etiqueta}-${sufijo}`
  const c = await prisma.company.create({
    data: { name: `MN ${etiqueta} ${sufijo}`, slug, type: 'restaurante', isPublished: true },
    select: { id: true },
  })
  await prisma.plan.create({ data: { companyId: c.id, nombre: 'Plan Mesa', precio: 900, vigenciaDias: 30, lavadosIncluidos: 4 } })
  const promo = (visibilidad: string, dias = 30) =>
    prisma.promocion.create({
      data: {
        companyId: c.id,
        titulo: `Promo ${visibilidad} ${dias}`,
        descripcion: 'x',
        visibilidad,
        vigenciaDesde: new Date(Date.now() - 2 * DIA),
        vigenciaHasta: new Date(Date.now() + dias * DIA),
      },
    })
  await promo('publica')
  await promo('publica', -1) // vencida: no cuenta en ningún sitio
  await promo('privada')
  await promo('desbloqueo')
  return { id: c.id, slug }
}

async function persona(etiqueta: string) {
  const supabaseId = randomUUID()
  const u = await prisma.user.create({
    data: { supabaseId, email: `${etiqueta}-${sufijo}@prueba.test`, name: etiqueta, role: 'CLIENTE' },
    select: { id: true },
  })
  return { userId: u.id, supabaseId, email: `${etiqueta}-${sufijo}@prueba.test` }
}

async function fichaConMembresia(p: Awaited<ReturnType<typeof persona>>, companyId: string, usos: number) {
  const ficha = await prisma.cliente.create({ data: { companyId, supabaseId: p.supabaseId, nombre: 'x', email: p.email } })
  const plan = await prisma.plan.findFirstOrThrow({ where: { companyId } })
  await prisma.membership.create({
    data: {
      companyId,
      clienteId: ficha.id,
      planId: plan.id,
      estado: 'ACTIVA',
      fechaInicio: new Date(),
      fechaVencimiento: new Date(Date.now() + 20 * DIA),
      lavadosRestantes: usos,
    },
  })
}

test('cada fila habla de la persona que mira, no de otra', async () => {
  const [mia, sola] = [await empresa('mia'), await empresa('sola')]
  const [ana, otra] = [await persona('ana'), await persona('otra')]
  await fichaConMembresia(ana, mia.id, 3)
  // Otra persona tiene membresía en el negocio que Ana solo sigue.
  await fichaConMembresia(otra, sola.id, 9)
  await prisma.companyFollow.create({ data: { userId: ana.userId, companyId: sola.id } })

  const filas = new Map((await getMisNegocios(ana.userId)).map((n) => [n.company.id, n]))
  assert.equal(filas.size, 2)

  const conMembresia = filas.get(mia.id)!
  assert.equal(conMembresia.estado.texto, 'Plan Mesa activo · te quedan 3 usos')
  assert.equal(conMembresia.ofertasParaMi, 2, 'pública y privada; ni la vencida ni la de desbloqueo')

  const soloSigue = filas.get(sola.id)!
  assert.match(soloSigue.estado.texto, /^La sigues · planes desde /)
  assert.equal(soloSigue.estado.activa, false, 'La membresía de otra persona no es suya.')
  assert.equal(soloSigue.ofertasParaMi, 1, 'sin ficha, solo lo público')
})

test('las tarjetas de la vitrina cuentan las promociones públicas vigentes', async () => {
  const e = await empresa('conteo')
  assert.equal((await getCompanyPublic(e.slug))?.activePromotionsCount, 1)
  assert.equal((await getCompanyStats(e.slug))?.activePromotions, 1)
})
