/**
 * AVISO DE VENCIMIENTO POR CORREO (tarjeta 8.4) · contra PostgreSQL real, con el proveedor de correo simulado.
 *
 * Sale una vez por cada aviso nuevo, a la dirección de la ficha, y un fallo del proveedor no tumba el proceso.
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { prisma } from '../../src/lib/prisma'
import { ejecutarAutomatizacionesEmpresa } from '../../src/modules/admin/automatizaciones'

const sufijo = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
const enviados: { to: string; subject: string; html: string }[] = []
let respuesta = 200
const fetchReal = globalThis.fetch
let empresa = ''
let plan = ''

async function socio(nombre: string) {
  const supabaseId = randomUUID()
  const email = `${supabaseId.slice(0, 8)}-${sufijo}@prueba.test`
  await prisma.user.create({ data: { supabaseId, email, name: nombre, role: 'CLIENTE' } })
  const c = await prisma.cliente.create({ data: { companyId: empresa, supabaseId, nombre, email }, select: { id: true } })
  await prisma.membership.create({
    data: { companyId: empresa, clienteId: c.id, planId: plan, estado: 'ACTIVA', fechaVencimiento: new Date(Date.now() + 3 * 86_400_000) },
  })
  return email
}

before(async () => {
  process.env.RESEND_API_KEY = 'clave-de-prueba'
  delete process.env.QSTASH_TOKEN
  globalThis.fetch = (async (url: unknown, init?: { body?: unknown }) => {
    assert.equal(String(url), 'https://api.resend.com/emails')
    enviados.push(JSON.parse(String(init?.body)))
    return new Response('{}', { status: respuesta })
  }) as typeof fetch
  empresa = (await prisma.company.create({ data: { name: `Correo ${sufijo}`, slug: `correo-${sufijo}`, type: 'salon', isActive: true }, select: { id: true } })).id
  plan = (await prisma.plan.create({ data: { companyId: empresa, nombre: 'Básico', precio: 500 }, select: { id: true } })).id
})

after(async () => {
  globalThis.fetch = fetchReal
  delete process.env.RESEND_API_KEY
  await prisma.$disconnect()
})

test('el aviso por vencer sale también por correo, una sola vez', async () => {
  const email = await socio('Ana Prueba')
  assert.equal((await ejecutarAutomatizacionesEmpresa(empresa)).porVencer, 1)
  assert.equal(enviados.length, 1)
  assert.equal(enviados[0]!.to, email)
  assert.match(enviados[0]!.subject, new RegExp(`Tu membresía en Correo ${sufijo} vence el `))
  assert.match(enviados[0]!.html, /\/cliente\/pagos\?auto=vence-/)

  assert.equal((await ejecutarAutomatizacionesEmpresa(empresa)).porVencer, 0)
  assert.equal(enviados.length, 1)
})

test('si el proveedor falla, el aviso de la app queda y el proceso termina', async () => {
  respuesta = 500
  await socio('Berto Prueba')
  assert.equal((await ejecutarAutomatizacionesEmpresa(empresa)).porVencer, 1)
  assert.equal(enviados.length, 2)
})
