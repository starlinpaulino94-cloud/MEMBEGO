/**
 * EL INTERRUPTOR DEL DISEÑO NUEVO, parte PURA (docs/rediseno/PLAN-REDISENO.md, fase 1).
 *
 * Dos candados, y hacen falta LOS DOS para que alguien vea el diseño nuevo:
 *
 *   1. El SERVIDOR tiene que permitirlo: la variable `MEMBEGO_REDISENO` con el valor exacto `permitido`. Producción no la tiene,
 *      así que allí el diseño nuevo no existe aunque alguien toque la base. Se pone solo en el sitio de prueba.
 *   2. ADMINISTRACIÓN tiene que encenderlo: la clave `rediseno` de `config_plataforma`, en uno de tres modos.
 *
 * Todo lo que no sea claro se lee como APAGADO: enseñar un diseño a medias a un cliente es peor que no enseñarlo.
 */

export const CLAVE_REDISENO = 'rediseno'

/** El valor exacto. `true`, `1` o `si` NO valen: encender esto no puede ser un descuido. */
export const VALOR_PERMITIDO = 'permitido'

export const MODOS_REDISENO = ['apagado', 'cuentas', 'todos'] as const
export type ModoRediseno = (typeof MODOS_REDISENO)[number]

export interface ConfigRediseno {
  modo: ModoRediseno
  /** Correos que lo ven cuando el modo es `cuentas`. Se conservan al apagar, para no volver a escribirlos. */
  cuentas: string[]
}

export const REDISENO_APAGADO: ConfigRediseno = { modo: 'apagado', cuentas: [] }

/** Tope de la lista: es para quien prueba, no un padrón de clientes. */
export const MAX_CUENTAS_REDISENO = 50

const CORREO = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/

export const normalizarCorreo = (correo: string): string => correo.trim().toLowerCase()

/** Lee una lista escrita a mano (comas, espacios o una por línea). Separa lo que es un correo de lo que no. */
export function leerCuentas(texto: string): { cuentas: string[]; malas: string[] } {
  const partes = [...new Set(texto.split(/[\s,;]+/).map(normalizarCorreo).filter(Boolean))]
  return { cuentas: partes.filter((p) => CORREO.test(p)), malas: partes.filter((p) => !CORREO.test(p)) }
}

/** Lee el JSON guardado sin confiar en él: la fila se puede editar a mano. */
export function leerConfigRediseno(valor: unknown): ConfigRediseno {
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) return REDISENO_APAGADO
  const v = valor as Record<string, unknown>
  const modo = MODOS_REDISENO.find((m) => m === v.modo) ?? 'apagado'
  const cuentas = Array.isArray(v.cuentas)
    ? leerCuentas(v.cuentas.filter((c) => typeof c === 'string').join('\n')).cuentas.slice(0, MAX_CUENTAS_REDISENO)
    : []
  return { modo, cuentas }
}

/** Primer candado. */
export const servidorPermiteRediseno = (variable: string | undefined): boolean => variable === VALOR_PERMITIDO

/** Los dos candados juntos: ¿esta persona ve el diseño nuevo? Sin correo solo lo ve cuando está encendido para todos. */
export function veElRediseno({
  variable,
  config,
  correo,
}: {
  variable: string | undefined
  config: ConfigRediseno
  correo: string | null | undefined
}): boolean {
  if (!servidorPermiteRediseno(variable)) return false
  if (config.modo === 'todos') return true
  return config.modo === 'cuentas' && !!correo && config.cuentas.includes(normalizarCorreo(correo))
}
