/**
 * EL CARRITO DEL DISEÑO NUEVO · parte pura (fase 4, entrega 4.2). Sin Prisma ni Next: la usan la pantalla y las pruebas.
 *
 * El carrito sigue siendo el de siempre (`domain.ts`, la misma clave del navegador). Lo nuevo es lo que se ELIGE para pedir ahora, que se
 * guarda aparte: así apagar el diseño nuevo no pierde ni cambia nada del carrito.
 */
import { elegirPorAhorro } from '@/modules/deals/elegir'
import { agregar, lineasDe, MAX_CANTIDAD_POR_LINEA, type Carrito, type MetodoCheckout } from './domain'

export interface OpcionDeArticulo {
  readonly id: string
  readonly nombre: string
  readonly disponible: boolean
}

/** Una oferta que esta persona puede usar hoy en el producto. Rebaja UNA sola unidad. */
export interface OfertaPosible {
  readonly dealId: string
  readonly ahorro: number
  readonly dias: number
  readonly termina: string | null
  /** «Solo clientes nuevos»: en un pedido entra una. */
  readonly soloNuevos: boolean
}

/** Lo que el servidor sabe de un renglón. Todo es de HOY y para quien mira. */
export interface ArticuloDelCarrito {
  readonly itemId: string
  readonly nombre: string
  /** El nombre de la opción elegida; `null` si el producto solo tiene una. */
  readonly opcion: string | null
  /** Las opciones entre las que se puede cambiar. Vacía si solo hay una. */
  readonly opciones: readonly OpcionDeArticulo[]
  readonly imagen: string | null
  readonly href: string
  readonly servicio: boolean
  readonly categoria: string | null
  readonly moneda: string
  /** Precio de catálogo de una unidad. */
  readonly precio: number
  /** El «antes» que puso el negocio, si es mayor que el precio. */
  readonly antes: number | null
  readonly ofertas: readonly OfertaPosible[]
  /** Por qué la oferta anunciada no le aplica a esta persona. */
  readonly nota: string | null
  /** Las que se pueden pedir juntas (la sucursal que más tiene). `null` = el negocio no lleva la cuenta. */
  readonly quedan: number | null
}

export interface RenglonAlDetalle {
  readonly varianteId: string
  /** `null` = ya no se vende. No se dice qué era: un código conocido no sirve para leer algo que dejó de ser público. */
  readonly articulo: ArticuloDelCarrito | null
  /** Por qué no se puede pedir, o `null` si sí. */
  readonly problema: string | null
}

export interface TiendaAlDetalle {
  readonly slug: string
  /** `null` = el negocio no está a la vista o no recibe pedidos. */
  readonly nombre: string | null
  readonly renglones: readonly RenglonAlDetalle[]
}

/** El artículo con la oferta que de verdad le toca junto a lo demás que se pide. */
export interface ArticuloConPrecio extends ArticuloDelCarrito {
  readonly oferta: OfertaPosible | null
}

/** Un renglón del carrito con todo lo que hace falta para pintarlo. */
export interface Fila {
  readonly slug: string
  readonly varianteId: string
  readonly cantidad: number
  readonly articulo: ArticuloConPrecio | null
  readonly problema: string | null
}

export const NO_DISPONIBLE = 'Ya no está disponible'

export const sePuedePedir = (f: Pick<Fila, 'articulo' | 'problema'>): boolean => f.articulo !== null && f.problema === null

const centavos = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100

/**
 * Lo que vale un renglón: la MISMA cuenta que hace el servidor al pagar (precio por cantidad, menos la oferta de una unidad). `normal` es
 * lo tachado: con oferta, el precio de catálogo; sin ella, el «antes» del negocio, igual que en su tarjeta.
 */
export function cuentaDeFila(a: ArticuloConPrecio, cantidad: number): { normal: number; paga: number; porcentaje: number } {
  const normal = centavos((a.oferta ? a.precio : (a.antes ?? a.precio)) * cantidad)
  const paga = centavos(a.precio * cantidad - (a.oferta?.ahorro ?? 0))
  return { normal, paga, porcentaje: normal > paga ? Math.round((1 - paga / normal) * 100) : 0 }
}

