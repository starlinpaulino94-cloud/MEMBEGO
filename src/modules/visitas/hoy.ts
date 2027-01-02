import 'server-only'
import type { Prisma } from '@prisma/client'
import { conEmpresa } from '@/lib/tenant'
import { inicioDeHoy } from '@/modules/empresas/hoy'
import { detalleDeVisita, type VisitaDeHoy } from './hoy-nucleo'

/** Tope de seguridad por clase: una jornada no llega, y sin tope una importación mal hecha tumbaría la pantalla. */
const TOPE = 500

const VISITA = {
  id: true,
  servicio: true,
  descontado: true,
  fechaVisita: true,
  revertidaAt: true,
  revertidaMotivo: true,
  revertidaPorId: true,
  cliente: { select: { nombre: true } },
  sucursal: { select: { nombre: true } },
  empleado: { select: { name: true } },
  vehiculo: { select: { placa: true } },
  membership: { select: { lavadosRestantes: true, plan: { select: { nombre: true } } } },
  transaccion: { select: { estado: true, transiciones: { where: { hacia: 'CANCELLED' }, select: { motivo: true }, take: 1 } } },
} satisfies Prisma.VisitSelect

type FilaDeVisita = Prisma.VisitGetPayload<{ select: typeof VISITA }>

function aVisita(v: FilaDeVisita): VisitaDeHoy {
  return {
    id: `v_${v.id}`,
    clase: 'membresia',
    cliente: v.cliente.nombre,
    detalle: detalleDeVisita(v.membership.plan.nombre, v.descontado, v.membership.lavadosRestantes),
    cuando: v.fechaVisita,
    estado: v.revertidaAt ? 'revertida' : v.transaccion?.estado === 'CANCELLED' ? 'anulada' : 'usado',
    sucursal: v.sucursal?.nombre ?? null,
    atendio: v.empleado?.name ?? null,
  }
}

/** Todo lo que pasó hoy por el mostrador: usos de membresía, promociones y regalos canjeados, y pedidos entregados. */
export async function visitasDeHoy(companyId: string): Promise<VisitaDeHoy[]> {
  const desde = await inicioDeHoy(companyId)
  return conEmpresa(companyId, async (tx) => {
    const visitas = await tx.visit.findMany({ where: { membership: { companyId }, fechaVisita: { gte: desde } }, orderBy: { fechaVisita: 'desc' }, take: TOPE, select: VISITA })
    const canjes = await tx.transaction.findMany({
      // Sin empleado no hubo mostrador: una transferencia de usos entre clientes también se anota como beneficio.
      where: { companyId, tipo: { in: ['PROMOTION_USE', 'BENEFIT_USE', 'REWARD_REDEMPTION', 'COUPON_USE'] }, estado: { in: ['APPLIED', 'CANCELLED', 'REVERTED'] }, visitId: null, empleadoId: { not: null }, createdAt: { gte: desde } },
      orderBy: { createdAt: 'desc' },
      take: TOPE,
      select: { id: true, estado: true, createdAt: true, snapshot: true, cliente: { select: { nombre: true } }, sucursal: { select: { nombre: true } }, empleado: { select: { name: true } } },
    })
    const pedidos = await tx.membegoOrder.findMany({
      where: { companyId, status: 'COMPLETED', completedAt: { gte: desde } },
      orderBy: { completedAt: 'desc' },
      take: TOPE,
      select: { id: true, code: true, completedAt: true, customer: { select: { nombre: true } }, location: { select: { nombre: true } } },
    })
    return [
      ...visitas.map(aVisita),
      ...canjes.map((c): VisitaDeHoy => {
        const s = (c.snapshot ?? {}) as { promocion?: string; beneficio?: string; detalle?: string; cliente?: string; sucursal?: string }
        return {
          id: `t_${c.id}`,
          clase: 'promocion',
          cliente: c.cliente?.nombre ?? s.cliente ?? 'Cliente',
          detalle: s.promocion ?? s.beneficio ?? s.detalle ?? 'Canje',
          cuando: c.createdAt,
          estado: c.estado === 'APPLIED' ? 'entregado' : c.estado === 'REVERTED' ? 'revertida' : 'anulada',
          sucursal: c.sucursal?.nombre ?? s.sucursal ?? null,
          atendio: c.empleado?.name ?? null,
        }
      }),
      ...pedidos.map((p): VisitaDeHoy => ({ id: `p_${p.id}`, clase: 'pedido', cliente: p.customer.nombre, detalle: `Pedido ${p.code}`, cuando: p.completedAt!, estado: 'entregado', sucursal: p.location.nombre, atendio: null })),
    ].sort((a, b) => b.cuando.getTime() - a.cuando.getTime())
  })
}

export interface FichaDeVisita extends VisitaDeHoy {
  visitId: string
  vehiculo: string | null
  /** Devolver el uso suma uno al saldo solo si en su día se descontó. */
  descontado: boolean
  motivo: string | null
  revirtio: string | null
}

/** Una visita de HOY de esta empresa, o nada. Las de otros días no se revierten desde aquí. */
export async function fichaDeVisita(companyId: string, visitId: string): Promise<FichaDeVisita | null> {
  const desde = await inicioDeHoy(companyId)
  return conEmpresa(companyId, async (tx) => {
    const v = await tx.visit.findFirst({ where: { id: visitId, membership: { companyId }, fechaVisita: { gte: desde } }, select: VISITA })
    if (!v) return null
    const quien = v.revertidaPorId ? await tx.user.findUnique({ where: { id: v.revertidaPorId }, select: { name: true } }) : null
    return { ...aVisita(v), visitId: v.id, vehiculo: v.vehiculo?.placa ?? null, descontado: v.descontado, motivo: v.revertidaMotivo ?? v.transaccion?.transiciones[0]?.motivo ?? null, revirtio: quien?.name ?? null }
  })
}
