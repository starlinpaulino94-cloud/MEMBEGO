/**
 * LAS REGLAS DE BUSCAR Y EXPLORAR DEL DISEÑO NUEVO (fase 3). Puro: sin Prisma ni Next, para probarlo entero.
 *
 * Las sugerencias salen de nombres PÚBLICOS (productos, negocios y categorías). Nunca de promociones: una privada o exclusiva
 * no puede asomar por el buscador.
 */
import { precioCorto, type ProductoDelInicio } from '@/modules/home/inicio-nuevo'

export const MAX_SUGERENCIAS = 8
export const MAX_RECIENTES = 12
export const MAX_VISTOS = 30

/** Sin mayúsculas ni acentos: «Pantalón» y «pantalon» son lo mismo al sugerir. */
export const normalizar = (s: string): string => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim()

export interface NombreConFoto {
  readonly nombre: string
  readonly imagen: string | null
}

/** Las frases que completan lo escrito: primero las que empiezan así y luego las que tienen una palabra que empieza así. */
export function sugerencias(texto: string, nombres: readonly string[]): string[] {
  const q = normalizar(texto)
  if (!q) return []
  const vistas = new Set<string>([q])
  const alPrincipio: string[] = []
  const dentro: string[] = []
  for (const nombre of nombres) {
    // «Jeans rectos, tiro alto» se sugiere como «jeans rectos».
    const frase = nombre.split(',')[0].trim().toLowerCase()
    const n = normalizar(frase)
    if (!n || vistas.has(n)) continue
    if (n.startsWith(q)) alPrincipio.push(frase)
    else if (n.includes(` ${q}`)) dentro.push(frase)
    else continue
    vistas.add(n)
  }
  return [...alPrincipio, ...dentro].slice(0, MAX_SUGERENCIAS)
}

/** La sugerencia partida en trozos: lo que la persona ya escribió va normal y lo que falta, en negrita. */
export function partesDeSugerencia(frase: string, texto: string): { texto: string; negrita: boolean }[] {
  const n = normalizar(frase)
  const q = normalizar(texto)
  const inicio = n.startsWith(q) ? 0 : n.indexOf(` ${q}`) + 1
  // Sin coincidencia (o si quitar acentos cambió el largo) va entera en negrita.
  if (!q || n.length !== frase.length || (inicio === 0 && !n.startsWith(q))) return [{ texto: frase, negrita: true }]
  return [
    { texto: frase.slice(0, inicio), negrita: true },
    { texto: frase.slice(inicio, inicio + q.length), negrita: false },
    { texto: frase.slice(inicio + q.length), negrita: true },
  ].filter((p) => p.texto !== '')
}

/** La foto de un reciente: la del primer producto cuyo nombre tiene todas sus palabras. Sin ninguno, la lupa. */
export function fotoDeBusqueda(termino: string, nombres: readonly NombreConFoto[]): string | null {
  const palabras = normalizar(termino).split(/\s+/).filter(Boolean)
  if (palabras.length === 0) return null
  return nombres.find((p) => p.imagen && palabras.every((w) => normalizar(p.nombre).includes(w)))?.imagen ?? null
}

/** Lo último va primero, sin repetidos (aunque cambien mayúsculas o acentos). */
export function alFrente(lista: readonly string[], valor: string, maximo: number): string[] {
  const v = valor.trim()
  if (!v) return [...lista]
  return [v, ...lista.filter((x) => normalizar(x) !== normalizar(v))].slice(0, maximo)
}

export type OrdenDeCategoria = 'rec' | 'bajo' | 'mejor'

export const ORDENES: readonly { id: OrdenDeCategoria; nombre: string }[] = [
  { id: 'rec', nombre: 'Recomendados' },
  { id: 'bajo', nombre: 'Menor precio' },
  { id: 'mejor', nombre: 'Mejor calificados' },
]

export const ordenDe = (valor: unknown): OrdenDeCategoria => (ORDENES.some((o) => o.id === valor) ? (valor as OrdenDeCategoria) : 'rec')

