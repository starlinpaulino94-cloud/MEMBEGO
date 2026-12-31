/**
 * Qué oferta se aplica a cada producto de un carrito. Sin dependencias: la usan el servidor que cobra y la pantalla del carrito nuevo, que
 * recalcula al marcar y desmarcar sin volver a preguntar.
 */
export interface Candidata {
  dealId: string
  varianteId: string
  soloNuevos: boolean
}

/**
 * De las ofertas que la persona PUEDE usar, la que se aplica a cada producto: la que más le ahorra (a igual ahorro, siempre la
 * misma). De las ofertas «solo clientes nuevos» entra UNA por carrito: es la misma regla que impide apilarlas como cupones.
 */
export function elegirPorAhorro<T extends Candidata>(candidatas: readonly T[], comparar: (a: T, b: T) => number): Map<string, T> {
  const elegidas = new Map<string, T>()
  let yaHayDeNuevos = false
  for (const c of [...candidatas].sort((a, b) => comparar(b, a) || a.dealId.localeCompare(b.dealId))) {
    if (elegidas.has(c.varianteId) || (c.soloNuevos && yaHayDeNuevos)) continue
    elegidas.set(c.varianteId, c)
    if (c.soloNuevos) yaHayDeNuevos = true
  }
  return elegidas
}
