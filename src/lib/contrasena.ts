/**
 * Longitud mínima de la contraseña (tarjeta 5.5). Las cuentas de negocio (dueño, equipo, superadmin, vendedor) manejan datos
 * de otras personas y piden más que la de un cliente. Vale para los formularios y para el servidor.
 */
export const MINIMO_CLIENTE = 6
export const MINIMO_NEGOCIO = 8

export function minimoContrasena(rol: string | null | undefined): number {
  return !rol || rol === 'CLIENTE' ? MINIMO_CLIENTE : MINIMO_NEGOCIO
}

export const mensajeContrasenaCorta = (minimo: number) => `La contraseña debe tener al menos ${minimo} caracteres.`
