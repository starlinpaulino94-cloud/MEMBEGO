/**
 * A QUIÉN VA UNA PROMOCIÓN EXCLUSIVA — lo que comparten el navegador y el servidor. Sin Prisma: el formulario lo importa.
 */

/** Grupos que se CONGELAN al enviar: quien entre después al grupo no la recibe. Los de membresía, en cambio, van al día. */
export const GRUPOS_FIJOS = ['nuevos', 'inactivos', 'por_vencer'] as const
export type GrupoFijo = (typeof GRUPOS_FIJOS)[number]

export const ETIQUETA_GRUPO: Record<GrupoFijo, string> = {
  nuevos: 'Nuevos (últimos 30 días)',
  inactivos: 'Sin visitas en 30 días',
  por_vencer: 'Membresía por vencer (7 días)',
}

export function esGrupoFijo(v: string): v is GrupoFijo {
  return (GRUPOS_FIJOS as readonly string[]).includes(v)
}

/** Lo que el formulario envía. */
export interface AudienciaElegida {
  activos: boolean
  planIds: string[]
  grupos: GrupoFijo[]
  clienteIds: string[]
}

export interface PersonaElegida {
  id: string
  nombre: string
  /** Teléfono o correo: para no confundir a dos personas del mismo nombre. */
  dato: string
}

/** Cuántas personas hay hoy en cada grupo, para que el negocio elija sabiendo. */
export interface OpcionesDeAudiencia {
  activos: number
  planes: { id: string; nombre: string; personas: number }[]
  grupos: Record<GrupoFijo, number>
}

export function leerAudiencia(f: FormData): AudienciaElegida {
  const lista = (k: string) => [...new Set(f.getAll(k).map((v) => String(v).trim()).filter(Boolean))]
  return {
    activos: f.get('audienciaActivos') === 'true',
    planIds: lista('audienciaPlan'),
    grupos: lista('audienciaGrupo').filter(esGrupoFijo),
    clienteIds: lista('audienciaCliente'),
  }
}

export function audienciaVacia(a: AudienciaElegida): boolean {
  return !a.activos && a.planIds.length === 0 && a.grupos.length === 0 && a.clienteIds.length === 0
}