/** Lo que cuesta hoy una unidad con la mejor oferta que tiene, para decir si bajó o subió desde que entró al carrito. */
export const precioDeUna = (a: ArticuloDelCarrito): number => centavos(a.precio - Math.max(0, ...a.ofertas.map((o) => o.ahorro)))

export interface TotalPorMoneda {
  readonly moneda: string
  readonly normal: number
  readonly paga: number
}

/** La suma de lo elegido. Dos monedas no se suman: cada una lleva su total. */
export function totales(filas: readonly Fila[]): TotalPorMoneda[] {
  const porMoneda = new Map<string, { normal: number; paga: number }>()
  for (const f of filas) {
    if (!f.articulo) continue
    const c = cuentaDeFila(f.articulo, f.cantidad)
    const t = porMoneda.get(f.articulo.moneda) ?? { normal: 0, paga: 0 }
    porMoneda.set(f.articulo.moneda, { normal: centavos(t.normal + c.normal), paga: centavos(t.paga + c.paga) })
  }
  return [...porMoneda].map(([moneda, t]) => ({ moneda, ...t }))
}

export const unidades = (filas: readonly { cantidad: number }[]): number => filas.reduce((s, f) => s + f.cantidad, 0)

type SinOferta = Omit<Fila, 'articulo'> & { readonly articulo: ArticuloDelCarrito | null }

/**
 * Pone a cada renglón la oferta que le toca, con la regla que cobra (`elegirPorAhorro`), negocio por negocio. Lo elegido se calcula junto,
 * que es como se va a pedir; lo que se quedó fuera, solo: lo que costaría si se pidiera nada más eso.
 */
export function ponerOfertas(filas: readonly SinOferta[], elegida: (f: SinOferta) => boolean = () => true): Fila[] {
  const aplicadas = new Map<string, OfertaPosible>()
  const grupos = new Map<string, SinOferta[]>()
  for (const f of filas) {
    // Lo que no se puede pedir tampoco gasta la oferta de los demás.
    const clave = elegida(f) && f.problema === null ? f.slug : `${f.slug} ${f.varianteId}`
    grupos.set(clave, [...(grupos.get(clave) ?? []), f])
  }
  for (const g of grupos.values()) {
    const candidatas = g.flatMap((f) => (f.articulo?.ofertas ?? []).map((o) => ({ ...o, varianteId: f.varianteId })))
    for (const [id, o] of elegirPorAhorro(candidatas, (a, b) => a.ahorro - b.ahorro)) aplicadas.set(id, o)
  }
  return filas.map((f) => ({ ...f, articulo: f.articulo && { ...f.articulo, oferta: aplicadas.get(f.varianteId) ?? null } }))
}

/**
 * El carrito guardado junto con lo que respondió el servidor. Lo que todavía no se preguntó no sale; lo que se preguntó (`preguntados`) y
 * no volvió ya no existe, y sale como no disponible para poder quitarlo.
 */
export function armarFilas(carrito: Carrito, tiendas: readonly TiendaAlDetalle[], preguntados: ReadonlySet<string>, fuera: readonly string[] = []): Fila[] {
  const detalle = new Map(tiendas.flatMap((t) => t.renglones.map((r) => [r.varianteId, r] as const)))
  const filas = Object.keys(carrito.negocios).flatMap((slug) =>
    lineasDe(carrito, slug).flatMap((l): SinOferta[] => {
      const r = detalle.get(l.varianteId)
      if (!r && !preguntados.has(l.varianteId)) return []
      return [{ slug, varianteId: l.varianteId, cantidad: l.cantidad, articulo: r?.articulo ?? null, problema: r ? r.problema : NO_DISPONIBLE }]
    })
  )
  return ponerOfertas(filas, (f) => !fuera.includes(f.varianteId))
}

/** «Quedan 7», como la demo: con menos de once. */
export function textoDeExistencias(quedan: number | null): string | null {
  if (quedan === null || quedan >= 11) return null
  if (quedan <= 0) return 'Agotado'
  return quedan === 1 ? 'Queda 1' : `Quedan ${quedan}`
}

/** Hasta cuántas se pueden elegir: las que hay, o el tope de siempre. Nunca menos de las que ya tiene puestas. */
export const topeDeCantidad = (quedan: number | null, cantidad: number): number =>
  Math.max(cantidad, Math.min(MAX_CANTIDAD_POR_LINEA, Math.max(1, quedan ?? MAX_CANTIDAD_POR_LINEA)))

