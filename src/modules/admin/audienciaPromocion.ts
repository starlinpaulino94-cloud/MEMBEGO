import type { Prisma } from '@prisma/client'
import { conEmpresa, type Tx } from '@/lib/tenant'
import { membresiaVigente } from '@/modules/membresia/vigencia'
import { filtroDeGrupo } from '@/modules/admin/segmentos'
import { normalizarBusqueda } from '@/modules/busqueda/normalizar'
import {
  esGrupoFijo,
  GRUPOS_FIJOS,
  type AudienciaElegida,
  type GrupoFijo,
  type OpcionesDeAudiencia,
  type PersonaElegida,
} from '@/modules/promociones/audiencia-def'

/**
 * LA AUDIENCIA DE UNA PROMOCIÓN EXCLUSIVA, DEL LADO DEL NEGOCIO: elegirla, contarla y guardarla (el aviso: `audienciaAviso.ts`).
 *
 * Solo servidor y sin 'use server': quien llama ya comprobó el permiso y de qué empresa es. Todo identificador que llega
 * del formulario se vuelve a buscar DENTRO de esa empresa: elegir es siempre entre quienes ya son sus clientes.
 */

export interface FilaDeAudiencia {
  tipo: 'CLIENTE' | 'PLAN' | 'MIEMBROS'
  clienteId?: string
  planId?: string
  grupo?: GrupoFijo
}

const persona = (c: { id: string; nombre: string; telefono: string | null; email: string }): PersonaElegida => ({
  id: c.id,
  nombre: c.nombre,
  dato: c.telefono || c.email,
})
const SELECT_PERSONA = { id: true, nombre: true, telefono: true, email: true } as const

export async function opcionesDeAudiencia(companyId: string): Promise<OpcionesDeAudiencia> {
  return conEmpresa(companyId, async (tx) => {
    const ahora = new Date()
    const vigente = membresiaVigente(ahora)
    const [activos, planes, ...porGrupo] = await Promise.all([
      tx.cliente.count({ where: { companyId, memberships: { some: vigente } } }),
      tx.plan.findMany({ where: { companyId, activo: true }, select: { id: true, nombre: true }, orderBy: { orden: 'asc' } }),
      ...GRUPOS_FIJOS.map((g) => tx.cliente.count({ where: { companyId, ...filtroDeGrupo(g, ahora) } })),
    ])
    const conteos = await Promise.all(
      planes.map((p) => tx.cliente.count({ where: { companyId, memberships: { some: { AND: [vigente, { planId: p.id }] } } } }))
    )
    return {
      activos,
      planes: planes.map((p, i) => ({ ...p, personas: conteos[i]! })),
      grupos: Object.fromEntries(GRUPOS_FIJOS.map((g, i) => [g, porGrupo[i]!])) as Record<GrupoFijo, number>,
    }
  })
}

/** Lo que ya tiene elegido una promoción, como lo pinta el formulario. */
export async function audienciaDePromocion(
  companyId: string,
  promocionId: string
): Promise<Omit<AudienciaElegida, 'clienteIds'> & { personas: PersonaElegida[] }> {
  const filas = await conEmpresa(companyId, (tx) =>
    tx.promocionAudiencia.findMany({
      where: { companyId, promocionId },
      select: { tipo: true, planId: true, grupo: true, cliente: { select: SELECT_PERSONA } },
      orderBy: { createdAt: 'asc' },
    })
  )
  return {
    activos: filas.some((f) => f.tipo === 'MIEMBROS'),
    planIds: filas.flatMap((f) => (f.tipo === 'PLAN' && f.planId ? [f.planId] : [])),
    grupos: [...new Set(filas.flatMap((f) => (f.grupo && esGrupoFijo(f.grupo) ? [f.grupo] : [])))],
    personas: filas.flatMap((f) => (f.tipo === 'CLIENTE' && !f.grupo && f.cliente ? [persona(f.cliente)] : [])),
  }
}

