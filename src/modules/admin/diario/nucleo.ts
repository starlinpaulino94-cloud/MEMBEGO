import type { MembegoOrderStatus } from '@prisma/client'
import { limiteDiaLocal, sumarDias } from '@/modules/reportes/rango'

/** REGLAS DEL TRABAJO DIARIO EN EL PANEL NUEVO (docs/rediseno · fase 6, entrega 2). Puras: sin base de datos, para poder probarlas. */

export type Parametros = Record<string, string | string[] | undefined>

/** Lo que llega por la dirección es texto libre: uno solo, sin espacios de más y corto. */
export function texto(valor: string | string[] | undefined, tope = 80): string {
  return ((Array.isArray(valor) ? valor[0] : valor) ?? '').trim().slice(0, tope)
}

/** «2026-12-30», o nada si no es un día de verdad. */
export function dia(valor: string | string[] | undefined): string | undefined {
  const v = texto(valor, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return undefined
  const d = new Date(`${v}T00:00:00Z`)
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v ? undefined : v
}

/** El tramo que va de un día a otro, los dos incluidos, en la hora del negocio. */
export function entreDias(desde: string | undefined, hasta: string | undefined, timeZone: string): { gte?: Date; lt?: Date } | undefined {
  if (!desde && !hasta) return undefined
  return { ...(desde ? { gte: limiteDiaLocal(desde, timeZone) } : {}), ...(hasta ? { lt: limiteDiaLocal(sumarDias(hasta, 1), timeZone) } : {}) }
}

/** La misma pantalla con otros parámetros; los vacíos no se escriben. */
export function direccion(ruta: string, parametros: Parametros): string {
  const p = new URLSearchParams()
  for (const [clave, valor] of Object.entries(parametros)) {
    const v = Array.isArray(valor) ? valor[0] : valor
    if (v) p.set(clave, v)
  }
  const q = p.toString()
  return q ? `${ruta}?${q}` : ruta
}

/** «Hoy, 9:12 a. m.» a mitad de una frase va en minúscula. */
export const enFrase = (t: string) => t.charAt(0).toLowerCase() + t.slice(1)

/** Las dos letras del cuadro de una persona. */
export function iniciales(nombre: string): string {
  const partes = nombre.trim().split(/\s+/).filter(Boolean)
  return ((partes[0]?.[0] ?? '') + (partes[1]?.[0] ?? '')).toUpperCase() || '?'
}

/** El mismo nombre sale siempre con el mismo color. */
export const COLORES_DE_PERSONA = 6
export function colorDePersona(nombre: string): number {
  let h = 0
  for (const c of nombre) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return h % COLORES_DE_PERSONA
}

// ── Pedidos ─────────────────────────────────────────────────────────────────

/** Los cinco botones de la demo. «Abiertos» es lo que la empresa todavía tiene entre manos. */
export const GRUPOS_DE_PEDIDOS: ReadonlyArray<{ clave: string; texto: string; estados: readonly MembegoOrderStatus[] }> = [
  { clave: '', texto: 'Todos', estados: [] },
  { clave: 'por-aceptar', texto: 'Por aceptar', estados: ['AWAITING_MERCHANT'] },
  { clave: 'abiertos', texto: 'Abiertos', estados: ['AWAITING_MERCHANT', 'IN_PROGRESS', 'READY'] },
  { clave: 'terminados', texto: 'Terminados', estados: ['COMPLETED'] },
  { clave: 'cancelados', texto: 'Cancelados', estados: ['CANCELLED', 'REFUNDED'] },
]
