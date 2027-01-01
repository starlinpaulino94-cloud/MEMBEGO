import 'server-only'
import type { Prisma } from '@prisma/client'
import type { Paginacion } from '@/lib/paginacion'
import { conEmpresa } from '@/lib/tenant'
import { whereClientes } from '@/modules/admin/clientesFiltro'
import { SELECT_CLASIFICABLE, semaforoDeFila } from '@/modules/riesgo/clasificar'
import { whereEstadoCliente } from '@/modules/riesgo/estado-where'
import type { EstadoCliente, UmbralesRetencion } from '@/modules/riesgo/semaforo'

export interface FiltrosDelDirectorio {
  q?: string
  estado?: EstadoCliente
  sinVisitas?: string
  plan?: string
  membresia?: string
  nuevos?: string
  vehiculo?: string
}

/** Lo que ha pagado cada uno, sacado de las ventas ya cobradas: la misma cuenta de Finanzas. */
const COBRADO = { estado: { in: ['APPROVED', 'APPLIED'] } } satisfies Prisma.TransactionWhereInput

/** El filtro del directorio. La exportación usa este mismo: el archivo no puede traer a otra gente que la pantalla. */
export const whereDirectorio = (companyId: string, filtros: FiltrosDelDirectorio, umbrales: UmbralesRetencion, ahora: Date): Prisma.ClienteWhereInput => ({
  AND: [
    whereClientes(companyId, { ...filtros }, ahora),
    ...(filtros.estado ? [whereEstadoCliente(filtros.estado, umbrales, ahora)] : []),
    ...(filtros.plan ? [{ memberships: { some: { planId: filtros.plan } } }] : []),
  ],
})

export async function getDirectorio(companyId: string, filtros: FiltrosDelDirectorio, umbrales: UmbralesRetencion, paginacion: Paginacion, conDinero: boolean, ahora = new Date()) {
  const where = whereDirectorio(companyId, filtros, umbrales, ahora)
  return conEmpresa(companyId, async (tx) => {
    const filas = await tx.cliente.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: paginacion.saltar,
      take: paginacion.tomar,
      select: { id: true, nombre: true, email: true, telefono: true, createdAt: true, ...SELECT_CLASIFICABLE, _count: { select: { membegoOrders: true } } },
    })
    const ids = filas.map((c) => c.id)
    const compras = conDinero && ids.length > 0 ? await tx.transaction.groupBy({ by: ['clienteId'], where: { companyId, clienteId: { in: ids }, ...COBRADO }, _sum: { monto: true } }) : []
    const gastado = new Map(compras.map((c) => [c.clienteId, Number(c._sum.monto ?? 0)]))
    return {
      filas: filas.map((c) => ({
        id: c.id,
        nombre: c.nombre,
        email: c.email,
        telefono: c.telefono,
        registrado: c.createdAt,
        ultimaVisita: c.visits[0]?.fechaVisita ?? null,
        estado: semaforoDeFila(c, umbrales, ahora).estado,
        conMembresia: semaforoDeFila(c, umbrales, ahora).estado !== 'SIN_MEMBRESIA' && c.memberships[0]?.estado === 'ACTIVA' && (c.memberships[0].fechaVencimiento == null || c.memberships[0].fechaVencimiento >= ahora),
        pedidos: c._count.membegoOrders,
        comprado: conDinero ? (gastado.get(c.id) ?? 0) : null,
      })),
      total: await tx.cliente.count({ where }),
    }
  })
}

export async function getCifrasDelDirectorio(companyId: string, umbrales: UmbralesRetencion, ahora = new Date()) {
  return conEmpresa(companyId, async (tx) => {
    const contar = (estado: EstadoCliente) => tx.cliente.count({ where: { companyId, ...whereEstadoCliente(estado, umbrales, ahora) } })
    return {
      registrados: await tx.cliente.count({ where: { companyId } }),
      activos: await contar('ACTIVO'),
      enRiesgo: await contar('EN_RIESGO'),
      dormidos: await contar('DORMIDO'),
      perdidos: await contar('PERDIDO'),
    }
  })
}

/** La ficha: lo que se ve arriba y en «Resumen». Las otras pestañas leen lo suyo solo cuando se abren. */
export async function getFichaDeCliente(companyId: string, id: string, { conPedidos, conDinero }: { conPedidos: boolean; conDinero: boolean }) {
  return conEmpresa(companyId, async (tx) => {
    const c = await tx.cliente.findFirst({
      where: { id, companyId },
      select: {
        id: true,
        nombre: true,
        email: true,
        telefono: true,
        identidadEstado: true,
        qrTokens: { where: { activo: true }, orderBy: { createdAt: 'desc' }, take: 1, select: { token: true } },
        vehiculos: { select: { id: true, marca: true, modelo: true, anio: true, color: true, placa: true } },
        memberships: { select: { id: true, estado: true, fechaVencimiento: true, lavadosRestantes: true, lavadosBonoRestantes: true, pagoConfirmado: true, plan: { select: { esIlimitado: true } }, qrTokens: { where: { activo: true }, orderBy: { createdAt: 'desc' }, take: 1, select: { token: true } } }, take: 1 },
        visits: { orderBy: { fechaVisita: 'desc' }, take: 10, select: { id: true, servicio: true, fechaVisita: true, sucursal: { select: { nombre: true } }, empleado: { select: { name: true } }, vehiculo: { select: { marca: true, modelo: true, placa: true } } } },
        notas: { orderBy: { createdAt: 'desc' }, take: 20, select: { id: true, texto: true, createdAt: true, autor: { select: { name: true } } } },
        _count: { select: { visits: true, membegoOrders: true } },
      },
    })
    if (!c) return null
    return {
      ...c,
      pedidos: conPedidos ? await tx.membegoOrder.findMany({ where: { companyId, customerId: id }, orderBy: { createdAt: 'desc' }, take: 5, select: { id: true, code: true, status: true, total: true, createdAt: true } }) : null,
      comprado: conDinero ? Number((await tx.transaction.aggregate({ where: { companyId, clienteId: id, ...COBRADO }, _sum: { monto: true } }))._sum.monto ?? 0) : null,
    }
  })
}
export type FichaDelCliente = NonNullable<Awaited<ReturnType<typeof getFichaDeCliente>>>

/** Los comprobantes de una persona, del más nuevo al más viejo. */
export async function getComprobantesDeCliente(companyId: string, clienteId: string) {
  const filas = await conEmpresa(companyId, (tx) =>
    tx.transaction.findMany({
      where: { companyId, clienteId, tipo: 'SALE' },
      orderBy: { createdAt: 'desc' },
      take: 20,
      select: { id: true, ticketNumero: true, monto: true, createdAt: true, estado: true, membership: { select: { plan: { select: { nombre: true } } } }, _count: { select: { impresiones: true } } },
    })
  )
  return filas.map((t) => ({ id: t.id, numero: t.ticketNumero, que: t.membership ? `Membresía ${t.membership.plan.nombre}` : 'Venta', monto: Number(t.monto), cuando: t.createdAt, anulado: t.estado !== 'APPLIED', impresiones: t._count.impresiones }))
}
