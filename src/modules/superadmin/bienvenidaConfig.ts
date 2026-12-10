/**
 * Parte PURA del regalo de bienvenida de la plataforma: sin base de datos ni
 * módulos de servidor, para poder probarla y para importarla desde cualquier
 * lado. La entrega real vive en `bienvenidaPlataforma.ts`.
 */

export const CLAVE_BIENVENIDA = 'bienvenida_plataforma'

export interface ConfigBienvenida {
  /** Promoción que se regala. null = ninguna elegida. */
  promocionId: string | null
  /** Interruptor: se puede pausar sin perder la promoción elegida. */
  activa: boolean
}

export const BIENVENIDA_APAGADA: ConfigBienvenida = { promocionId: null, activa: false }

/**
 * Lee el JSON guardado sin confiar en él: la fila es editable a mano y puede
 * venir vacía, truncada o con tipos cambiados. Todo lo que no sea claro se
 * interpreta como APAGADO — regalar de más por un JSON roto sería peor que no
 * regalar.
 */
export function leerConfigBienvenida(valor: unknown): ConfigBienvenida {
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) return BIENVENIDA_APAGADA
  const v = valor as Record<string, unknown>
  const promocionId =
    typeof v.promocionId === 'string' && v.promocionId.trim() ? v.promocionId.trim() : null
  return { promocionId, activa: v.activa === true && promocionId !== null }
}

/**
 * ¿Se puede regalar esta promoción AHORA? Una promoción archivada, apagada o
 * vencida —o de una empresa suspendida— no se regala aunque siga elegida.
 */
export function promocionRegalable(
  promo: {
    activo: boolean
    archivada: boolean
    vigenciaDesde: Date
    vigenciaHasta: Date | null
    company: { isActive: boolean }
  },
  ahora: Date = new Date()
): boolean {
  if (!promo.activo || promo.archivada || !promo.company.isActive) return false
  if (promo.vigenciaDesde > ahora) return false
  if (promo.vigenciaHasta && promo.vigenciaHasta < ahora) return false
  return true
}
