/**
 * QUIÉN PUEDE VER EL DETALLE DE UNA PROMOCIÓN — parte PURA (sin base de datos).
 *
 * El detalle tiene dos mitades que NO se pueden mezclar:
 *  · Los DATOS de la promoción, iguales para todo el mundo: se cachean.
 *  · El PERMISO de verla, que depende de quién mira: no se cachea jamás.
 *
 * Cuando el permiso se decidía dentro de la función cacheada, la respuesta del
 * primer visitante valía para todos durante el TTL: quien había desbloqueado
 * una promoción recibía «no existe» si antes había entrado alguien sin
 * permiso, y al revés. Por eso la decisión vive aquí, aparte, y la caché solo
 * guarda `acceso` para saber si hace falta preguntar.
 */

export type AccesoPromocion = 'publica' | 'privada' | 'exclusiva' | 'desbloqueo'

/** Clasifica la visibilidad guardada. Lo desconocido se trata como público,
 *  igual que hacía el detalle antes de separar el permiso. */
export function accesoDePromocion(visibilidad: string | null | undefined): AccesoPromocion {
  if (visibilidad === 'privada') return 'privada'
  if (visibilidad === 'exclusiva') return 'exclusiva'
  if (visibilidad === 'desbloqueo') return 'desbloqueo'
  return 'publica'
}

/**
 * ¿Este visitante puede ver la promoción?
 *  · pública: cualquiera.
 *  · privada: solo quien tiene ficha en la empresa.
 *  · solo por desbloqueo: quien tiene ficha Y un desbloqueo habilitado vigente.
 *  · exclusiva: quien tiene ficha Y el negocio eligió.
 */
export function puedeVerSegunAcceso(
  acceso: AccesoPromocion,
  visitante: { esMiembro: boolean; tieneDesbloqueo: boolean; esElegido?: boolean }
): boolean {
  if (acceso === 'publica') return true
  if (!visitante.esMiembro) return false
  if (acceso === 'privada') return true
  if (acceso === 'exclusiva') return visitante.esElegido === true
  return visitante.tieneDesbloqueo
}
