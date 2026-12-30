/**
 * LAS REGLAS DEL INICIO DEL DISEÑO NUEVO (aprobado 2026-12-29). Puro: sin Prisma ni Next, para probarlo entero.
 *
 * El orden es el de la demo (docs/rediseno/INICIO-IGUAL-A-LA-DEMO.md): portada, categorías, Relámpago, «Tu membresía», la foto
 * destacada, «Menos de RD$600», negocios cerca y «Elegido para ti». Lo que la demo no enseña no va en el Inicio.
 */
import { rutaDeOfertaEnProducto } from '@/modules/comercio/rutas'
import { formatearPrecio, urlImagenCatalogo } from '@/modules/catalog/formato'
import type { OfertaPublica } from '@/modules/deals/publico-nucleo'
import { porcentajeDeDescuento } from './tarjetas-cortas'
import type { HeroInicio, PromoNovedadItem } from './vista'

export const DIAS_RELAMPAGO = 7
export const MAX_RELAMPAGO = 5

const DIA = 24 * 3_600_000

/** El precio sin los «.00» de adorno: «RD$450», pero «RD$450.50» se queda entero. */
export const precioCorto = (monto: string, moneda: string): string => formatearPrecio(monto, moneda).replace(/\.00$/, '')

/** El sello amarillo: «−25%», «−RD$100», «2×1». `null` cuando no hay descuento que anunciar. */
export function selloDeDescuento(texto: string | null): string | null {
  if (!texto || /^-?(RD\$)?0%?$/.test(texto)) return null
  if (texto.startsWith('-')) return `−${texto.slice(1)}`
  return texto.startsWith('RD$') ? `−${texto}` : texto
}

/** «HH», «MM» y «SS» hasta una fecha. Las horas pasan de 24 cuando falta más de un día; vencida, se queda en cero. */
export function partesDelReloj(hasta: string, ahora: number): [string, string, string] {
  const s = Math.max(0, Math.floor((new Date(hasta).getTime() - ahora) / 1000))
  const dos = (n: number) => String(n).padStart(2, '0')
  return [dos(Math.floor(s / 3600)), dos(Math.floor(s / 60) % 60), dos(s % 60)]
}

export interface OfertaRelampago {
  readonly id: string
  readonly tipo: 'PROMOCION' | 'OFERTA'
  readonly titulo: string
  readonly empresa: string
  readonly imagen: string | null
  readonly href: string
  readonly sello: string | null
  readonly precio: string | null
  /** El precio anterior, solo cuando existe de verdad (ofertas sobre el catálogo). */
  readonly precioAntes: string | null
  /** Qué parte del cupo ya se obtuvo, de 1 a 100. `null` cuando no hay ese dato: no se inventa. */
  readonly vendido: number | null
  readonly hasta: string
}

/**
 * Las ofertas que vencen en 7 días o menos, la que antes vence primero. Las que ya salen en un banner se dejan fuera
 * mientras haya otras que enseñar.
 */
export function relampagoDelInicio({
  promos,
  ofertas,
  heroes,
  ahora,
}: {
  promos: readonly PromoNovedadItem[]
  ofertas: readonly OfertaPublica[]
  heroes: readonly Pick<HeroInicio, 'href' | 'origen'>[]
  ahora: Date
}): OfertaRelampago[] {
  const limite = ahora.getTime() + DIAS_RELAMPAGO * DIA
  const enPlazo = (hasta: string | null): hasta is string => {
    if (!hasta) return false
    const t = new Date(hasta).getTime()
    return t > ahora.getTime() && t <= limite
  }

  const todas: OfertaRelampago[] = []
  for (const p of promos) {
    if (p.agotada || !enPlazo(p.vigenciaHasta)) continue
    todas.push({
      id: p.id, tipo: 'PROMOCION', titulo: p.titulo, empresa: p.empresa.nombre, imagen: p.imagenUrl, href: p.href,
      sello: selloDeDescuento(p.descuentoTexto), precio: p.precioTexto, precioAntes: null, vendido: null, hasta: p.vigenciaHasta,
    })
  }
  for (const o of ofertas) {
    if (!enPlazo(o.endsAt)) continue
    const porcentaje = porcentajeDeDescuento(o.precioAntes, o.precioAhora)
    todas.push({
      id: o.id, tipo: 'OFERTA', titulo: o.title, empresa: o.empresa.name, imagen: o.imageUrl, href: rutaDeOfertaEnProducto(o),
      sello: porcentaje > 0 ? `−${porcentaje}%` : null,
      precio: precioCorto(o.precioAhora, o.currency),
      precioAntes: porcentaje > 0 ? precioCorto(o.precioAntes, o.currency) : null,
      vendido: o.vendido ?? null,
      hasta: o.endsAt,
    })
  }
  todas.sort((a, b) => new Date(a.hasta).getTime() - new Date(b.hasta).getTime())

  const enBanner = (o: OfertaRelampago) =>
    heroes.some((h) => h.href === o.href || (h.origen?.tipo === o.tipo && h.origen.id === o.id))
  const otras = todas.filter((o) => !enBanner(o))
  return (otras.length > 0 ? otras : todas).slice(0, MAX_RELAMPAGO)
}

export interface MembresiaDelInicio {
  readonly id: string
  readonly plan: string
  readonly empresa: string
  readonly imagen: string | null
  readonly ilimitada: boolean
  /** Usos que trae el plan y los que quedan (con los de bono). */
  readonly incluidos: number
  readonly restantes: number
  readonly unidad: 'lavado' | 'uso'
}

