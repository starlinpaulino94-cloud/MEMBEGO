import 'server-only'

import { Prisma } from '@prisma/client'
import { conEmpresa } from '@/lib/tenant'
import { membresiaVigente } from '@/modules/membresia/vigencia'
import { zonaSegura } from '@/lib/zona-horaria'

/**
 * EL MES DEL NEGOCIO (tarjeta 8.1): cuántas membresías siguen vivas, cuántas se vencen, quién se fue sin renovar (con nombre y
 * teléfono, para llamarle) y cómo van renovaciones y visitas mes a mes.
 *
 * Cada persona tiene UNA membresía por negocio, y renovar reabre esa misma fila. Por eso «sin renovar» es: su fecha ya pasó,
 * sea cual sea el estado en que quedó. Las canceladas a propósito no salen.
 */

export const DIAS_SIN_RENOVAR = 90
export const MESES_DE_HISTORIA = 6
const TOPE_DE_LISTA = 100

export interface SinRenovar {
  clienteId: string
  nombre: string
  telefono: string | null
  plan: string
  vencio: Date
  /** Envió un comprobante que nadie ha revisado: antes de llamarle, mirar ese pago. */
  pagoPorRevisar: boolean
}

export interface MesDelNegocio {
  /** `AAAA-MM`, en la zona del negocio. */
  mes: string
  renovaciones: number
  visitas: number
}

export interface PanelMensual {
  activas: number
  porVencer7: number
  /** Personas cuya membresía venció en el mes en curso y no han renovado. */
  vencidasEsteMes: number
  /** Personas sin renovar en los últimos `DIAS_SIN_RENOVAR` días. La lista muestra las más recientes. */
  totalSinRenovar: number
  sinRenovar: SinRenovar[]
  meses: MesDelNegocio[]
  /** Primer mes con registro de renovaciones; antes de él el cero no significa «no hubo». */
  /** De los que siguen sin renovar, en qué mes vencieron. */
  sinRenovarPorMes: Map<string, number>
  renovacionesDesde: string | null
}

/** Las membresías que vencieron en los últimos `DIAS_SIN_RENOVAR` días y no se han renovado. Misma regla en las dos vistas. */
export function whereSinRenovar(
  ahora: Date,
  extra: Prisma.MembershipWhereInput = {},
  dias: number = DIAS_SIN_RENOVAR
): Prisma.MembershipWhereInput {
  return {
    ...extra,
    estado: { not: 'CANCELADA' },
    fechaVencimiento: { lt: ahora, gte: new Date(ahora.getTime() - dias * 86_400_000) },
  }
}

const mesEn = (fecha: Date, zona: string): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: zona, year: 'numeric', month: '2-digit' }).format(fecha).slice(0, 7)

/** Los últimos `n` meses, del más antiguo al actual, en la zona del negocio. */
export function ultimosMeses(ahora: Date, zona: string, n = MESES_DE_HISTORIA): string[] {
  const [anio, mes] = mesEn(ahora, zona).split('-').map(Number)
  return Array.from({ length: n }, (_, i) => new Date(Date.UTC(anio!, mes! - 1 - (n - 1 - i), 1)).toISOString().slice(0, 7))
}

export async function getPanelMensual(companyId: string, zonaHoraria: string | null, ahora: Date = new Date()): Promise<PanelMensual> {
  const zona = zonaSegura(zonaHoraria)
  const meses = ultimosMeses(ahora, zona)
  // Holgado a propósito: quien decide a qué mes pertenece cada fila es la zona del negocio, no este corte.
  const desdeHistoria = new Date(`${meses[0]}-01T00:00:00Z`)
  desdeHistoria.setUTCDate(desdeHistoria.getUTCDate() - 2)

  return conEmpresa(companyId, async (tx) => {
    const [activas, porVencer7, vencidas, renovaciones, visitas, primera] = await Promise.all([
      tx.membership.count({ where: { companyId, ...membresiaVigente(ahora) } }),
      tx.membership.count({
        where: { companyId, estado: 'ACTIVA', fechaVencimiento: { gte: ahora, lte: new Date(ahora.getTime() + 7 * 86_400_000) } },
      }),
      tx.membership.findMany({
        where: whereSinRenovar(ahora, { companyId }),
        orderBy: [{ fechaVencimiento: 'desc' }, { clienteId: 'asc' }],
        select: {
          clienteId: true,
          estado: true,
          fechaVencimiento: true,
          cliente: { select: { nombre: true, telefono: true } },
          plan: { select: { nombre: true } },
        },
      }),
      tx.$queryRaw<{ mes: string; total: number }[]>(Prisma.sql`
        SELECT to_char(("ocurridoEn" AT TIME ZONE 'UTC' AT TIME ZONE ${zona}), 'YYYY-MM') AS "mes", COUNT(*)::int AS "total"
        FROM "membresia_eventos"
        WHERE "companyId" = ${companyId} AND "tipo" = 'RENOVADA' AND "ocurridoEn" >= ${desdeHistoria}
        GROUP BY 1
      `),
      tx.$queryRaw<{ mes: string; total: number }[]>(Prisma.sql`
        SELECT to_char((v."fechaVisita" AT TIME ZONE 'UTC' AT TIME ZONE ${zona}), 'YYYY-MM') AS "mes", COUNT(*)::int AS "total"
        FROM "visits" v
        JOIN "clientes" c ON c."id" = v."clienteId"
        WHERE c."companyId" = ${companyId} AND v."fechaVisita" >= ${desdeHistoria}
        GROUP BY 1
      `),
      tx.membresiaEvento.findFirst({ where: { companyId }, orderBy: { ocurridoEn: 'asc' }, select: { ocurridoEn: true } }),
    ])

    const filas: SinRenovar[] = vencidas.map((m) => ({
      clienteId: m.clienteId,
      nombre: m.cliente.nombre,
      telefono: m.cliente.telefono,
      plan: m.plan.nombre,
      vencio: m.fechaVencimiento!,
      pagoPorRevisar: m.estado === 'PENDIENTE_PAGO',
    }))
    const porMes = (filasDelMes: { mes: string; total: number }[]) => new Map(filasDelMes.map((f) => [f.mes, f.total]))
    const r = porMes(renovaciones)
    const v = porMes(visitas)
    const mesActual = meses[meses.length - 1]!

    return {
      activas,
      porVencer7,
      vencidasEsteMes: filas.filter((f) => mesEn(f.vencio, zona) === mesActual).length,
      totalSinRenovar: filas.length,
      sinRenovar: filas.slice(0, TOPE_DE_LISTA),
      meses: meses.map((mes) => ({ mes, renovaciones: r.get(mes) ?? 0, visitas: v.get(mes) ?? 0 })),
      sinRenovarPorMes: filas.reduce((m, f) => m.set(mesEn(f.vencio, zona), (m.get(mesEn(f.vencio, zona)) ?? 0) + 1), new Map<string, number>()),
      renovacionesDesde: primera ? mesEn(primera.ocurridoEn, zona) : null,
    }
  })
}