export async function buscarPersonasDeEmpresa(companyId: string, termino: string): Promise<PersonaElegida[]> {
  const texto = termino.trim()
  if (texto.length < 2) return []
  const digitos = texto.replace(/\D/g, '')
  const filas = await conEmpresa(companyId, (tx) =>
    tx.cliente.findMany({
      where: {
        companyId,
        OR: [
          { nombreBusqueda: { contains: normalizarBusqueda(texto) } },
          { email: { contains: texto, mode: 'insensitive' } },
          ...(digitos.length >= 3 ? [{ telefono: { contains: digitos } }] : []),
        ],
      },
      select: SELECT_PERSONA,
      orderBy: { nombre: 'asc' },
      take: 8,
    })
  )
  return filas.map(persona)
}

/** Las fichas que la verían HOY con estas filas. */
export function destinatariosDe(companyId: string, filas: FilaDeAudiencia[], ahora: Date = new Date()): Prisma.ClienteWhereInput {
  const vigente = membresiaVigente(ahora)
  const ids = filas.flatMap((f) => (f.clienteId ? [f.clienteId] : []))
  const planes = filas.flatMap((f) => (f.tipo === 'PLAN' && f.planId ? [f.planId] : []))
  const puertas: Prisma.ClienteWhereInput[] = [
    ...(ids.length ? [{ id: { in: ids } }] : []),
    ...(planes.length ? [{ memberships: { some: { AND: [vigente, { planId: { in: planes } }] } } }] : []),
    ...(filas.some((f) => f.tipo === 'MIEMBROS') ? [{ memberships: { some: vigente } }] : []),
  ]
  // Sin puertas, nadie: un OR vacío en Prisma ya no devuelve filas, y así queda dicho.
  return { companyId, OR: puertas }
}

/**
 * Convierte lo elegido en filas. Un grupo que ya estaba conserva SU lista (se fijó al enviarla); uno nuevo se resuelve
 * ahora.
 */
export async function prepararAudiencia(
  companyId: string,
  elegida: AudienciaElegida,
  promocionId: string | null = null
): Promise<{ ok: true; filas: FilaDeAudiencia[]; total: number } | { ok: false; error: string }> {
  return conEmpresa(companyId, async (tx) => {
    const ahora = new Date()
    const filas: FilaDeAudiencia[] = []
    if (elegida.activos) filas.push({ tipo: 'MIEMBROS' })

    if (elegida.planIds.length) {
      const planes = await tx.plan.findMany({ where: { companyId, id: { in: elegida.planIds } }, select: { id: true } })
      filas.push(...planes.map((p) => ({ tipo: 'PLAN' as const, planId: p.id })))
    }
    if (elegida.clienteIds.length) {
      const fichas = await tx.cliente.findMany({ where: { companyId, id: { in: elegida.clienteIds } }, select: { id: true } })
      filas.push(...fichas.map((c) => ({ tipo: 'CLIENTE' as const, clienteId: c.id })))
    }
    for (const grupo of elegida.grupos) {
      const fijadas = promocionId
        ? await tx.promocionAudiencia.findMany({ where: { companyId, promocionId, grupo }, select: { clienteId: true } })
        : []
      const ids = fijadas.length
        ? fijadas.flatMap((f) => (f.clienteId ? [f.clienteId] : []))
        : (await tx.cliente.findMany({ where: { companyId, ...filtroDeGrupo(grupo, ahora) }, select: { id: true } })).map((c) => c.id)
      filas.push(...ids.map((clienteId) => ({ tipo: 'CLIENTE' as const, clienteId, grupo })))
    }

    if (filas.length === 0) return { ok: false as const, error: 'Ahora mismo no hay nadie en lo que elegiste.' }
    const total = await tx.cliente.count({ where: destinatariosDe(companyId, filas, ahora) })
    return { ok: true as const, filas, total }
  })
}

/** Sustituye la audiencia de la promoción. Con `filas` vacío (dejó de ser exclusiva) la borra. */
export async function guardarAudiencia(tx: Tx, companyId: string, promocionId: string, filas: FilaDeAudiencia[]): Promise<void> {
  await tx.promocionAudiencia.deleteMany({ where: { companyId, promocionId } })
  if (filas.length) await tx.promocionAudiencia.createMany({ data: filas.map((f) => ({ ...f, companyId, promocionId })) })
}
