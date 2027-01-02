import 'server-only'
import { conEmpresa } from '@/lib/tenant'
import type { Paginacion } from '@/lib/paginacion'
import type { Prisma } from '@prisma/client'
import { TIPOS_DE_PUBLICACION, type TipoDePublicacion } from './nucleo'

export const SELECCION = { id: true, tipo: true, titulo: true, contenido: true, imagenUrl: true, fechaEvento: true, lugar: true, campanaId: true, activo: true, companyId: true } satisfies Prisma.CompanyPostSelect
export type Publicacion = Prisma.CompanyPostGetPayload<{ select: typeof SELECCION }>

export async function getPublicaciones(companyId: string, { q, tipo, estado }: { q?: string; tipo?: string; estado?: string }, p: Paginacion) {
  const where: Prisma.CompanyPostWhereInput = {
    companyId,
    ...(q ? { titulo: { contains: q, mode: 'insensitive' } } : {}),
    ...(TIPOS_DE_PUBLICACION.some(([v]) => v === tipo) ? { tipo: tipo as TipoDePublicacion } : {}),
    ...(estado === 'visible' || estado === 'oculta' ? { activo: estado === 'visible' } : {}),
  }
  const [filas, total] = await conEmpresa(companyId, (tx) => Promise.all([tx.companyPost.findMany({ where, orderBy: { createdAt: 'desc' }, skip: p.saltar, take: p.tomar, select: SELECCION }), tx.companyPost.count({ where })]))
  return { filas, total }
}

export const getPublicacion = (companyId: string, id: string) =>
  conEmpresa(companyId, async (tx) => {
    const post = await tx.companyPost.findFirst({ where: { id, companyId }, select: { ...SELECCION, company: { select: { slug: true, name: true } }, campana: { select: { nombre: true } } } })
    return post
  })

/** Las campañas que se pueden elegir: las activas, y la que ya tiene aunque esté en pausa (guardar no debe quitársela sin avisar). */
export const getCampanasParaElegir = (companyId: string, actual?: string | null) =>
  conEmpresa(companyId, (tx) => tx.campana.findMany({ where: { companyId, OR: [{ activo: true }, ...(actual ? [{ id: actual }] : [])] }, orderBy: { createdAt: 'desc' }, select: { id: true, nombre: true } }))