export const MAX_SELLOS = 8

/** Los sellos de la tarjeta (usados primero) y la frase de abajo. Ilimitada o sin usos declarados: sin sellos. */
export function sellosDeMembresia(m: Pick<MembresiaDelInicio, 'ilimitada' | 'incluidos' | 'restantes' | 'unidad'>): { sellos: boolean[]; texto: string } {
  if (m.ilimitada) return { sellos: [], texto: 'Uso ilimitado' }
  if (m.incluidos <= 0) return { sellos: [], texto: 'Membresía activa' }
  const usados = Math.max(0, m.incluidos - m.restantes)
  const sellos = Array.from({ length: Math.min(m.incluidos, MAX_SELLOS) }, (_, i) => i < usados)
  if (m.restantes <= 0) return { sellos, texto: `Sin ${m.unidad}s disponibles` }
  return { sellos, texto: m.restantes === 1 ? `Te queda 1 ${m.unidad}` : `Te quedan ${m.restantes} ${m.unidad}s` }
}

export interface ProductoDelInicio {
  readonly id: string
  readonly nombre: string
  readonly negocio: string
  readonly empresaSlug: string
  readonly categorias: readonly string[]
  readonly imagen: string | null
  readonly href: string
  /** Ya formateado y con la oferta que le toca a esta persona. */
  readonly precio: string | null
  /** Para filtrar «Menos de RD$600». `null` = sin precio en pesos. */
  readonly monto: number | null
  readonly antes: string | null
  /** «-15 %» o «Precio Membego». */
  readonly etiqueta: string | null
  readonly servicio: boolean
  readonly agotado?: true
  /** La variante que se agrega desde la tarjeta. `null` = hay que abrir la ficha. */
  readonly varianteId: string | null
}

export function aProductoDelInicio(
  item: {
    id: string; name: string; type: string; currency: string; imageUrl: string | null; priceFrom: string | null; hasVariants: boolean
    company: { slug: string; name: string }; origen: string; disponibilidad: string
    varianteId: string | null; opciones: number; categorias: string[]
    variants?: readonly { id: string; compareAtPrice: string | null }[]
  },
  href: string,
  mio: { precio: string; oferta: { ahorro: string } | null } | null,
): ProductoDelInicio {
  const servicio = item.type === 'SERVICE'
  const base = item.priceFrom === null ? null : Number(item.priceFrom)
  const monto = mio ? Number(mio.precio) : base
  const tachado = mio?.oferta && base !== null && monto !== null && monto < base ? base : Number(item.variants?.find((v) => v.id === item.varianteId)?.compareAtPrice ?? NaN)
  const rebajado = monto !== null && Number.isFinite(tachado) && tachado > monto
  const porcentaje = rebajado ? Math.round((1 - monto! / tachado) * 100) : 0
  const elegir = item.opciones !== 1
  return {
    id: item.id,
    nombre: item.name,
    negocio: item.company.name,
    empresaSlug: item.company.slug,
    categorias: item.categorias,
    imagen: item.imageUrl,
    href,
    precio: monto === null ? null : `${elegir && item.hasVariants ? 'Desde ' : ''}${precioCorto(monto.toFixed(2), item.currency)}`,
    monto: item.currency === 'DOP' ? monto : null,
    antes: rebajado ? precioCorto(tachado.toFixed(2), item.currency) : null,
    etiqueta: porcentaje > 0 ? `-${porcentaje} %` : item.origen === 'SUPPLY' ? 'Precio Membego' : null,
    servicio,
    ...(item.disponibilidad === 'AGOTADO' ? { agotado: true as const } : {}),
    // Los servicios se reservan en su ficha, y lo que tiene opciones se elige allí.
    varianteId: !servicio && !elegir && item.origen === 'EMPRESA' && item.disponibilidad !== 'AGOTADO' ? item.varianteId : null,
  }
}

export const MENOS_DE = 600

/** Los tres primeros productos con foto por debajo del tope, para la rejilla. Menos de tres no llenan la forma. */
export function menosDe(productos: readonly ProductoDelInicio[], tope = MENOS_DE): ProductoDelInicio[] {
  const lista = productos.filter((p) => p.imagen && p.precio && p.monto !== null && p.monto < tope).slice(0, 3)
  return lista.length === 3 ? lista : []
}

export interface PedidoDelInicio {
  readonly id: string
  readonly texto: string
  /** Avance de la barra, de 0 a 100. */
  readonly avance: number
  readonly imagen: string | null
}

const PASOS: Record<string, [string, number]> = {
  CREATED: ['espera confirmación', 12],
  AWAITING_MERCHANT: ['espera confirmación', 12],
  IN_PROGRESS: ['prepara tu pedido', 42],
  READY: ['tiene tu pedido listo', 100],
}

export function pedidoEnCamino(p: { id: string; status: string; empresa: string; logo: string | null; foto: { path: string; variantesBase?: string | null } | null }): PedidoDelInicio | null {
  const paso = PASOS[p.status]
  if (!paso) return null
  return { id: p.id, texto: `${p.empresa} ${paso[0]}`, avance: paso[1], imagen: (p.foto && urlImagenCatalogo(p.foto, 'tarjeta')) || p.logo }
}
