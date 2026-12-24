/**
 * LAS TARJETAS PEQUEÑAS DEL INICIO (bajo los banners): «Seguir con tu negocio»
 * y la mejor oferta del momento. Las de categoría las pone el propio
 * componente. Puro: sin Prisma ni Next.
 */

export interface TarjetaCorta {
  readonly id: string
  readonly titulo: string
  readonly href: string
  readonly imagen: string | null
}

/** Entero entre 0 y 100. Con datos raros (precio 0, más caro que antes) es 0. */
export function porcentajeDeDescuento(antes: string, ahora: string): number {
  const a = Number(antes)
  const b = Number(ahora)
  if (!(a > 0) || !(b >= 0) || b >= a) return 0
  return Math.round((1 - b / a) * 100)
}

export function tarjetasCortas(
  empresas: readonly { id: string; nombre: string; href: string; bannerUrl: string | null; logoUrl: string | null; esMia: boolean }[],
  ofertas: readonly { id: string; itemName: string; precioAntes: string; precioAhora: string; imageUrl: string | null }[],
): TarjetaCorta[] {
  const tarjetas: TarjetaCorta[] = []
  const mia = empresas.find((e) => e.esMia)
  if (mia) tarjetas.push({ id: `mio-${mia.id}`, titulo: `Seguir con ${mia.nombre}`, href: mia.href, imagen: mia.bannerUrl ?? mia.logoUrl })

  let mejor: (typeof ofertas)[number] | null = null
  let porcentaje = 0
  for (const o of ofertas) {
    const p = porcentajeDeDescuento(o.precioAntes, o.precioAhora)
    if (p > porcentaje) {
      mejor = o
      porcentaje = p
    }
  }
  if (mejor) tarjetas.push({ id: `oferta-${mejor.id}`, titulo: `Hasta un ${porcentaje}% en ${mejor.itemName}`, href: `/cliente/ofertas/${mejor.id}`, imagen: mejor.imageUrl })
  return tarjetas
}
