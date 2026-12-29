/**
 * EMPRESA SUSPENDIDA · contra PostgreSQL real (tarjeta 5.3).
 *
 * Suspender una empresa (`isActive = false`) deja a su personal sin actuar y cierra las ventas nuevas en el momento; lo que
 * sus clientes ya tenían se conserva, y al reactivarla todo vuelve.
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { prisma } from '../../src/lib/prisma'
import { empresaSuspendida, MENSAJE_NEGOCIO_SUSPENDIDO, personalSuspendido } from '../../src/modules/empresas/suspension'
import { asegurarClienteEnEmpresa } from '../../src/modules/cliente/afiliacion'
import { solicitarMembresiaCliente } from '../../src/modules/membresia/cliente-service'
import { adquirirPromocion } from '../../src/modules/promociones/compraService'
import { autorizarEmpresa } from '../../src/modules/plataforma/api'
import type { AppRole, SessionUser } from '../../src/types'

const sufijo = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
const f = { empresa: '', plan: '', promo: '' }

const sesion = (role: AppRole, companyId: string | null, supabaseId: string = randomUUID(), email = `${supabaseId.slice(0, 8)}-${sufijo}@prueba.test`): SessionUser => ({
  supabaseId,
  email,
  metadata: { role, dbUserId: '', clienteId: null, companyId },
})

async function cuenta() {
  const supabaseId = randomUUID()
  const email = `${supabaseId.slice(0, 8)}-${sufijo}@prueba.test`
  await prisma.user.create({ data: { supabaseId, email, name: 'Ana', role: 'CLIENTE' } })
  return sesion('CLIENTE', null, supabaseId, email)
}

const activar = (isActive: boolean) => prisma.company.update({ where: { id: f.empresa }, data: { isActive } })

before(async () => {
  f.empresa = (await prisma.company.create({ data: { name: `Susp ${sufijo}`, slug: `susp-${sufijo}`, type: 'salon', isActive: true, isPublished: true }, select: { id: true } })).id
  f.plan = (await prisma.plan.create({ data: { companyId: f.empresa, nombre: `Plan ${sufijo}`, precio: 500 }, select: { id: true } })).id
  f.promo = (
    await prisma.promocion.create({
      data: { companyId: f.empresa, titulo: `Promo ${sufijo}`, descripcion: 'Prueba', activo: true, vigenciaDesde: new Date(Date.now() - 86_400_000) },
      select: { id: true },
    })
  ).id
})

after(async () => {
  await prisma.$disconnect()
})

test('el personal de una empresa suspendida no actúa; el superadmin y los clientes sí', async () => {
  const roles: AppRole[] = ['ADMINISTRADOR', 'GERENTE', 'CAJERO', 'RECEPCION', 'MARKETING', 'SUPERVISOR', 'BODEGA', 'EMPLEADO', 'VENDEDOR']
  for (const r of roles) assert.equal(await personalSuspendido(sesion(r, f.empresa)), false, r)
  await activar(false)
  for (const r of roles) assert.equal(await personalSuspendido(sesion(r, f.empresa)), true, r)
  assert.equal(await personalSuspendido(sesion('SUPERADMIN', f.empresa)), false)
  assert.equal(await personalSuspendido(sesion('CLIENTE', f.empresa)), false)
  await activar(true)
  assert.equal(await empresaSuspendida(f.empresa), false)
})

test('suspendida no se vende ni se abre ficha nueva; las fichas de antes se conservan', async () => {
  const antigua = await cuenta()
  const ficha = await asegurarClienteEnEmpresa(antigua.supabaseId, antigua.email, f.empresa)
  assert.ok('clienteId' in ficha)

  await activar(false)
  const nueva = await cuenta()
  assert.deepEqual(await asegurarClienteEnEmpresa(nueva.supabaseId, nueva.email, f.empresa), { error: MENSAJE_NEGOCIO_SUSPENDIDO })
  assert.ok('clienteId' in (await asegurarClienteEnEmpresa(antigua.supabaseId, antigua.email, f.empresa)), 'quien ya estaba sigue estando')
  for (const quien of [antigua, nueva]) {
    assert.deepEqual(await solicitarMembresiaCliente(quien, { planId: f.plan }), { error: MENSAJE_NEGOCIO_SUSPENDIDO })
    assert.deepEqual(await adquirirPromocion(quien, f.promo), { error: MENSAJE_NEGOCIO_SUSPENDIDO })
  }
  assert.equal(await prisma.membership.count({ where: { companyId: f.empresa } }), 0)
  assert.equal(await prisma.productoCompra.count({ where: { companyId: f.empresa } }), 0)

  await activar(true)
  assert.ok('success' in (await solicitarMembresiaCliente(antigua, { planId: f.plan })), 'reactivada, se vuelve a vender')
})

test('la API externa rechaza a la empresa suspendida', async () => {
  const ctx = { principal: { tipo: 'empresa', companyId: f.empresa, prefijo: 'mk_prueba' }, requestId: 'req-prueba' } as unknown as Parameters<typeof autorizarEmpresa>[0]
  assert.ok('companyId' in (await autorizarEmpresa(ctx, f.empresa)))
  await activar(false)
  assert.ok('fallo' in (await autorizarEmpresa(ctx, f.empresa)))
  await activar(true)
})
