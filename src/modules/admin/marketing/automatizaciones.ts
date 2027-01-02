import 'server-only'
import { ALL_PLAYBOOKS } from '@/lib/automation'
import { conEmpresa } from '@/lib/tenant'
import type { ClaveDeRegla } from './nucleo'

const PREFIJO = 'playbook.'

/** Las plantillas que esta empresa tiene instaladas, con lo que han hecho este mes. Las archivadas no cuentan. */
export async function getInstaladas(companyId: string, desde: Date) {
  const filas = await conEmpresa(companyId, (tx) =>
    tx.automation.findMany({
      where: { companyId, templateKey: { startsWith: PREFIJO }, status: { not: 'ARCHIVED' } },
      orderBy: { createdAt: 'desc' },
      select: { id: true, nombre: true, templateKey: true, status: true, _count: { select: { runs: { where: { startedAt: { gte: desde } } } } }, runs: { orderBy: { startedAt: 'desc' }, take: 1, select: { startedAt: true } } },
    })
  )
  return filas.map((a) => ({ id: a.id, nombre: a.nombre, plantilla: a.templateKey!.slice(PREFIJO.length), estado: a.status as string, esteMes: a._count.runs, ultima: a.runs[0]?.startedAt ?? null }))
}
export type Instalada = Awaited<ReturnType<typeof getInstaladas>>[number]

/**
 * Cuántos avisos mandó cada regla fija este mes y cuándo fue el último. El motor las reconoce por la marca que deja en el enlace
 * del aviso (`auto=…`); se entra por los clientes de la empresa porque los avisos están indexados por persona y fecha.
 */
export async function getActividadDeReglas(companyId: string, desde: Date): Promise<Record<ClaveDeRegla, { esteMes: number; ultima: Date | null }>> {
  const filas = await conEmpresa(companyId, (tx) =>
    tx.$queryRaw<{ clave: ClaveDeRegla; mes: number; ultima: Date | null }[]>`
      SELECT m.clave, count(*) FILTER (WHERE n."createdAt" >= ${desde})::int AS mes, max(n."createdAt") AS ultima
      FROM clientes c
      JOIN users u ON u."supabaseId" = c."supabaseId"
      JOIN notificaciones n ON n."userId" = u.id AND n."createdAt" >= ${desde}::timestamp - interval '12 months' AND n.href LIKE '%auto=%'
      CROSS JOIN LATERAL (
        SELECT CASE
          WHEN n.href LIKE '/cliente/promociones?auto=cumple-%' AND n.href LIKE '%-' || ${companyId} THEN 'cumpleanos'
          WHEN n.href LIKE '/cliente/promociones?auto=inactivo-%' AND n.href LIKE '%-' || ${companyId} THEN 'inactivo'
          WHEN n.href LIKE '/cliente/pagos?auto=vence-%' AND EXISTS (SELECT 1 FROM memberships b WHERE b."companyId" = c."companyId" AND b.id = split_part(n.href, '-', 2)) THEN 'por-vencer'
        END AS clave
      ) m
      WHERE c."companyId" = ${companyId} AND m.clave IS NOT NULL
      GROUP BY m.clave`
  )
  const de = (clave: ClaveDeRegla) => {
    const f = filas.find((x) => x.clave === clave)
    return { esteMes: f?.mes ?? 0, ultima: f?.ultima ?? null }
  }
  return { cumpleanos: de('cumpleanos'), 'por-vencer': de('por-vencer'), inactivo: de('inactivo') }
}

export const plantillasDisponibles = (instaladas: readonly Instalada[]) => {
  const ya = new Set(instaladas.map((i) => i.plantilla))
  return ALL_PLAYBOOKS.filter((p) => !ya.has(p.id))
}
