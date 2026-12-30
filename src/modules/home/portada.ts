/**
 * LA PORTADA DEL INICIO DEL DISEÑO NUEVO (docs/rediseno/INICIO-IGUAL-A-LA-DEMO.md). Puro: sin Prisma ni Next.
 *
 * Un solo diseño: foto completa sin letras, título arriba y abajo el logo, el negocio, una línea corta y un botón.
 * Una pieza sin foto limpia no sale: nunca se pone texto sobre una imagen que ya lo trae.
 */
import { aRgb } from './banner-formatos'

export const MAX_TITULO_PORTADA = 38
export const MAX_LINEA_PORTADA = 32

/** Los botones que ofrece el formulario, los mismos de la demo. */
export const BOTONES_PORTADA = ['Ver', 'Obtener', 'Reservar', 'Comprar', 'Pedir', 'Ver tienda'] as const

export interface DatosPortada {
  /** La foto SIN letras. `null` = esta pieza no puede salir en la portada. */
  readonly foto: string | null
  readonly titulo: string
  /** Una línea corta: precio, fecha o lo que la empresa escribió. */
  readonly linea: string
  readonly boton: string
  /** Letras oscuras, para fotos claras. */
  readonly letrasOscuras: boolean
  readonly logo: string | null
  /** Color de marca del negocio, para sus iniciales cuando no tiene logo. */
  readonly colorNegocio?: string | null
  /** Slugs de las categorías del negocio: los filtros del Inicio también filtran la portada. */
  readonly categorias?: readonly string[]
  /** Es una oferta o promoción (filtro «Ofertas»). */
  readonly esOferta?: boolean
}

export interface TarjetaPortadaVista extends Omit<DatosPortada, 'foto'> {
  readonly clave: string
  readonly foto: string
  readonly negocio: string
  readonly href: string
  /** El color del encabezado mientras esta tarjeta está a la vista. */
  readonly color: string
  /** El texto del encabezado sobre ese color. */
  readonly tinta: 'claro' | 'oscuro'
}

const RELLENO = new Set(['de', 'del', 'la', 'las', 'los', 'el', 'y'])

/** Las dos iniciales de un negocio sin logo: «El Fogón» → EF, «Flores del Este» → FE. */
export function iniciales(nombre: string): string {
  const palabras = nombre.trim().split(/\s+/)
  const utiles = palabras.filter((p, i) => i === 0 || !RELLENO.has(p.toLowerCase()))
  const letras = utiles.length > 1 ? utiles[0][0] + utiles[1][0] : (utiles[0]?.slice(0, 2) ?? '')
  return letras.toUpperCase()
}

export const COLOR_SEGURO = /^(#[0-9a-f]{6}|hsl\([\d.\s,%]+\))$/i
const POR_DEFECTO = '#4B1FD1'

/** Lo mismo que filtran los botones de «Elegido para ti»: todo, las ofertas o una categoría. */
export function filtrarPortada(tarjetas: readonly TarjetaPortadaVista[], filtro: string): TarjetaPortadaVista[] {
  if (filtro === 'todo') return [...tarjetas]
  return tarjetas.filter((t) => (filtro === 'ofertas' ? t.esOferta : t.categorias?.includes(filtro)))
}

/**
 * El texto del encabezado sobre el color de la tarjeta: blanco solo mientras se lea (4,5 : 1); en tonos medios y claros, oscuro.
 * No usa `textoSobre`, el de los banners: ese deja blanco hasta fondos donde apenas se ve, y un color sacado de la foto puede caer ahí.
 */
export function tintaDelEncabezado(color: string): 'claro' | 'oscuro' {
  const rgb = aRgb(color)
  if (!rgb) return 'claro'
  const [r, g, b] = rgb.map((c) => (c / 255 <= 0.03928 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.19 ? 'oscuro' : 'claro'
}

export function tarjetasDePortada(
  heroes: readonly { href: string; empresa: string; colorFondo?: string | null; color: string | null; portada?: DatosPortada | null }[],
): TarjetaPortadaVista[] {
  const tarjetas: TarjetaPortadaVista[] = []
  heroes.forEach((h, i) => {
    const p = h.portada
    if (!p?.foto || !p.titulo) return
    const color = [h.colorFondo, h.color].find((c): c is string => !!c && COLOR_SEGURO.test(c)) ?? POR_DEFECTO
    tarjetas.push({ ...p, foto: p.foto, clave: `${i}-${h.href}`, negocio: h.empresa, href: h.href, color, tinta: tintaDelEncabezado(color) })
  })
  return tarjetas
}

/**
 * La foto de un banner que la empresa armó. Si la confirmó «sin letras», o el formato ponía texto encima, es la suya.
 * Con «Solo imagen» la imagen ES el texto: se usa la foto limpia del destino, y sin ella no sale.
 */
export function fotoDeBannerPropio({
  formato,
  fotoSinLetras,
  imagenDelBanner,
  fotoLimpiaDelDestino,
}: {
  formato: string
  fotoSinLetras: boolean
  imagenDelBanner: string | null
  fotoLimpiaDelDestino: string | null
}): string | null {
  if (fotoSinLetras || formato !== 'SOLO_IMAGEN') return imagenDelBanner ?? fotoLimpiaDelDestino
  return fotoLimpiaDelDestino
}

const FECHA = new Intl.DateTimeFormat('es-DO', { day: 'numeric', month: 'long', timeZone: 'America/Santo_Domingo' })
/** «RD$1,200.00» → «RD$1,200». */
const corto = (precio: string) => precio.replace(/\.00(?=\D|$)/g, '')

/** La línea corta de una tarjeta automática: el precio (y el de antes), o hasta cuándo vale. */
export function lineaDePieza(p: {
  origen: 'PROMOCION' | 'CATALOGO' | 'OFERTA' | 'PLAN'
  precio: string | null
  precioAntes: string | null
  descuento: string | null
  vence: Date | null
}): string {
  if (p.precio && p.precioAntes) return `${corto(p.precio)}, antes ${corto(p.precioAntes)}`
  if (p.precio) return corto(p.precio)
  if (p.vence) return `Hasta el ${FECHA.format(p.vence)}`
  return p.descuento ?? ''
}

export function botonDePieza(origen: 'PROMOCION' | 'CATALOGO' | 'OFERTA' | 'PLAN', opciones: { servicio?: boolean; comida?: boolean } = {}): string {
  if (origen === 'PROMOCION' || origen === 'OFERTA') return 'Obtener'
  if (origen === 'CATALOGO') return opciones.servicio ? 'Reservar' : opciones.comida ? 'Pedir' : 'Ver'
  return 'Ver'
}
