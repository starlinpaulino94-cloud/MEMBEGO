import { conEmpresa } from '@/lib/tenant'

/** Reglas de la empresa con los títulos de sus promociones y el embudo real. */
export async function listarReglas(companyId: string) {
  return conEmpresa(companyId, async (tx) => {
    const reglas = await tx.reglaDesbloqueo.findMany({
      where: { companyId },
      orderBy: { createdAt: 'desc' },
      include: {
        origenPromocion: { select: { titulo: true } },
        destinoPromocion: { select: { titulo: true } },
      },
    })
    if (reglas.length === 0) return []

    // Embudo: cuántos clientes hay en cada estado por regla. Cifras reales de
    // `desbloqueos_cliente`, no estimaciones.
    const grupos = await tx.desbloqueoCliente.groupBy({
      by: ['reglaId', 'estado'],
      where: { companyId, reglaId: { in: reglas.map((r) => r.id) } },
      _count: { _all: true },
    })
    const porRegla = new Map<string, Record<string, number>>()
    for (const g of grupos) {
      const m = porRegla.get(g.reglaId) ?? {}
      m[g.estado] = g._count._all
      porRegla.set(g.reglaId, m)
    }
    return reglas.map((r) => ({ ...r, embudo: porRegla.get(r.id) ?? {} }))
  })
}

/** Promociones elegibles como origen o destino (no archivadas). */
export async function promocionesParaReglas(companyId: string) {
  return conEmpresa(companyId, (tx) =>
    tx.promocion.findMany({
      where: { companyId, archivada: false },
      orderBy: [{ activo: 'desc' }, { titulo: 'asc' }],
      select: { id: true, titulo: true, activo: true },
    })
  )
}
