import 'server-only'
import { conEmpresa } from '@/lib/tenant'
import { porSemana } from './nucleo'

/** Lo que «Audiencia» añade a las cifras de siempre: clientes en total, seguidores por semana y cuántas veces se obtuvo cada promoción. */
export async function getExtrasDeAudiencia(companyId: string, promociones: readonly string[], ahora = new Date()) {
  return conEmpresa(companyId, async (tx) => {
    const desde = new Date(ahora.getTime() - 8 * 7 * 86_400_000)
    const nuevos = await tx.companyFollow.findMany({ where: { companyId, createdAt: { gte: desde } }, select: { createdAt: true } })
    const obtenidas = promociones.length
      ? await tx.productoCompra.groupBy({ by: ['promocionId'], where: { companyId, promocionId: { in: [...promociones] }, estado: { in: ['ACTIVA', 'CONSUMIDA', 'EXPIRADA'] } }, _count: { _all: true } })
      : []
    return { semanas: porSemana(nuevos.map((n) => n.createdAt), ahora), obtenidas: new Map(obtenidas.map((o) => [o.promocionId, o._count._all])) }
  })
}