const DIA = 24 * 3_600_000
/** Los avisos de «Antes de que se acabe»: solo con existencias y fechas de verdad, dos de cada uno. */
export function avisosDelCarrito(filas: readonly Fila[], ahora: number): string[] {
  const vivas = filas.filter(sePuedePedir).map((f) => f.articulo!)
  const corto = (a: ArticuloConPrecio) => a.nombre.split(',')[0]!.trim()
  const pocas = vivas.filter((a) => a.quedan !== null && a.quedan < 6).slice(0, 2)
  const terminan = vivas
    .flatMap((a) => (a.oferta?.termina ? [{ a, en: new Date(a.oferta.termina).getTime() }] : []))
    .filter((x) => x.en > ahora && x.en - ahora <= 7 * DIA)
    .sort((x, y) => x.en - y.en)
    .slice(0, 2)
  return [
    ...pocas.map((a) => `${textoDeExistencias(a.quedan)} de ${corto(a)}`),
    ...terminan.map((x) => `El precio de ${corto(x.a)} termina el ${new Date(x.en).toLocaleDateString('es-DO', { day: 'numeric', month: 'short', timeZone: 'America/Santo_Domingo' })}`),
  ]
}

// ── Qué se pide ahora ────────────────────────────────────────────────────────

export const CLAVE_ELECCION = 'mg_carrito_eleccion_v1'

export interface Eleccion {
  /** Lo que se queda en el carrito pero NO se pide ahora. Lo demás está elegido, así que un producto nuevo entra elegido. */
  readonly fuera: readonly string[]
  /** El precio de una unidad la primera vez que se vio en el carrito. */
  readonly precios: Readonly<Record<string, number>>
}

const SIN_ELECCION: Eleccion = { fuera: [], precios: {} }
const MAX_RECORDADOS = 300
const ID = /^[A-Za-z0-9_-]{1,64}$/

/** Lee lo guardado sin confiar en ello, igual que el carrito. */
export function leerEleccion(crudo: string | null): Eleccion {
  if (!crudo) return SIN_ELECCION
  let v: unknown
  try {
    v = JSON.parse(crudo)
  } catch {
    return SIN_ELECCION
  }
  if (typeof v !== 'object' || v === null) return SIN_ELECCION
  const { fuera, precios } = v as { fuera?: unknown; precios?: unknown }
  return {
    fuera: Array.isArray(fuera) ? [...new Set(fuera.filter((x): x is string => typeof x === 'string' && ID.test(x)))].slice(0, MAX_RECORDADOS) : [],
    precios:
      typeof precios === 'object' && precios !== null && !Array.isArray(precios)
        ? Object.fromEntries(Object.entries(precios).filter(([k, n]) => ID.test(k) && typeof n === 'number' && Number.isFinite(n) && n >= 0).slice(0, MAX_RECORDADOS))
        : {},
  }
}

export function elegir(e: Eleccion, varianteIds: readonly string[], si: boolean): Eleccion {
  const fuera = new Set(e.fuera)
  for (const id of varianteIds) if (si) fuera.delete(id)
  else fuera.add(id)
  return { ...e, fuera: [...fuera] }
}

/** «Comprar»: se pide solo eso; lo demás se queda en el carrito. */
export function elegirSolo(e: Eleccion, carrito: Carrito, varianteId: string): Eleccion {
  const todas = Object.values(carrito.negocios).flatMap((ls) => ls.map((l) => l.varianteId))
  return { ...e, fuera: todas.filter((id) => id !== varianteId) }
}

/** Anota el precio de lo que entra y olvida lo que ya no está. Devuelve el mismo objeto si no hay nada que cambiar. */
export function anotarPrecios(e: Eleccion, filas: readonly Fila[], carrito: Carrito): Eleccion {
  const enCarrito = new Set(Object.values(carrito.negocios).flatMap((ls) => ls.map((l) => l.varianteId)))
  const precios = Object.fromEntries(Object.entries(e.precios).filter(([id]) => enCarrito.has(id)))
  const nuevos = filas.filter((f) => f.articulo && precios[f.varianteId] === undefined && enCarrito.has(f.varianteId))
  for (const f of nuevos) precios[f.varianteId] = precioDeUna(f.articulo!)
  const fuera = e.fuera.filter((id) => enCarrito.has(id))
  if (nuevos.length === 0 && fuera.length === e.fuera.length && Object.keys(precios).length === Object.keys(e.precios).length) return e
  return { fuera, precios }
}

