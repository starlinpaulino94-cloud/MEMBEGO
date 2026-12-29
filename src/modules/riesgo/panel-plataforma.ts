import 'server-only'

import { Prisma } from '@prisma/client'
import { sinEmpresa } from '@/lib/tenant'
import { TZ_PLATAFORMA } from '@/lib/format'
import { membresiaVigente } from '@/modules/membresia/vigencia'
import { ultimosMeses, whereSinRenovar } from '@/modules/riesgo/panel-mensual'

/**
 * El panel mensual de todos los negocios, para el superadmin (tarjeta 8.1), con los tres números que deciden cuándo se abre la
 * tienda completa (0.8): negocios activos y publicados, productos publicados y pedidos completados por semana.
 * Las empresas de práctica no cuentan.
 */

export interface FilaNegocio {
  id: string
  nombre: string
  /** Activo y publicado: lo que cuenta para el umbral. */
  publicado: boolean
  activas: number
  porVencer7: number
  sinRenovar: number
  renovacionesMes: number
  visitasMes: number
  productos: number
  pedidos7: number
}

export interface PanelPlataforma {
  negociosPublicados: number
  productosPublicados: number
  /** Cuatro semanas, de la más antigua a la actual (ventanas de 7 días que terminan ahora). */
  pedidosPorSemana: number[]
  negocios: FilaNegocio[]
}

export async function getPanelPlataforma(ahora: Date = new Date()): Promise<PanelPlataforma> {
  const dia = 86_400_000
  const mesActual = ultimosMeses(ahora, TZ_PLATAFORMA, 1)[0]!
  const desdeSemanas = new Date(ahora.getTime() - 28 * dia)

  return sinEmpresa('superadmin: panel de retención y tamaño de la plataforma', async (tx) => {
    const [empresas, activas, porVencer, productos, pedidos, sinRenovar, renovaciones, visitas] = await Promise.all([
      tx.company.findMany({
        where: { esDemo: false },
        select: { id: true, name: true, isActive: true, isPublished: true },
        orderBy: { name: 'asc' },
      }),
      tx.membership.groupBy({ by: ['companyId'], where: membresiaVigente(ahora), _count: { _all: true } }),
      tx.membership.groupBy({
        by: ['companyId'],
        where: { estado: 'ACTIVA', fechaVencimiento: { gte: ahora, lte: new Date(ahora.getTime() + 7 * dia) } },
        _count: { _all: true },
      }),
      tx.catalogItem.groupBy({ by: ['companyId'], where: { status: 'ACTIVE' }, _count: { _all: true } }),
      tx.$queryRaw<{ companyId: string; semana: number; total: number }[]>(Prisma.sql`
        SELECT "companyId",
               LEAST(3, FLOOR(EXTRACT(EPOCH FROM (${ahora}::timestamp - "completedAt")) / 604800))::int AS "semana",
               COUNT(*)::int AS "total"
        FROM "membego_orders"
        WHERE "status" = 'COMPLETED' AND "completedAt" >= ${desdeSemanas} AND "completedAt" <= ${ahora}
        GROUP BY 1, 2
      `),
      tx.membership.groupBy({ by: ['companyId'], where: whereSinRenovar(ahora), _count: { _all: true } }),
      tx.$queryRaw<{ companyId: string; total: number }[]>(Prisma.sql`
        SELECT "companyId", COUNT(*)::int AS "total"
        FROM "membresia_eventos"
        WHERE "tipo" = 'RENOVADA'
          AND to_char(("ocurridoEn" AT TIME ZONE 'UTC' AT TIME ZONE ${TZ_PLATAFORMA}), 'YYYY-MM') = ${mesActual}
        GROUP BY 1
      `),
      tx.$queryRaw<{ companyId: string; total: number }[]>(Prisma.sql`
        SELECT c."companyId", COUNT(*)::int AS "total"
        FROM "visits" v
        JOIN "clientes" c ON c."id" = v."clienteId"
        WHERE to_char((v."fechaVisita" AT TIME ZONE 'UTC' AT TIME ZONE ${TZ_PLATAFORMA}), 'YYYY-MM') = ${mesActual}
        GROUP BY 1
      `),
    ])

    const cuenta = (filas: { companyId: string; _count: { _all: number } }[]) => new Map(filas.map((f) => [f.companyId, f._count._all]))
    const total = (filas: { companyId: string; total: number }[]) => new Map(filas.map((f) => [f.companyId, f.total]))
    const porEmpresa = {
      activas: cuenta(activas),
      porVencer: cuenta(porVencer),
      productos: cuenta(productos),
      sinRenovar: cuenta(sinRenovar),
      renovaciones: total(renovaciones),
      visitas: total(visitas),
    }
    const reales = new Set(empresas.map((e) => e.id))
    const pedidosPorSemana = [0, 0, 0, 0]
    const pedidos7 = new Map<string, number>()
    for (const p of pedidos) {
      if (!reales.has(p.companyId)) continue
      pedidosPorSemana[3 - p.semana]! += p.total
      if (p.semana === 0) pedidos7.set(p.companyId, p.total)
    }

    const negocios: FilaNegocio[] = empresas.map((e) => ({
      id: e.id,
      nombre: e.name,
      publicado: e.isActive && e.isPublished,
      activas: porEmpresa.activas.get(e.id) ?? 0,
      porVencer7: porEmpresa.porVencer.get(e.id) ?? 0,
      sinRenovar: porEmpresa.sinRenovar.get(e.id) ?? 0,
      renovacionesMes: porEmpresa.renovaciones.get(e.id) ?? 0,
      visitasMes: porEmpresa.visitas.get(e.id) ?? 0,
      productos: porEmpresa.productos.get(e.id) ?? 0,
      pedidos7: pedidos7.get(e.id) ?? 0,
    }))
    const publicados = negocios.filter((n) => n.publicado)

    return {
      negociosPublicados: publicados.length,
      productosPublicados: publicados.reduce((s, n) => s + n.productos, 0),
      pedidosPorSemana,
      negocios: negocios.sort((a, b) => Number(b.publicado) - Number(a.publicado) || b.activas - a.activas || a.nombre.localeCompare(b.nombre)),
    }
  })
}
