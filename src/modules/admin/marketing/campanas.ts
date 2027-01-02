import 'server-only'
import type { CampanaCanal } from '@prisma/client'
import { conEmpresa } from '@/lib/tenant'
import { normalizarBusqueda } from '@/modules/busqueda/normalizar'
import { canalesEnFrase, loQueAgrupa, type EstadoDeCampana } from './nucleo'

export interface FilaDeCampana {
  id: string
  /** `envio`: un mensaje a un grupo de personas. `grupo`: junta promociones y publicaciones bajo un nombre. */
  clase: 'envio' | 'grupo'
  nombre: string
  detalle: string
  estado: EstadoDeCampana
  audiencia: number | null
  canales: CampanaCanal[]
}

const TOPE = 500

/** Las dos clases de campaña en una sola lista. Cada quien ve las que su permiso alcanza. */
export async function getCampanas(companyId: string, { q = '', estado, canal }: { q?: string; estado?: string; canal?: string }, ve: { envios: boolean; grupos: boolean }): Promise<FilaDeCampana[]> {
  const [envios, grupos] = await conEmpresa(companyId, (tx) =>
    Promise.all([
      ve.envios
        ? tx.campanaDirigida.findMany({
            where: { companyId },
            orderBy: { updatedAt: 'desc' },
            take: TOPE,
            select: {
              id: true,
              nombre: true,
              estado: true,
              canales: true,
              radioKm: true,
              updatedAt: true,
              segment: { select: { name: true } },
              sucursal: { select: { nombre: true } },
              snapshots: { orderBy: { calculadaAt: 'desc' }, take: 1, select: { totalElegibles: true } },
            },
          })
        : [],
      // Un grupo no sale por ningún canal: al filtrar por canal, sobra.
      ve.grupos && !canal
        ? tx.campana.findMany({ where: { companyId }, orderBy: { updatedAt: 'desc' }, take: TOPE, select: { id: true, nombre: true, activo: true, updatedAt: true, _count: { select: { promociones: true, posts: true } } } })
        : [],
    ])
  )
  const busca = normalizarBusqueda(q)
  const filas: (FilaDeCampana & { cuando: Date })[] = [
    ...envios.map((c) => ({
      id: c.id,
      clase: 'envio' as const,
      nombre: c.nombre,
      detalle: [aQuien(c), canalesEnFrase(c.canales)].filter(Boolean).join(', '),
      estado: c.estado,
      audiencia: c.snapshots[0]?.totalElegibles ?? null,
      canales: c.canales,
      cuando: c.updatedAt,
    })),
    ...grupos.map((g) => ({ id: g.id, clase: 'grupo' as const, nombre: g.nombre, detalle: loQueAgrupa(g._count.promociones, g._count.posts), estado: g.activo ? ('ACTIVA' as const) : ('PAUSADA' as const), audiencia: null, canales: [], cuando: g.updatedAt })),
  ]
  return filas
    .filter((c) => (!estado || c.estado === estado) && (!canal || c.canales.includes(canal as CampanaCanal)) && normalizarBusqueda(c.nombre).includes(busca))
    .sort((a, b) => b.cuando.getTime() - a.cuando.getTime())
}

/** «Viven cerca», o «A 3 km de Principal». */
export const aQuien = (c: { segment: { name: string } | null; sucursal: { nombre: string } | null; radioKm: number | null }) =>
  c.segment ? c.segment.name : c.sucursal ? `A ${c.radioKm ?? '?'} km de ${c.sucursal.nombre}` : 'Sin grupo: el que tenía se borró'

/** Las que agrupan, para la tabla «Tus campañas» y para editarlas. */
export const getGrupos = (companyId: string) =>
  conEmpresa(companyId, (tx) =>
    tx.campana.findMany({ where: { companyId }, orderBy: [{ activo: 'desc' }, { createdAt: 'desc' }], take: TOPE, select: { id: true, nombre: true, activo: true, _count: { select: { promociones: true, posts: true } } } })
  )
export type Grupo = Awaited<ReturnType<typeof getGrupos>>[number]
