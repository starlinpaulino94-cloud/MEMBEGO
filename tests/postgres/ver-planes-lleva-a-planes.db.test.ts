/**
 * «VER PLANES DE X» ABRE PLANES · contra PostgreSQL real.
 *
 * El defecto que cierra: la afiliación mandaba a excursiones en cuanto la empresa tuviera una publicada, aunque el botón
 * dijera «Ver planes». Excursiones tiene su propia sección en el perfil. Se sigue yendo a ellas desde el enlace de un
 * vendedor, y cuando la empresa no vende ningún plan.
 */
import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { registerHooks } from 'node:module'
import { pathToFileURL } from 'node:url'
import path from 'node:path'
import { prisma } from '../../src/lib/prisma'

const global_ = globalThis as unknown as { __sesionDePrueba?: unknown; __cambiosDeContexto: unknown[] }
global_.__cambiosDeContexto = []
const falso = pathToFileURL(path.resolve('tests/support/elegir-plan-stub.mjs')).href
registerHooks({
  resolve(specifier, context, next) {
    if (['@/lib/auth', '@/lib/supabase/admin', 'next/navigation', 'next/headers'].includes(specifier)) {
      return { url: falso, shortCircuit: true }
    }
    return next(specifier, context)
  },
})

const sufijo = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
after(async () => {
  await prisma.$disconnect()
})

async function empresa(etiqueta: string, tiene: { plan?: boolean; excursion?: boolean }) {
  const slug = `ver-planes-${etiqueta}-${sufijo}`
  const c = await prisma.company.create({
    data: { name: `Ver planes ${etiqueta} ${sufijo}`, slug, type: 'otro', ciudad: 'Santo Domingo', isPublished: true },
    select: { id: true },
  })
  if (tiene.plan) {
    await prisma.plan.create({ data: { companyId: c.id, nombre: 'Plan', precio: 800, vigenciaDias: 30 } })
  }
  if (tiene.excursion) {
    // Solo cuentan las excursiones con salidas futuras: con un horario de todos los días.
    await prisma.excursion.create({
      data: {
        companyId: c.id,
        nombre: 'Buceo',
        slug: 'buceo',
        capacidad: 10,
        variantes: { create: { companyId: c.id, nombre: 'General', precioAdulto: 50 } },
        horarios: { create: { companyId: c.id, horaSalida: '23:59', diasSemana: [0, 1, 2, 3, 4, 5, 6, 7] } },
      },
    })
  }
  return slug
}

async function destinoAlAfiliarse(companySlug: string, enlaceSlug?: string) {
  const supabaseId = randomUUID()
  const email = `${supabaseId}@prueba.test`
  const u = await prisma.user.create({ data: { supabaseId, email, name: 'Persona', role: 'CLIENTE' } })
  global_.__sesionDePrueba = { supabaseId, email, metadata: { role: 'CLIENTE', dbUserId: u.id } }
  const { afiliarmeAEmpresa } = await import('../../src/modules/cliente/actions')
  const datos = new FormData()
  datos.set('companySlug', companySlug)
  if (enlaceSlug) datos.set('enlaceSlug', enlaceSlug)
  try {
    const estado = await afiliarmeAEmpresa({}, datos)
    assert.fail(`no redirigió: ${estado.error}`)
  } catch (e) {
    const destino = (e as { redirigeA?: string }).redirigeA
    if (!destino) throw e
    return destino
  }
}

test('con planes y excursiones, «Ver planes» abre los planes', async () => {
  const slug = await empresa('mixta', { plan: true, excursion: true })
  assert.equal(await destinoAlAfiliarse(slug), '/cliente/planes')
})

test('una empresa sin planes y con excursiones lleva a sus excursiones', async () => {
  const slug = await empresa('tours', { excursion: true })
  assert.equal(await destinoAlAfiliarse(slug), `/cliente/empresas/${slug}/excursiones`)
})

test('quien viene del enlace de un vendedor llega a las excursiones', async () => {
  const slug = await empresa('vendedor', { plan: true, excursion: true })
  assert.equal(await destinoAlAfiliarse(slug, 'luis'), `/cliente/empresas/${slug}/excursiones?e=luis`)
})

test('una empresa solo con planes lleva a planes', async () => {
  const slug = await empresa('planes', { plan: true })
  assert.equal(await destinoAlAfiliarse(slug), '/cliente/planes')
})
