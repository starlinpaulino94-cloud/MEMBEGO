import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { prisma } from '../../src/lib/prisma'
import { conEmpresa } from '../../src/lib/tenant'
import { cambiarEstadoItemEnTx, crearItemEnTx } from '../../src/modules/catalog/service'
import { crearOfertaEnTx, publicarOfertaEnTx } from '../../src/modules/deals/service'
import { heroesAutomaticosSinCache } from '../../src/modules/home/novedades-auto'
import { novedadesDeCatalogo } from '../../src/modules/catalog/publico'
import { ofertasPublicas } from '../../src/modules/deals/publico'

/**
 * La cola automática del carrusel contra PostgreSQL.
 *
 * Dos cosas: que las capacidades sigan decidiendo qué empresa se enseña, y que
 * el número de transacciones de una revalidación NO crezca con el número de
 * empresas (antes eran cuatro lecturas de la misma ficha por empresa).
 *
 * Aquí `unstable_cache` es un pasamanos (shim-next), que es lo mismo que hace
 * Next con una caché anidada dentro de otra. `npm run test:db`.
 */

process.env.NEXT_PUBLIC_SUPABASE_URL ??= 'http://127.0.0.1:9'

const sufijo = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
const HORA = 3_600_000
const empresas: string[] = []
let usuario = ''
const ctx = () => ({ actorId: usuario, ipAddress: '127.0.0.1', userAgent: 'test' })

/** Una empresa publicada con un servicio a la venta y una oferta activa sobre él. */
async function empresa(x: string, overrides: Record<string, boolean> = {}) {
  const c = await prisma.company.create({
    data: { name: `Cola ${x} ${sufijo}`, slug: `cola-${x}-${sufijo}`, type: 'carwash', isPublished: true, isActive: true, capacidades: { overrides } },
    select: { id: true },
  })
  empresas.push(c.id)
  await prisma.sucursal.create({ data: { companyId: c.id, nombre: 'Principal' } })
  const item = await conEmpresa(c.id, (tx) =>
    crearItemEnTx(tx, c.id, { name: `Servicio ${x} ${sufijo}`, type: 'SERVICE', price: 400, sku: `COLA-${x}-${sufijo}`, capabilities: { availableMarketplace: true } }, ctx()),
  )
  await conEmpresa(c.id, (tx) => cambiarEstadoItemEnTx(tx, c.id, item.id, 'ACTIVE', ctx()))
  const variante = await prisma.catalogVariant.findFirstOrThrow({ where: { catalogItemId: item.id }, select: { id: true } })
  const oferta = await conEmpresa(c.id, (tx) =>
    crearOfertaEnTx(tx, c.id, { title: `Oferta ${x} ${sufijo}`, catalogVariantId: variante.id, discountType: 'PERCENT', discountValue: 20, startsAt: new Date(Date.now() - HORA), endsAt: null, maxClaims: 10, budgetTotal: 1000 }, ctx()),
  )
  await conEmpresa(c.id, (tx) => publicarOfertaEnTx(tx, c.id, oferta.id, ctx()))
  return c.id
}

/** Cuántas transacciones abre `fn`. */
async function transacciones(fn: () => Promise<unknown>): Promise<number> {
  const real = (globalThis as unknown as { prisma: { $transaction: (...a: unknown[]) => unknown } }).prisma
  const original = real.$transaction
  let n = 0
  real.$transaction = (...args: unknown[]) => {
    n += 1
    return original.apply(real, args)
  }
  try {
    await fn()
  } finally {
    real.$transaction = original
  }
  return n
}

const f = { si: '', sinCatalogo: '', sinOfertas: '' }

before(async () => {
  const u = await prisma.user.create({ data: { supabaseId: `sb-cola-${sufijo}`, email: `cola-${sufijo}@prueba.test`, name: 'Cola', role: 'SUPERADMIN' }, select: { id: true } })
  usuario = u.id
  f.si = await empresa('si')
  f.sinCatalogo = await empresa('sin-catalogo', { CATALOGO_UNIFICADO: false })
  f.sinOfertas = await empresa('sin-ofertas', { DEALS_MARKETPLACE: false })
})

after(async () => {
  // Fuera de la vitrina: las demás pruebas comparten la base y leen «lo público».
  await prisma.company.updateMany({ where: { id: { in: empresas } }, data: { isPublished: false } })
  await prisma.$disconnect()
})

test('las capacidades siguen decidiendo qué empresa se enseña', async () => {
  const catalogo = new Set((await novedadesDeCatalogo(48)).map((n) => n.companyId))
  assert.ok(catalogo.has(f.si))
  assert.ok(catalogo.has(f.sinOfertas))
  assert.ok(!catalogo.has(f.sinCatalogo), 'una empresa con el catálogo apagado se coló en las novedades')

  const titulos = (await ofertasPublicas({ limite: 60 })).map((o) => o.title)
  assert.ok(titulos.includes(`Oferta si ${sufijo}`))
  assert.ok(!titulos.includes(`Oferta sin-catalogo ${sufijo}`), 'ofertas exige también la capacidad de catálogo')
  assert.ok(!titulos.includes(`Oferta sin-ofertas ${sufijo}`))
})

test('una revalidación abre las mismas transacciones con más empresas', async () => {
  const antes = await transacciones(() => heroesAutomaticosSinCache('app'))
  for (const x of ['d', 'e', 'f']) await empresa(x)
  const despues = await transacciones(() => heroesAutomaticosSinCache('app'))
  assert.equal(despues, antes, `con tres empresas más pasó de ${antes} a ${despues} transacciones`)
})
