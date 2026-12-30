/**
 * NADIE PAGA UNA EXCURSIÓN SIN PAGARLA · contra PostgreSQL real, llamando directo a las acciones del servidor.
 *
 * El defecto que cierra: `reservarExcursion` y `reservarCarritoAction` aceptaban `ONLINE_SIMULADO`. Con ese valor la reserva
 * nacía PAGADA, con su pago, su venta y la comisión del vendedor, sin que nadie cobrara nada. Quitar el botón no basta: las
 * dos son endpoints y cualquiera puede llamarlas con el valor que quiera. Aquí no hay pantalla de por medio.
 */
import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { registerHooks } from 'node:module'
import { pathToFileURL } from 'node:url'
import path from 'node:path'
import { prisma } from '../../src/lib/prisma'

type Sesion = { supabaseId: string; email: string; metadata: Record<string, string> }
const global_ = globalThis as unknown as { __sesionDePrueba?: Sesion; __cambiosDeContexto: unknown[] }
global_.__cambiosDeContexto = []
const falso = pathToFileURL(path.resolve('tests/support/elegir-plan-stub.mjs')).href
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === '@/lib/auth' || specifier === '@/lib/supabase/admin' || specifier === 'next/headers') return { url: falso, shortCircuit: true }
    return next(specifier, context)
  },
})

const sufijo = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
const FECHA = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
after(async () => {
  await prisma.$disconnect()
})

async function escenario(etiqueta: string) {
  const c = await prisma.company.create({
    data: { name: `Exc ${etiqueta} ${sufijo}`, slug: `exc-${etiqueta}-${sufijo}`, type: 'excursiones', ciudad: 'Punta Cana', isPublished: true },
    select: { id: true },
  })
  const e = await prisma.excursion.create({
    data: {
      companyId: c.id,
      nombre: 'Catamarán',
      slug: `catamaran-${sufijo}`,
      capacidad: 20,
      variantes: { create: { companyId: c.id, nombre: 'General', precioAdulto: 1000, precioNino: 500 } },
    },
    select: { id: true, variantes: { select: { id: true } } },
  })
  const supabaseId = randomUUID()
  const email = `${etiqueta}-${sufijo}@prueba.test`
  const u = await prisma.user.create({ data: { supabaseId, email, name: 'Cliente', role: 'CLIENTE' } })
  global_.__sesionDePrueba = { supabaseId, email, metadata: { role: 'CLIENTE', dbUserId: u.id } }
  return { companyId: c.id, excursionId: e.id, varianteId: e.variantes[0].id, supabaseId }
}
type Escenario = Awaited<ReturnType<typeof escenario>>

async function directo(e: Escenario, metodoPago?: string) {
  const { reservarExcursion } = await import('../../src/modules/excursiones/reservas/cliente-actions')
  const f = new FormData()
  for (const [k, v] of Object.entries({ companyId: e.companyId, excursionId: e.excursionId, varianteId: e.varianteId, fecha: FECHA, hora: '09:00', adultos: '2', ninos: '0' }))
    f.set(k, v)
  if (metodoPago !== undefined) f.set('metodoPago', metodoPago)
  return reservarExcursion({}, f)
}

async function carrito(e: Escenario, metodoPago?: string) {
  const { reservarCarritoAction } = await import('../../src/modules/excursiones/reservas/cliente-actions')
  const item = { excursionId: e.excursionId, varianteId: e.varianteId, fecha: FECHA, horaSalida: '09:00', adultos: 2, ninos: 0 }
  // El tipo solo admite DESTINO; quien llama desde fuera no lo respeta, y eso es lo que se prueba.
  return reservarCarritoAction([item], metodoPago as 'DESTINO')
}

async function rastro({ companyId, supabaseId }: Escenario) {
  const [reservas, pagos, ventas, comisiones, fichas] = await Promise.all([
    prisma.reservaExc.findMany({ where: { companyId }, select: { estado: true, total: true } }),
    prisma.reservaPago.count({ where: { companyId } }),
    prisma.ventaExc.count({ where: { companyId } }),
    prisma.comisionEntrada.count({ where: { companyId } }),
    prisma.cliente.count({ where: { supabaseId } }),
  ])
  return { reservas: reservas.map((r) => [r.estado, Number(r.total)]), pagos, ventas, comisiones, fichas }
}
const NADA = { reservas: [], pagos: 0, ventas: 0, comisiones: 0, fichas: 0 }
const PENDIENTE = { reservas: [['PENDIENTE', 2000]], pagos: 0, ventas: 0, comisiones: 0, fichas: 1 }

for (const [nombre, reservar] of [['reservarExcursion', directo], ['reservarCarritoAction', carrito]] as const) {
  for (const metodo of ['ONLINE_SIMULADO', 'TARJETA_SIMULADA', 'online_simulado', 'PAGADA']) {
    test(`${nombre}: mandar «${metodo}» directo al servidor se rechaza y no escribe nada`, async () => {
      const e = await escenario(`${nombre.slice(8, 12).toLowerCase()}-${metodo.toLowerCase().replace('_', '-')}-${metodo === metodo.toLowerCase() ? 'min' : 'may'}`)
      const r = await reservar(e, metodo)
      assert.match(r.error ?? '', /pago en línea no está disponible/i)
      assert.deepEqual(await rastro(e), NADA)
    })
  }

  test(`${nombre}: pagando en destino la reserva nace pendiente, sin pago, venta ni comisión`, async () => {
    const e = await escenario(`${nombre.slice(8, 12).toLowerCase()}-destino`)
    const r = await reservar(e, 'DESTINO')
    assert.equal(r.error, undefined)
    assert.deepEqual(await rastro(e), PENDIENTE)
  })

  test(`${nombre}: sin decir la forma de pago, lo mismo`, async () => {
    const e = await escenario(`${nombre.slice(8, 12).toLowerCase()}-sin`)
    const r = await reservar(e)
    assert.equal(r.error, undefined)
    assert.deepEqual(await rastro(e), PENDIENTE)
  })
}