// ── Pagar ────────────────────────────────────────────────────────────────────

/** Lo que hace falta de un negocio para pedirle: dónde se recoge, cómo se le paga y qué no se puede pedir así. */
export interface TiendaParaPagar {
  readonly slug: string
  readonly nombre: string
  readonly horario: string | null
  readonly sucursales: readonly { readonly id: string; readonly nombre: string; readonly direccion: string | null }[]
  readonly sucursalId: string
  /** Recibe transferencias Y tiene publicada la cuenta. */
  readonly transferencia: boolean
  /** Por opción, por qué no se puede pedir en esa sucursal. Vacío = se puede pedir todo. */
  readonly problemas: Readonly<Record<string, string>>
}

/** Lo elegido, negocio por negocio, en el orden del carrito: un pedido por cada uno. */
export function porTienda(filas: readonly Fila[]): { slug: string; filas: Fila[] }[] {
  const grupos = new Map<string, Fila[]>()
  for (const f of filas) grupos.set(f.slug, [...(grupos.get(f.slug) ?? []), f])
  return [...grupos].map(([slug, suyas]) => ({ slug, filas: suyas }))
}

/** Un solo pago sirve para todos los pedidos: solo se ofrece lo que aceptan todas, y se dice quién no recibe lo otro. */
export function formasDePago(tiendas: readonly Pick<TiendaParaPagar, 'nombre' | 'transferencia'>[]): { metodos: MetodoCheckout[]; sinTransferencia: string[] } {
  const sinTransferencia = tiendas.filter((t) => !t.transferencia).map((t) => t.nombre)
  return { metodos: sinTransferencia.length === 0 ? ['TRANSFERENCIA', 'AL_RECOGER'] : ['AL_RECOGER'], sinTransferencia }
}

/** El total que la persona tiene delante de UN pedido, escrito como lo escribe el servidor. Si no coincide, el pedido no se crea. */
export const montoDelPedido = (filas: readonly Fila[]): string => (totales(filas)[0]?.paga ?? 0).toFixed(2)

/** «A», «A y B», «A, B y C». */
export const juntarNombres = (nombres: readonly string[]): string => new Intl.ListFormat('es', { type: 'conjunction' }).format(nombres)

// ── Compartir ────────────────────────────────────────────────────────────────

/** Sin letras que se confundan al dictarlas o escribirlas (0/O, 1/I/L). */
export const LETRAS_DEL_CODIGO = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'
export const LARGO_DEL_CODIGO = 8
export const DIAS_DEL_ENLACE = 30
export const MAX_RENGLONES_COMPARTIDOS = 60

export const esCodigoDeCarrito = (v: unknown): v is string => typeof v === 'string' && new RegExp(`^[${LETRAS_DEL_CODIGO}]{${LARGO_DEL_CODIGO}}$`).test(v)

/** Solo el primer nombre: el enlace puede acabar en manos de cualquiera. */
export const primerNombre = (nombre: string | null | undefined): string => nombre?.trim().split(/\s+/)[0]?.slice(0, 30) || 'Alguien'

export interface RenglonParaPasar {
  readonly slug: string
  readonly varianteId: string
  readonly cantidad: number
}

/**
 * Pasa lo compartido al carrito propio. Lo que ya estaba no se suma (abrir el enlace dos veces no lo duplica): se queda la cantidad mayor.
 * `faltan` son los que no cupieron por los topes del carrito.
 */
export function pasarAlCarrito(carrito: Carrito, renglones: readonly RenglonParaPasar[]): { carrito: Carrito; faltan: number } {
  let c = carrito
  let faltan = 0
  for (const r of renglones) {
    const ya = lineasDe(c, r.slug).find((l) => l.varianteId === r.varianteId)
    const pone = ya ? r.cantidad - ya.cantidad : r.cantidad
    if (pone <= 0) continue
    const x = agregar(c, r.slug, r.varianteId, pone)
    if (x.ok) c = x.carrito
    else faltan++
  }
  return { carrito: c, faltan }
}
