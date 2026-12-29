import type { Tx } from '@/lib/tenant'
import { destinatariosDe, type FilaDeAudiencia } from '@/modules/admin/audienciaPromocion'
import { filtroDeGrupo } from '@/modules/admin/segmentos'
import { esGrupoFijo, type AudienciaElegida, type GrupoFijo, type PersonaElegida } from '@/modules/promociones/audiencia-def'
import { fallo } from './errores'

/**
 * A QUIÉN VA UNA OFERTA EXCLUSIVA, del lado del negocio. Todo identificador que llega del formulario se vuelve a buscar
 * DENTRO de la empresa: se elige siempre entre quienes ya son sus clientes.
 *
 * En el borrador se guarda LA ELECCIÓN (un grupo «sin visitas» queda como una fila 'GRUPO'); al publicar, los grupos se
 * convierten en fichas y la lista queda fija. Los de membresía y plan no se fijan: la regla los mira al día.
 */

export async function guardarEleccionEnTx(tx: Tx, companyId: string, dealId: string, elegida: AudienciaElegida | null): Promise<void> {
  await tx.dealAudiencia.deleteMany({ where: { companyId, dealId } })
  if (!elegida) return
  const filas: { tipo: string; clienteId?: string; planId?: string; grupo?: GrupoFijo }[] = []
  if (elegida.activos) filas.push({ tipo: 'MIEMBROS' })
  if (elegida.planIds.length) {
    const planes = await tx.plan.findMany({ where: { companyId, id: { in: elegida.planIds } }, select: { id: true } })
    filas.push(...planes.map((p) => ({ tipo: 'PLAN', planId: p.id })))
  }
  if (elegida.clienteIds.length) {
    const fichas = await tx.cliente.findMany({ where: { companyId, id: { in: elegida.clienteIds } }, select: { id: true } })
    filas.push(...fichas.map((c) => ({ tipo: 'CLIENTE', clienteId: c.id })))
  }
  filas.push(...elegida.grupos.map((grupo) => ({ tipo: 'GRUPO', grupo })))
  if (filas.length === 0) fallo('OFERTA_INVALIDA', 'Elige al menos una persona o un grupo de tu negocio.')
  await tx.dealAudiencia.createMany({ data: filas.map((f) => ({ ...f, companyId, dealId })) })
}

async function filasDe(tx: Tx, companyId: string, dealId: string) {
  return tx.dealAudiencia.findMany({ where: { companyId, dealId }, select: { tipo: true, clienteId: true, planId: true, grupo: true }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] })
}

/** Cuántas personas la verían hoy. */
export async function contarAudienciaDeOfertaEnTx(tx: Tx, companyId: string, dealId: string, ahora = new Date()): Promise<number> {
  const filas = await filasDe(tx, companyId, dealId)
  if (filas.length === 0) return 0
  return tx.cliente.count({ where: destinatariosDe(companyId, filas as FilaDeAudiencia[], ahora) })
}

/** Al publicar: cada grupo elegido pasa a ser la lista de quienes están hoy en él. Sin nadie, no se publica. */
export async function fijarListaEnTx(tx: Tx, companyId: string, dealId: string, ahora = new Date()): Promise<number> {
  for (const { grupo } of await tx.dealAudiencia.findMany({ where: { companyId, dealId, tipo: 'GRUPO' }, select: { grupo: true } })) {
    if (!grupo || !esGrupoFijo(grupo)) continue
    const fichas = await tx.cliente.findMany({ where: { companyId, ...filtroDeGrupo(grupo, ahora) }, select: { id: true } })
    if (fichas.length) await tx.dealAudiencia.createMany({ data: fichas.map((c) => ({ companyId, dealId, tipo: 'CLIENTE', clienteId: c.id, grupo })) })
  }
  await tx.dealAudiencia.deleteMany({ where: { companyId, dealId, tipo: 'GRUPO' } })
  const total = await contarAudienciaDeOfertaEnTx(tx, companyId, dealId, ahora)
  if (total === 0) fallo('OFERTA_INVALIDA', 'Ahora mismo no hay nadie en lo que elegiste: cambia quién la ve antes de publicar.')
  return total
}

/** La elección de un borrador, como la pinta el formulario. */
export async function eleccionDeOfertaEnTx(tx: Tx, companyId: string, dealId: string): Promise<{ activos: boolean; planIds: string[]; grupos: GrupoFijo[]; personas: PersonaElegida[] }> {
  const filas = await tx.dealAudiencia.findMany({
    where: { companyId, dealId },
    select: { tipo: true, planId: true, grupo: true, cliente: { select: { id: true, nombre: true, telefono: true, email: true } } },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  })
  return {
    activos: filas.some((f) => f.tipo === 'MIEMBROS'),
    planIds: filas.flatMap((f) => (f.tipo === 'PLAN' && f.planId ? [f.planId] : [])),
    grupos: filas.flatMap((f) => (f.tipo === 'GRUPO' && f.grupo && esGrupoFijo(f.grupo) ? [f.grupo] : [])),
    personas: filas.flatMap((f) => (f.tipo === 'CLIENTE' && !f.grupo && f.cliente ? [{ id: f.cliente.id, nombre: f.cliente.nombre, dato: f.cliente.telefono || f.cliente.email }] : [])),
  }
}
