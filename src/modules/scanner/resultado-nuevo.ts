/** PALABRAS Y SELLOS DEL ESCÁNER EN EL DISEÑO NUEVO (docs/rediseno · fase 6, entrega 2). Puras, para poder probarlas. */

export type TonoDelSello = 'success' | 'warning' | 'destructive' | 'secondary'

/** El estado de una operación ya hecha, como título de su tarjeta. */
export const ESTADO_DE_OPERACION: Record<string, { texto: string; sello: string; tono: TonoDelSello }> = {
  APPLIED: { texto: 'Transacción aplicada', sello: 'Aprobada', tono: 'success' },
  APPROVED: { texto: 'Transacción aprobada, falta aplicarla', sello: 'Aprobada', tono: 'success' },
  PENDING: { texto: 'Transacción pendiente, en validación', sello: 'Pendiente', tono: 'warning' },
  VALIDATING: { texto: 'Transacción pendiente, en validación', sello: 'Pendiente', tono: 'warning' },
  CANCELLED: { texto: 'Transacción cancelada', sello: 'Cancelada', tono: 'destructive' },
  REVERTED: { texto: 'Transacción revertida', sello: 'Revertida', tono: 'destructive' },
  EXPIRED: { texto: 'Transacción expirada', sello: 'Vencida', tono: 'destructive' },
  ERROR: { texto: 'Transacción con error', sello: 'Falló', tono: 'destructive' },
}

const PERIODO: Record<string, string> = { SEMANAL: 'a la semana', MENSUAL: 'al mes', TOTAL: 'en total' }

/** «1 de 2 al mes». */
export const usosDelRegalo = (quedan: number, cupo: number, periodo: string): string => [`${quedan} de ${cupo}`, PERIODO[periodo]].filter(Boolean).join(' ')

export const quedan = (n: number): string => (n === 1 ? 'Queda 1 uso.' : n <= 0 ? 'No quedan usos.' : `Quedan ${n} usos.`)

/** «2 canjes guardados, se envían al volver la conexión». */
export function textoDePendientes(cuantos: number, enLinea: boolean): string {
  if (cuantos === 0) return 'Puedes seguir escaneando'
  return `${cuantos === 1 ? '1 canje guardado, se envía' : `${cuantos} canjes guardados, se envían`} ${enLinea ? 'en un momento' : 'al volver la conexión'}`
}

/** Los sellos de la demo para cada motivo. */
export const SELLO_DE_ERROR: Record<string, { texto: string; tono: TonoDelSello }> = {
  QR_NOT_FOUND: { texto: 'Rechazado', tono: 'destructive' },
  QR_INACTIVE: { texto: 'Usado', tono: 'success' },
  WRONG_COMPANY: { texto: 'Rechazado', tono: 'destructive' },
  NO_MEMBERSHIP: { texto: 'Pendiente', tono: 'warning' },
  MEMBERSHIP_INACTIVE: { texto: 'No activa', tono: 'destructive' },
  MEMBERSHIP_EXPIRED: { texto: 'Vencida', tono: 'destructive' },
  NO_USES_LEFT: { texto: 'Agotado', tono: 'destructive' },
  RATE_LIMITED: { texto: 'Bloqueado', tono: 'destructive' },
  UNAUTHORIZED: { texto: 'Bloqueado', tono: 'destructive' },
  INTERNAL: { texto: 'Falló', tono: 'destructive' },
}