/**
 * «Recomendados» respeta el orden en que llegan (lo más nuevo primero). «Menor precio» usa el precio que esa persona pagaría;
 * lo que no tiene precio va al final. «Mejor calificados» usa la calificación del negocio, que es la única que existe.
 */
export function ordenarProductos(
  productos: readonly ProductoDelInicio[],
  orden: OrdenDeCategoria,
  calificacionPorEmpresa: ReadonlyMap<string, number>,
): ProductoDelInicio[] {
  const lista = [...productos]
  if (orden === 'bajo') lista.sort((a, b) => (a.monto ?? Infinity) - (b.monto ?? Infinity))
  if (orden === 'mejor') lista.sort((a, b) => (calificacionPorEmpresa.get(b.empresaSlug) ?? 0) - (calificacionPorEmpresa.get(a.empresaSlug) ?? 0))
  return lista
}

/** «4.7 de 5 · Bávaro». Sin calificaciones no se inventa nada: queda la ciudad. */
export function lineaDeNegocio(calificacion: number | null | undefined, ciudad: string | null | undefined): string {
  const nota = calificacion && calificacion > 0 ? `${Number(calificacion).toFixed(1)} de 5` : null
  return [nota, ciudad].filter(Boolean).join(' · ')
}

// ── Ofertas: la tarjeta de «Con descuento hoy» ─────────────────────────────

export interface TarjetaDeDescuento {
  readonly id: string
  /** El título de la oferta: nombra la tarjeta para quien usa lector de pantalla. */
  readonly titulo: string
  readonly nombre: string
  readonly negocio: string
  readonly empresaSlug: string
  readonly imagen: string | null
  readonly href: string
  readonly precio: string
  readonly antes: string | null
  readonly etiqueta: string | null
  /** Por qué el precio de oferta no es el suyo (ya la usó, es solo para nuevos…). */
  readonly nota: string | null
  readonly paraTi: boolean
  readonly servicio: boolean
  /** La opción que se agrega desde la tarjeta. `null` = hay que abrir la oferta. */
  readonly varianteId: string | null
}

export const SIN_TU_PRECIO = 'El precio de oferta no se aplica a tu compra'

/**
 * La tarjeta de una oferta con el precio de QUIEN MIRA (el mismo resumen que el carrito). Sin ese dato —negocio sin pedidos u
 * opción agotada— se enseña lo público y no se puede agregar desde la tarjeta.
 */
export function aTarjetaDeDescuento(
  o: {
    id: string; title: string; itemName: string; variantName: string; varianteId: string; currency: string; precioAntes: string
    precioAhora: string; imageUrl: string | null; empresa: { slug: string; name: string }; paraTi?: boolean
  },
  extra: {
    mio: { precio: string; oferta: { ahorro: string } | null; notaOferta: string | null } | undefined
    item: { type: string; imageUrl: string | null } | undefined
    recibePedidos: boolean
  },
): TarjetaDeDescuento {
  const { mio, item, recibePedidos } = extra
  const sinSuPrecio = mio !== undefined && !mio.oferta
  const precio = Number(mio?.precio ?? o.precioAhora)
  const antes = Number(o.precioAntes)
  const rebajado = !sinSuPrecio && antes > precio
  const porcentaje = rebajado ? Math.round((1 - precio / antes) * 100) : 0
  const servicio = item?.type === 'SERVICE'
  return {
    id: o.id,
    titulo: o.title,
    nombre: o.variantName && o.variantName !== o.itemName ? `${o.itemName} · ${o.variantName}` : o.itemName,
    negocio: o.empresa.name,
    empresaSlug: o.empresa.slug,
    imagen: o.imageUrl ?? item?.imageUrl ?? null,
    href: `/cliente/ofertas/${encodeURIComponent(o.id)}`,
    precio: precioCorto(precio.toFixed(2), o.currency),
    antes: rebajado ? precioCorto(antes.toFixed(2), o.currency) : null,
    etiqueta: porcentaje > 0 ? `-${porcentaje} %` : null,
    nota: sinSuPrecio ? (mio.notaOferta ?? SIN_TU_PRECIO) : null,
    paraTi: o.paraTi === true,
    servicio,
    varianteId: recibePedidos && mio && item && !servicio ? o.varianteId : null,
  }
}
