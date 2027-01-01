import 'server-only'
import { conEmpresa } from '@/lib/tenant'
import { dentroDeDias } from '@/modules/admin/filtrosComunes'
import { precioDelPlan, TARIFAS_DEL_PLAN, VEHICULOS_PROTEGIDOS } from '@/modules/membresia/precio'
import { membresiaVigente } from '@/modules/membresia/vigencia'
import { DIAS_POR_VENCER } from './nucleo'

export type PlanDelPanel = Awaited<ReturnType<typeof getPlanesDelPanel>>['planes'][number]

/** Los planes con sus miembros de hoy y lo que pagan, y quién vence esta semana. */
export async function getPlanesDelPanel(companyId: string, conNombres: boolean, ahora = new Date()) {
  return conEmpresa(companyId, async (tx) => {
    const planes = await tx.plan.findMany({
      where: { companyId },
      orderBy: [{ activo: 'desc' }, { orden: 'asc' }, { precio: 'asc' }],
      include: { preciosPorCategoria: TARIFAS_DEL_PLAN, _count: { select: { memberships: true, membershipsSolicitadas: true } } },
    })
    const vigentes = await tx.membership.findMany({ where: { companyId, ...membresiaVigente(ahora) }, select: { planId: true, vehiculos: VEHICULOS_PROTEGIDOS } })
    const vencen = conNombres
      ? await tx.membership.findMany({
          where: { companyId, AND: [membresiaVigente(ahora), { fechaVencimiento: { gte: ahora, lte: dentroDeDias(DIAS_POR_VENCER, ahora) } }] },
          orderBy: { fechaVencimiento: 'asc' },
          take: 5,
          select: { id: true, fechaVencimiento: true, plan: { select: { nombre: true } }, cliente: { select: { id: true, nombre: true, telefono: true, email: true } } },
        })
      : []
    const porPlan = new Map(planes.map((p) => [p.id, { plan: p, miembros: 0, pagan: 0 }]))
    for (const m of vigentes) {
      const fila = porPlan.get(m.planId)
      if (!fila) continue
      fila.miembros++
      // Cada uno paga la tarifa de SU vehículo, no el precio de lista.
      fila.pagan += precioDelPlan(fila.plan, m.vehiculos)
    }
    return {
      planes: planes.map((p) => ({
        id: p.id,
        nombre: p.nombre,
        descripcion: p.descripcion,
        beneficios: p.beneficios,
        precio: Number(p.precio),
        vigenciaDias: p.vigenciaDias,
        esIlimitado: p.esIlimitado,
        incluye: p.lavadosIncluidos,
        activo: p.activo,
        miembros: porPlan.get(p.id)!.miembros,
        pagan: porPlan.get(p.id)!.pagan,
        /** Con una sola membresía, aunque sea vieja, no se borra: se pausa. */
        sePuedeEliminar: p._count.memberships === 0 && p._count.membershipsSolicitadas === 0,
      })),
      vencen,
    }
  })
}
