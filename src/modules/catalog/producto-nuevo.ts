/**
 * REGLAS DE «PRODUCTOS» EN EL PANEL NUEVO (docs/rediseno · fase 6, entrega 2). Puras: sin base de datos ni React.
 * Lo que es válido en un producto lo sigue decidiendo `domain.ts`; aquí solo está lo que la pantalla de la demo junta o resume.
 */

export const PESTANAS = [
  ['', 'Más datos'],
  ['fotos', 'Fotos'],
  ['variantes', 'Variantes'],
  ['inventario', 'Inventario'],
  ['ofertas', 'Ofertas'],
  ['ventas', 'Ventas'],
  ['historial', 'Historial'],
] as const
export type Pestana = (typeof PESTANAS)[number][0]
export const pestanaDe = (v: string | undefined): Pestana => PESTANAS.find(([clave]) => clave === v)?.[0] ?? ''

/** «S, M, M , » → ['S', 'M']. Sin repetidos, aunque cambien las mayúsculas. */
export function separarNombres(texto: string): string[] {
  const vistos = new Set<string>()
  return texto
    .split(',')
    .map((n) => n.trim())
    .filter((n) => n !== '' && !vistos.has(n.toLowerCase()) && vistos.add(n.toLowerCase()))
}

interface VarianteMinima {
  name: string
  price: string
  isDefault: boolean
}

/**
 * Lo que dice el campo «Tallas, colores o tamaños». `null`: no se puede escribir ahí porque algún nombre lleva coma
 * («M, Rojo») y al separarlo se partiría en dos.
 */
export function nombresJuntos(variantes: readonly VarianteMinima[]): string | null {
  const nombres = variantes.filter((v) => !v.isDefault).map((v) => v.name)
  return nombres.some((n) => n.includes(',')) ? null : nombres.join(', ')
}

/** Lo escrito contra lo que hay: qué variantes se crean y cuáles ya no aparecen (esas no se quitan solas). */
export function compararNombres(variantes: readonly VarianteMinima[], escritos: readonly string[]): { crear: string[]; faltan: string[] } {
  const hay = variantes.filter((v) => !v.isDefault).map((v) => v.name)
  const tiene = (lista: readonly string[], n: string) => lista.some((x) => x.toLowerCase() === n.toLowerCase())
  return { crear: escritos.filter((n) => !tiene(hay, n)), faltan: hay.filter((n) => !tiene(escritos, n)) }
}

/** El precio único del producto, o `null` si sus variantes cuestan distinto (entonces se cambia variante por variante). */
export function precioUnico(variantes: readonly Pick<VarianteMinima, 'price'>[]): string | null {
  const [primera, ...resto] = variantes
  return primera && resto.every((v) => v.price === primera.price) ? primera.price : null
}

/** La categoría del formulario es la primera; cambiarla no toca las demás. */
export function conCategoriaPrincipal(actuales: readonly string[], elegida: string): string[] {
  if ((actuales[0] ?? '') === elegida) return [...actuales]
  return [...new Set([elegida, ...actuales.slice(1)])].filter(Boolean)
}

export const atributosEnTexto = (a: Record<string, string>): string => Object.entries(a).map(([k, v]) => `${k}: ${v}`).join(', ')

/** «talla: M, color: Rojo», en una línea o en varias. Un trozo sin «:» sigue siendo del valor anterior («color: azul, claro»). */
export function textoEnAtributos(texto: string): Record<string, string> {
  const pares: [string, string][] = []
  for (const linea of texto.split('\n')) {
    let nueva = true
    for (const trozo of linea.split(',')) {
      const i = trozo.indexOf(':')
      const ultimo = pares.at(-1)
      if (i >= 0) pares.push([trozo.slice(0, i).trim(), trozo.slice(i + 1).trim()])
      else if (!nueva && ultimo && trozo.trim()) ultimo[1] += `, ${trozo.trim()}`
      nueva = false
    }
  }
  return Object.fromEntries(pares.filter(([k, v]) => k && v))
}

/** Un número entero de cero en adelante, o `null` si no lo es. */
export function unidades(texto: string): number | null {
  return /^\d{1,7}$/.test(texto.trim()) ? Number(texto.trim()) : null
}

export type EstadoDeItem = 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'ARCHIVED'

/** «Quién lo ve»: lo que de verdad pasa con este producto, no lo que se espera. */
export function quienLoVe(estado: EstadoDeItem, enMarketplace: boolean, enCaja: boolean): string {
  if (estado === 'DRAFT') return 'Borrador: solo lo ve tu equipo.'
  if (estado === 'PAUSED') return 'Pausado: dejó de verse, pero no se ha borrado nada.'
  if (estado === 'ARCHIVED') return 'Archivado: nadie lo ve. El historial se conserva.'
  if (enMarketplace) return 'Publicado: lo ven todos en tu tienda y en el Marketplace.'
  return enCaja ? 'Publicado solo para la caja: no sale en tu tienda ni en el Marketplace.' : 'Publicado, pero con todo apagado en «Opciones»: no lo ve nadie.'
}
