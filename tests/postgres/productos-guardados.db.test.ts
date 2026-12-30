/**
 * EL CORAZÓN Y «GUARDADOS» (rediseño, entrega 4.1), con DOS cuentas contra la base de verdad.
 *
 * Cada prueba falla si vuelve el defecto que cierra:
 *   1 · una persona ve, quita o cambia lo que guardó otra;
 *   2 · tocar dos veces crea dos filas o deja el corazón al revés;
 *   3 · se guarda algo que no existe, está en borrador o es de un negocio oculto;
 *   4 · lo que dejó de publicarse sigue saliendo en la lista;
 *   5 · las políticas de la tabla (rol `membego_app` y API pública de Supabase) dejan pasar lo ajeno.
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { prisma } from '../../src/lib/prisma'
import { estaGuardado, misGuardados, ponerGuardado } from '../../src/modules/descubrir/guardados'

const s = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
let ana = ''
let beto = ''
let empresa = ''
let cera = ''
let lavado = ''
let borrador = ''
let oculto = ''
let tour = ''
let promo = ''

async function negocio(nombre: string, isPublished: boolean) {
  return (
    await prisma.company.create({
      data: { name: `${nombre} ${s}`, slug: `${nombre.toLowerCase()}-${s}`, type: 'retail', isPublished, isActive: true, esDemo: false, capacidades: { overrides: { CATALOGO_UNIFICADO: true } } },
      select: { id: true },
    })
  ).id
}
async function articulo(companyId: string, nombre: string, status: 'ACTIVE' | 'DRAFT', type: 'PHYSICAL_PRODUCT' | 'SERVICE' = 'PHYSICAL_PRODUCT') {
  return (
    await prisma.catalogItem.create({
      data: {
        companyId,
        name: nombre,
        slug: `${nombre.toLowerCase()}-${s}`,
        type,
        status,
        capabilities: { availableMarketplace: true },
        publishedAt: status === 'ACTIVE' ? new Date() : null,
        variants: { create: { name: nombre, sku: `${nombre}-${s}`, price: '450.00', status: 'ACTIVE', isDefault: true } },
      },
      select: { id: true },
    })
  ).id
}
const persona = async (n: string) =>
  (await prisma.user.create({ data: { supabaseId: `sb-${n}-${s}`, email: `${n}-${s}@prueba.test`, name: n, role: 'CLIENTE' }, select: { id: true } })).id
const ids = async (u: string) => (await misGuardados(u)).map((p) => p.id)

before(async () => {
  ;[ana, beto] = [await persona('ana'), await persona('beto')]
  empresa = await negocio('Tienda', true)
  const escondida = await negocio('Escondida', false)
  cera = await articulo(empresa, 'Cera', 'ACTIVE')
  lavado = await articulo(empresa, 'Lavado', 'ACTIVE', 'SERVICE')
  borrador = await articulo(empresa, 'Borrador', 'DRAFT')
  oculto = await articulo(escondida, 'Oculto', 'ACTIVE')
  tour = (
    await prisma.excursion.create({
      data: { companyId: empresa, nombre: 'Tour', slug: `tour-${s}`, estado: 'ACTIVA', variantes: { create: { companyId: empresa, nombre: 'General', precioAdulto: '3800.00' } } },
      select: { id: true },
    })
  ).id
  promo = (await prisma.promocion.create({ data: { companyId: empresa, titulo: 'Combo', descripcion: 'Combo de prueba', activo: true, visibilidad: 'publica' }, select: { id: true } })).id
})

test('CADA QUIEN LO SUYO: lo que guarda Ana no le sale a Beto, y Beto no puede quitárselo', async () => {
  assert.equal(await ponerGuardado(ana, 'producto', cera, true), true)
  assert.equal(await estaGuardado(ana, 'producto', cera), true)
  assert.equal(await estaGuardado(beto, 'producto', cera), false)
  assert.deepEqual(await ids(beto), [])
  await ponerGuardado(beto, 'producto', cera, false)
  assert.equal(await estaGuardado(ana, 'producto', cera), true, 'Beto quitó lo de Ana')
})

test('TOCAR DOS VECES a la vez deja una sola fila, y quitar dos veces no falla', async () => {
  await Promise.all([1, 2, 3].map(() => ponerGuardado(ana, 'producto', cera, true)))
  assert.equal(await prisma.productoGuardado.count({ where: { userId: ana, catalogItemId: cera } }), 1)
  await ponerGuardado(beto, 'producto', cera, true)
  await ponerGuardado(beto, 'producto', cera, false)
  await ponerGuardado(beto, 'producto', cera, false)
  assert.equal(await prisma.productoGuardado.count({ where: { userId: beto } }), 0)
})

test('SOLO SE GUARDA LO PÚBLICO: ni un borrador, ni lo de un negocio oculto, ni algo inventado', async () => {
  for (const id of [borrador, oculto, 'no-existe']) assert.equal(await ponerGuardado(beto, 'producto', id, true), false, id)
  assert.equal(await ponerGuardado(beto, 'excursion', cera, true), false, 'un producto no es una excursión')
  assert.equal(await prisma.productoGuardado.count({ where: { userId: beto } }), 0)
})

test('LA LISTA junta productos, servicios, excursiones y promociones: lo último primero, con su precio', async () => {
  await ponerGuardado(ana, 'producto', lavado, true)
  await ponerGuardado(ana, 'excursion', tour, true)
  await prisma.promocionGuardada.create({ data: { userId: ana, promocionId: promo, createdAt: new Date(Date.now() + 1000) } })
  const lista = await misGuardados(ana)
  assert.deepEqual(lista.map((p) => p.id), [promo, tour, lavado, cera])
  assert.equal(lista[1].precio, 'RD$3,800')
  assert.equal(lista[3].precio, 'RD$450')
  assert.match(lista[1].href, /\/cliente\/.*excursiones\/tour-/)
})

test('LO QUE SE DESPUBLICA no sale, y vuelve si el negocio lo publica otra vez', async () => {
  await prisma.catalogItem.update({ where: { id: cera }, data: { status: 'DRAFT' } })
  await prisma.excursion.update({ where: { id: tour }, data: { estado: 'PAUSADA' } })
  assert.deepEqual(await ids(ana), [promo, lavado])
  await prisma.company.update({ where: { id: empresa }, data: { isActive: false } })
  assert.ok(!(await ids(ana)).includes(lavado), 'un negocio suspendido no se enseña')
  await prisma.company.update({ where: { id: empresa }, data: { isActive: true } })
  await prisma.catalogItem.update({ where: { id: cera }, data: { status: 'ACTIVE' } })
  assert.deepEqual(await ids(ana), [promo, lavado, cera])
})

test('LA BASE no acepta una fila vacía ni una con dos cosas, y borrar la cuenta borra lo suyo', async () => {
  await assert.rejects(prisma.productoGuardado.create({ data: { userId: beto } }))
  await assert.rejects(prisma.productoGuardado.create({ data: { userId: beto, catalogItemId: cera, excursionId: tour } }))
  const caro = await persona('caro')
  await ponerGuardado(caro, 'producto', cera, true)
  await prisma.user.delete({ where: { id: caro } })
  assert.equal(await prisma.productoGuardado.count({ where: { userId: caro } }), 0)
})

// Hace de clave pública de Supabase. No se llama `anon`: los roles son de todo el servidor, no de esta base, y el paso de
// CI que viene después crea el suyo. Con nombre propio y borrado al terminar, esta prueba no deja nada atrás.
const PUBLICO = `publico_${s}`
after(async () => {
  const [hay] = await prisma.$queryRaw<{ n: bigint }[]>`SELECT count(*) AS n FROM pg_roles WHERE rolname = ${PUBLICO}`
  if (!Number(hay.n)) return
  await prisma.$executeRawUnsafe(`DROP OWNED BY ${PUBLICO}`)
  await prisma.$executeRawUnsafe(`DROP ROLE ${PUBLICO}`)
})

test('LAS POLÍTICAS: con el rol de la aplicación, cada cuenta solo lee, escribe y borra sus filas; la API pública, ninguna', async () => {
  for (const rol of ['membego_app', PUBLICO])
    await prisma.$executeRawUnsafe(`DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${rol}') THEN CREATE ROLE ${rol} NOLOGIN NOBYPASSRLS; END IF; END $$`)
  await prisma.$executeRawUnsafe(`GRANT USAGE ON SCHEMA public TO membego_app, ${PUBLICO}`)
  await prisma.$executeRawUnsafe('GRANT SELECT, INSERT, UPDATE, DELETE ON "productos_guardados" TO membego_app')
  // Peor caso: aunque la clave pública tuviera permiso de lectura sobre la tabla, sin política no ve ninguna fila.
  await prisma.$executeRawUnsafe(`GRANT SELECT ON "productos_guardados" TO ${PUBLICO}`)
  const politicas = readFileSync(join(__dirname, '../../prisma/migrations_manual/2026-12-rls-guardados.sql'), 'utf8').replace(/^--.*$/gm, '')
  for (const sql of politicas.split(';').map((x) => x.trim()).filter(Boolean)) await prisma.$executeRawUnsafe(sql)

  await ponerGuardado(beto, 'producto', lavado, true)
  const como = async <T,>(rol: string, usuario: string | null, fn: (q: (sql: string) => Promise<{ userId: string }[]>) => Promise<T>): Promise<T> => {
    const FIN = Symbol('deshacer')
    let r!: T
    await prisma
      .$transaction(async (tx) => {
        await tx.$executeRawUnsafe(`SET LOCAL ROLE ${rol}`)
        if (usuario) await tx.$queryRaw`SELECT set_config('app.user_id', ${usuario}, true)`
        r = await fn((sql) => tx.$queryRawUnsafe(sql))
        throw FIN
      })
      .catch((e) => {
        if (e !== FIN) throw e
      })
    return r
  }
  const todas = 'SELECT "userId" FROM "productos_guardados"'
  for (const [yo, cuantas] of [[ana, 3], [beto, 1]] as const) {
    const filas = await como('membego_app', yo, (q) => q(todas))
    assert.equal(filas.length, cuantas)
    assert.ok(filas.every((f) => f.userId === yo))
  }
  assert.equal((await como('membego_app', null, (q) => q(todas))).length, 0, 'sin persona no se ve nada')
  assert.equal((await como(PUBLICO, ana, (q) => q(todas))).length, 0, 'la API pública no ve nada')
  assert.equal((await como('membego_app', beto, (q) => q(`DELETE FROM "productos_guardados" WHERE "userId" = '${ana}' RETURNING "userId"`))).length, 0)
  await assert.rejects(
    como('membego_app', beto, (q) => q(`INSERT INTO "productos_guardados" ("id", "userId", "catalogItemId") VALUES ('intruso-${s}', '${ana}', '${borrador}') RETURNING "userId"`)),
    /row-level security/
  )
})
