/**
 * LAS REGLAS DE BUSCAR Y EXPLORAR DEL DISEÑO NUEVO (fase 3). Puro: sin Prisma ni Next, para probarlo entero.
 *
 * Las sugerencias salen de nombres PÚBLICOS (productos, negocios y categorías). Nunca de promociones: una privada o exclusiva
 * no puede asomar por el buscador.
 */
import { rutaDeExcursion, rutaDeOfertaEnProducto } from '@/modules/comercio/rutas'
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

/** Cuántas letras hay que cambiar, quitar o poner para pasar de una palabra a la otra. */
function distancia(a: string, b: string): number {
  let fila = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const nueva = [i]
    for (let j = 1; j <= b.length; j++) nueva[j] = Math.min(fila[j] + 1, nueva[j - 1] + 1, fila[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    fila = nueva
  }
  return fila[b.length]
}

/** Lo mismo con las palabras mal escritas cambiadas por la más parecida de los nombres publicados. `null` si no hay nada que cambiar. */
export function corregirBusqueda(texto: string, nombres: readonly string[]): string | null {
  const enPalabras = (s: string) => normalizar(s).split(/[^a-z0-9]+/).filter(Boolean)
  const vocabulario = [...new Set(nombres.flatMap(enPalabras))].filter((w) => w.length > 3)
  let cambio = false
  const palabras = enPalabras(texto).map((t) => {
    if (t.length < 4 || vocabulario.some((w) => w.startsWith(t))) return t
    let mejor: string | null = null
    let tope = t.length > 6 ? 3 : 2
    for (const w of vocabulario) {
      if (w[0] !== t[0]) continue
      const d = distancia(t, w)
      if (d < tope) [tope, mejor] = [d, w]
    }
    if (mejor) cambio = true
    return mejor ?? t
  })
  return cambio ? palabras.join(' ') : null
}

export interface FiltrosDeBusqueda {
  /** slug de la categoría de negocio; vacío = todas. */
  readonly cat: string
  readonly desc: boolean
  readonly serv: boolean
  readonly disp: boolean
}

export const contarFiltros = (f: FiltrosDeBusqueda): number => [f.cat, f.desc, f.serv, f.disp].filter(Boolean).length

export function hrefDeBusqueda(q: string, f: FiltrosDeBusqueda): string {
  const qs = new URLSearchParams({ q })
  if (f.cat) qs.set('cat', f.cat)
  for (const clave of ['desc', 'serv', 'disp'] as const) if (f[clave]) qs.set(clave, '1')
  return `/cliente/buscar?${qs}`
}

export const pasaFiltros = (p: ProductoDelInicio, f: FiltrosDeBusqueda): boolean =>
  (!f.cat || p.categorias.includes(f.cat)) && (!f.desc || p.etiqueta !== null) && (!f.serv || p.servicio) && (!f.disp || !p.agotado)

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

/** Los nombres del orden en la columna de Explorar. «Más pedidos» sale solo cuando hay pedidos de verdad que contar. */
export const ordenesDeExplorar = (hayPedidos: boolean): readonly { id: OrdenDeCategoria; nombre: string }[] => [
  { id: 'rec', nombre: hayPedidos ? 'Más pedidos' : 'Recomendados' },
  { id: 'bajo', nombre: 'Menor precio' },
  { id: 'mejor', nombre: 'Mejor nota' },
]

/** Con menos de tres productos pedidos, «Lo más pedido» no diría nada cierto. */
export const MIN_PEDIDOS = 3
export const hayMasPedidos = (pedidos: Readonly<Record<string, number>>): boolean => Object.keys(pedidos).length >= MIN_PEDIDOS

export const ordenDe = (valor: unknown): OrdenDeCategoria => (ORDENES.some((o) => o.id === valor) ? (valor as OrdenDeCategoria) : 'rec')

/**
 * «Recomendados» respeta el orden en que llegan (lo más nuevo primero); con `pedidos`, va primero lo que
 * más se pide. «Menor precio» usa el precio que esa persona pagaría; lo que no tiene precio va al final. «Mejor calificados» usa la
 * calificación del negocio, que es la única que existe.
 */
export function ordenarProductos(
  productos: readonly ProductoDelInicio[],
  orden: OrdenDeCategoria,
  calificacionPorEmpresa: ReadonlyMap<string, number>,
  pedidos: Readonly<Record<string, number>> = {},
): ProductoDelInicio[] {
  const lista = [...productos]
  if (orden === 'rec') lista.sort((a, b) => (pedidos[b.id] ?? 0) - (pedidos[a.id] ?? 0))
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

/** La misma tarjeta de producto, más el motivo por el que el precio de oferta no es el suyo (ya la usó, es solo para nuevos…). */
export type TarjetaDeDescuento = ProductoDelInicio & { readonly nota: string | null }

export const SIN_TU_PRECIO = 'El precio de oferta no se aplica a tu compra'

/**
 * La tarjeta de una oferta con el precio de QUIEN MIRA (el mismo resumen que el carrito). Sin ese dato —negocio sin pedidos u
 * opción agotada— se enseña lo público y no se puede agregar desde la tarjeta. Al tocarla se abre el producto con la oferta.
 */
export function aTarjetaDeDescuento(
  o: {
    id: string; itemName: string; itemSlug: string; variantName: string; varianteId: string; currency: string; precioAntes: string
    precioAhora: string; imageUrl: string | null; empresa: { slug: string; name: string }; paraTi?: boolean
  },
  extra: {
    mio: { precio: string; oferta: { ahorro: string } | null; notaOferta: string | null } | undefined
    item: { type: string; imageUrl: string | null; categorias?: readonly string[] } | undefined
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
    id: `oferta-${o.id}`,
    nombre: o.variantName && o.variantName !== o.itemName ? `${o.itemName} · ${o.variantName}` : o.itemName,
    negocio: o.empresa.name,
    empresaSlug: o.empresa.slug,
    categorias: item?.categorias ?? [],
    imagen: o.imageUrl ?? item?.imageUrl ?? null,
    href: rutaDeOfertaEnProducto(o),
    precio: precioCorto(precio.toFixed(2), o.currency),
    monto: o.currency === 'DOP' ? precio : null,
    antes: rebajado ? precioCorto(antes.toFixed(2), o.currency) : null,
    etiqueta: o.paraTi ? 'Para ti' : porcentaje > 0 ? `-${porcentaje} %` : null,
    nota: sinSuPrecio ? (mio.notaOferta ?? SIN_TU_PRECIO) : null,
    servicio,
    varianteId: recibePedidos && mio && item && !servicio ? o.varianteId : null,
  }
}

/** Todo lo que hoy cuesta menos: las ofertas primero y, detrás, los productos con precio rebajado que ninguna oferta cubre. */
export function conDescuento(ofertas: readonly TarjetaDeDescuento[], productos: readonly ProductoDelInicio[]): TarjetaDeDescuento[] {
  const cubiertos = new Set(ofertas.map((o) => o.href.split('?')[0]))
  return [...ofertas, ...productos.filter((p) => p.etiqueta && !cubiertos.has(p.href)).map((p) => ({ ...p, nota: null }))]
}

/** Una excursión con la tarjeta de producto de la demo. Abre su ficha de siempre: allí se elige fecha y personas. */
export function excursionComoProducto(
  e: { id: string; nombre: string; slug: string; portadaUrl?: string | null; precioDesde?: number | null; moneda?: string; empresa?: { slug?: string; name: string } | null },
  categorias: readonly string[] = [],
): ProductoDelInicio | null {
  if (!e.empresa?.slug) return null
  const moneda = e.moneda ?? 'DOP'
  return {
    id: e.id,
    nombre: e.nombre,
    negocio: e.empresa.name,
    empresaSlug: e.empresa.slug,
    categorias,
    imagen: e.portadaUrl ?? null,
    href: rutaDeExcursion('app', e.empresa.slug, e.slug),
    precio: e.precioDesde != null ? precioCorto(e.precioDesde.toFixed(2), moneda) : null,
    monto: e.precioDesde != null && moneda === 'DOP' ? e.precioDesde : null,
    antes: null,
    etiqueta: null,
    servicio: true,
    varianteId: null,
  }
}

/**
 * QUÉ OFERTA ENSEÑA LA FICHA Y CÓMO SE OBTIENE. La que la persona tocó manda sobre la mejor, salvo que no le toque (ya la usó, es
 * solo para nuevos): entonces la ficha dice por qué y vende al precio que sí le toca.
 *
 * `comoCupon` = el botón de abajo crea el cupón («Obtener oferta», o «Reservar por…» si hay agenda), porque el carrito no la aplicaría: el negocio no vende por
 * el carrito, el servicio se reserva en la agenda, viene de una campaña (el mérito solo viaja en el cupón) o el carrito usa otra.
 */
export function ofertaEnLaFicha<O extends { id: string; varianteId: string; ahorro: string }>(d: {
  pedida: O | null
  mejor: O | null
  precios: Readonly<Record<string, { oferta: { ahorro: string } | null; notaOferta: string | null }>>
  vendePorCarrito: boolean
  reservaEnAgenda: boolean
  deCampana: boolean
}): { oferta: O | null; comoCupon: boolean } {
  const enElCarrito = (o: O) => d.precios[o.varianteId]?.oferta?.ahorro === o.ahorro
  const leToca = (o: O) => enElCarrito(o) || !d.precios[o.varianteId]?.notaOferta
  const oferta = d.pedida && leToca(d.pedida) ? d.pedida : d.mejor
  if (!oferta) return { oferta: null, comoCupon: false }
  return { oferta, comoCupon: !d.vendePorCarrito || d.reservaEnAgenda || (d.deCampana && oferta.id === d.pedida?.id) || !enElCarrito(oferta) }
}

/** Con qué precio reserva cada opción de un servicio: el cupón que la persona ya tiene, o la oferta que se obtiene al tocar. */
export interface OfertaAlReservar {
  readonly precio: string
  readonly dealId: string
  /** El pedido del cupón que ya tiene. Sin él, el botón obtiene la oferta primero. */
  readonly cuponId?: string
  readonly sucursales: readonly { id: string; nombre: string }[]
}

/**
 * `ofertas` va de más barata a más cara y solo trae las que le tocan a la persona. La que se enseña arriba (`oferta`) manda en su
 * opción; un cupón ya obtenido gana a cualquier oferta que no sea más barata: es la misma, y no se obtiene dos veces.
 */
export function ofertasAlReservar<
  O extends { id: string; varianteId: string; precioAhora: string; sucursales: readonly { id: string; nombre: string }[] },
  C extends { pedidoId: string; dealId: string; varianteId: string; precio: string },
>(d: { oferta: O | null; ofertas: readonly O[]; cupones: readonly C[] }): { porVariante: Record<string, OfertaAlReservar>; cupon: C | null } {
  const porVariante: Record<string, OfertaAlReservar> = {}
  for (const o of [...(d.oferta ? [d.oferta] : []), ...d.ofertas]) porVariante[o.varianteId] ??= { precio: o.precioAhora, dealId: o.id, sucursales: o.sucursales }
  let cupon: C | null = null
  for (const c of d.cupones) {
    const otra = porVariante[c.varianteId]
    if (otra && (otra.cuponId || (otra.dealId !== c.dealId && Number(otra.precio) < Number(c.precio)))) continue
    porVariante[c.varianteId] = { precio: c.precio, dealId: c.dealId, cuponId: c.pedidoId, sucursales: [] }
    // Arriba se enseña el cupón, salvo que la oferta que se tocó sea de otra opción o más barata.
    if (!cupon && (!d.oferta || d.oferta.varianteId === c.varianteId)) cupon = c
  }
  return { porVariante, cupon }
}

/** Lo que lleva corazón y se guarda en `productos_guardados`. Las promociones tienen el suyo desde antes. */
export type TipoGuardado = 'producto' | 'excursion'
export const esTipoGuardado = (v: unknown): v is TipoGuardado => v === 'producto' || v === 'excursion'

/** Una promoción guardada con la tarjeta de producto de la demo. Al tocarla se abre la promoción. */
export function promocionComoProducto(
  p: { id: string; titulo: string; imagenUrl: string | null; company: { name: string; slug: string } },
  precio: number | undefined,
): ProductoDelInicio {
  return {
    id: p.id,
    nombre: p.titulo,
    negocio: p.company.name,
    empresaSlug: p.company.slug,
    categorias: [],
    imagen: p.imagenUrl,
    href: `/cliente/promociones/${p.id}`,
    precio: precio === undefined ? null : precio > 0 ? precioCorto(precio.toFixed(2), 'DOP') : 'Gratis',
    monto: precio ?? null,
    antes: null,
    etiqueta: null,
    servicio: false,
    varianteId: null,
  }
}
