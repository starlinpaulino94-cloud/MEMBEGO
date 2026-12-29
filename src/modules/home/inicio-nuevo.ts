/**
 * LAS REGLAS DEL INICIO DEL DISEÑO NUEVO (aprobado 2026-12-29). Puro: sin Prisma ni Next, para probarlo entero.
 *
 * El orden en pantalla: banners, categorías, «Tu membresía» con «Mis negocios», Relámpago, «Ofertas para ti», «Con descuento hoy»,
 * membresías recomendadas, negocios, experiencias e «Invita y gana».
 */
import { formatearPrecio } from '@/modules/catalog/formato'
import type { OfertaPublica } from '@/modules/deals/publico-nucleo'
import type { NegocioEnMiLista } from '@/modules/social/mis-negocios'
import type { TipoBloque } from './esquema'
import { porcentajeDeDescuento } from './tarjetas-cortas'
import type { HeroInicio, PromoNovedadItem } from './vista'

export const DIAS_RELAMPAGO = 7
export const MAX_RELAMPAGO = 5

const HORA = 3_600_000
const DIA = 24 * HORA

/** El precio sin los «.00» de adorno: «RD$450», pero «RD$450.50» se queda entero. */
export const precioCorto = (monto: string, moneda: string): string => formatearPrecio(monto, moneda).replace(/\.00$/, '')

/** El sello amarillo: «−25%», «−RD$100», «2×1». `null` cuando no hay descuento que anunciar. */
export function selloDeDescuento(texto: string | null): string | null {
  if (!texto || /^-?(RD\$)?0%?$/.test(texto)) return null
  if (texto.startsWith('-')) return `−${texto.slice(1)}`
  return texto.startsWith('RD$') ? `−${texto}` : texto
}

/** Lo que le queda a UNA oferta. Se redondea hacia abajo: nunca promete más tiempo del que hay. */
export function tiempoRestante(hasta: string, ahora: Date): string {
  const ms = Math.max(0, new Date(hasta).getTime() - ahora.getTime())
  const dias = Math.floor(ms / DIA)
  if (dias >= 1) return dias === 1 ? 'Queda 1 día' : `Quedan ${dias} días`
  const horas = Math.floor(ms / HORA)
  if (horas >= 1) return `Quedan ${horas} h`
  return `Quedan ${Math.max(1, Math.floor(ms / 60_000))} min`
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
      sello: selloDeDescuento(p.descuentoTexto), precio: p.precioTexto, precioAntes: null, hasta: p.vigenciaHasta,
    })
  }
  for (const o of ofertas) {
    if (!enPlazo(o.endsAt)) continue
    const porcentaje = porcentajeDeDescuento(o.precioAntes, o.precioAhora)
    todas.push({
      id: o.id, tipo: 'OFERTA', titulo: o.title, empresa: o.empresa.name, imagen: o.imageUrl, href: `/cliente/ofertas/${o.id}`,
      sello: porcentaje > 0 ? `−${porcentaje}%` : null,
      precio: precioCorto(o.precioAhora, o.currency),
      precioAntes: porcentaje > 0 ? precioCorto(o.precioAntes, o.currency) : null,
      hasta: o.endsAt,
    })
  }
  todas.sort((a, b) => new Date(a.hasta).getTime() - new Date(b.hasta).getTime())

  const enBanner = (o: OfertaRelampago) =>
    heroes.some((h) => h.href === o.href || (h.origen?.tipo === o.tipo && h.origen.id === o.id))
  const otras = todas.filter((o) => !enBanner(o))
  return (otras.length > 0 ? otras : todas).slice(0, MAX_RELAMPAGO)
}

export type BloqueOrdenable = Extract<TipoBloque, 'MEMBRESIAS' | 'DESTACADAS' | 'EXPERIENCIAS'>

/**
 * El orden de la mitad de abajo. Sin composición publicada manda el del diseño aprobado; si el negocio publicó la suya,
 * se respeta su orden. En los dos casos solo salen los bloques activos.
 */
export function ordenDeBloques(bloques: readonly TipoBloque[], publicada: boolean): BloqueOrdenable[] {
  const diseno: readonly BloqueOrdenable[] = ['MEMBRESIAS', 'DESTACADAS', 'EXPERIENCIAS']
  const esOrdenable = (t: TipoBloque): t is BloqueOrdenable => (diseno as readonly TipoBloque[]).includes(t)
  return publicada ? bloques.filter(esOrdenable) : diseno.filter((t) => bloques.includes(t))
}

export interface FilaDeNegocio {
  readonly id: string
  readonly nombre: string
  readonly href: string
  readonly logo: string | null
  readonly linea: string
  readonly etiqueta: 'Miembro' | 'Sigues' | 'Cliente'
}

/** Un pago que espera algo, o una membresía vencida: eso se dice antes que las ofertas. */
const PIDE_ATENCION = /pago|venció/

/** Las filas de «Mis negocios» del Inicio: primero donde hay membresía activa, y con el mismo texto que su pantalla. */
export function filasDeNegocios(negocios: readonly NegocioEnMiLista[], maximo = 3): FilaDeNegocio[] {
  const peso = (n: NegocioEnMiLista) => (n.estado.activa ? 2 : n.esCliente ? 1 : 0)
  return [...negocios]
    .sort((a, b) => peso(b) - peso(a))
    .slice(0, maximo)
    .map((n) => ({
      id: n.company.id,
      nombre: n.company.name,
      href: `/cliente/empresas/${n.company.slug}`,
      logo: n.company.logoUrl,
      linea:
        !PIDE_ATENCION.test(n.estado.texto) && n.ofertasParaMi > 0
          ? `${n.ofertasParaMi} ${n.ofertasParaMi === 1 ? 'oferta' : 'ofertas'} para ti`
          : n.estado.texto,
      etiqueta: n.estado.activa ? 'Miembro' : n.sigo ? 'Sigues' : 'Cliente',
    }))
}

export interface MembresiaDelInicio {
  readonly id: string
  readonly plan: string
  readonly empresa: string
  readonly imagen: string | null
  readonly uso: string
  /** ISO. `null` = sin fecha de vencimiento. */
  readonly vence: string | null
}

/**
 * Lo que dice debajo de un negocio. La lectura de siempre llama «Miembro» a quien solo es cliente: aquí «Miembro» es tener membresía
 * activa, igual que en «Mis negocios».
 */
export function etiquetaDeNegocio(relacion: string | null, esMiembro: boolean): string {
  if (esMiembro) return 'Miembro'
  if (relacion === 'Miembro') return 'Cliente'
  return relacion === 'Siguiendo' ? 'Sigues' : (relacion ?? 'Nuevo para ti')
}
