/** REGLAS DE «VISITAS DE HOY» (docs/rediseno · fase 6, entrega 2). Puras: sin base de datos, para poder probarlas. */

export type EstadoDeVisita = 'usado' | 'entregado' | 'revertida' | 'anulada'

export const ESTADO_DE_VISITA: Record<EstadoDeVisita, { texto: string; tono: 'success' | 'destructive' }> = {
  usado: { texto: 'Usado', tono: 'success' },
  entregado: { texto: 'Entregado', tono: 'success' },
  revertida: { texto: 'Revertida', tono: 'destructive' },
  anulada: { texto: 'Anulada', tono: 'destructive' },
}

/** Los tres botones de la demo. Lo revertido y lo anulado solo sale en «Todo». */
export const GRUPOS_DE_VISITAS = [
  { clave: '', texto: 'Todo' },
  { clave: 'usado', texto: 'Usado' },
  { clave: 'entregado', texto: 'Entregado' },
] as const

export interface VisitaDeHoy {
  /** «v_» visita con membresía, «t_» promoción o regalo canjeado, «p_» pedido entregado. */
  id: string
  clase: 'membresia' | 'promocion' | 'pedido'
  cliente: string
  detalle: string
  cuando: Date
  estado: EstadoDeVisita
  sucursal: string | null
  atendio: string | null
}

/** «Plan mensual, le quedan 2». Un plan sin límite no cuenta usos, así que no se dice ninguno. */
export function detalleDeVisita(plan: string, descontado: boolean, quedan: number): string {
  if (!descontado) return plan
  return `${plan}, ${quedan === 1 ? 'le queda 1' : quedan <= 0 ? 'no le quedan' : `le quedan ${quedan}`}`
}

/** Las cifras cuentan lo que de verdad ocurrió: lo revertido y lo anulado no es una visita. */
export function cifrasDeVisitas(filas: readonly Pick<VisitaDeHoy, 'clase' | 'estado'>[]): { visitas: number; conMembresia: number; conPromocion: number } {
  const validas = filas.filter((f) => f.estado === 'usado' || f.estado === 'entregado')
  return { visitas: validas.length, conMembresia: validas.filter((f) => f.clase === 'membresia').length, conPromocion: validas.filter((f) => f.clase === 'promocion').length }
}

/** Solo un uso de membresía que sigue en pie se revierte: es lo único que hoy sabe devolverse. */
export const sePuedeRevertir = (v: Pick<VisitaDeHoy, 'clase' | 'estado'>): boolean => v.clase === 'membresia' && v.estado === 'usado'
