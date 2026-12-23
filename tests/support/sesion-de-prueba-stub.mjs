/** `@/lib/auth` para pruebas que ejercen una acción de servidor: la sesión la pone la prueba. */
export async function getUser() {
  return globalThis.__sesionDePrueba ?? null
}
