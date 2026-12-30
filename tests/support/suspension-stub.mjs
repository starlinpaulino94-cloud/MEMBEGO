// Doble de prueba de `@/modules/empresas/suspension`: la única pregunta que consulta la base. `__suspendida = true` la suspende.
export const MENSAJE_NEGOCIO_SUSPENDIDO = 'Este negocio está suspendido.'
export async function empresaSuspendida() {
  return globalThis.__suspendida === true
}
export async function personalSuspendido() {
  return false
}
