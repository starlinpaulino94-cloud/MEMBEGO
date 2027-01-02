import 'server-only'
import { conEmpresa } from '@/lib/tenant'

/** Los premios «por cantidad de referidos»: las reglas de antes, que se siguen entregando y se administran aquí. */
export const getPremiosPorCantidad = async (companyId: string) => {
  const filas = await conEmpresa(companyId, (tx) => tx.reglaRecompensa.findMany({ where: { companyId }, orderBy: { valorCondicion: 'asc' }, select: { id: true, nombre: true, valorCondicion: true, tipoRecompensa: true, valorRecompensa: true, activo: true } }))
  return filas.map((r) => ({ ...r, valorRecompensa: Number(r.valorRecompensa) }))
}
export type PremioPorCantidad = Awaited<ReturnType<typeof getPremiosPorCantidad>>[number]

/** La ruleta desde `desde`: cuántas veces la giraron, cuántos premios dio y cuántos de esos ya se usaron. */
export const getRuletaDesde = (companyId: string, desde: Date) =>
  conEmpresa(companyId, async (tx) => {
    const [tiradas, ganadas] = await Promise.all([
      tx.ruletaJugada.count({ where: { companyId, createdAt: { gte: desde } } }),
      tx.ruletaJugada.findMany({ where: { companyId, createdAt: { gte: desde }, gano: true }, select: { productoCompraId: true } }),
    ])
    const ids = ganadas.flatMap((g) => (g.productoCompraId ? [g.productoCompraId] : []))
    const compras = ids.length ? await tx.productoCompra.findMany({ where: { companyId, id: { in: ids }, fechaActivacion: { not: null } }, select: { usosIncluidos: true, usosRestantes: true } }) : []
    const canjeados = compras.filter((c) => c.usosRestantes < c.usosIncluidos)
    return { tiradas, entregados: ganadas.length, canjeados: canjeados.length }
  })
