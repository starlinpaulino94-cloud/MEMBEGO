import { TZ_PLATAFORMA } from '@/lib/format'
import { precioCorto } from '@/modules/home/inicio-nuevo'

/** Reglas puras de «Cuenta» (rediseño, fase 5). Sin base: se prueban solas. */

export interface AhorroPorMoneda {
  readonly moneda: string
  readonly monto: number
}

/** El 1 de enero, a medianoche, del año que corre en República Dominicana (UTC−4 todo el año). */
export function inicioDelAnio(ahora: Date): Date {
  const anio = new Intl.DateTimeFormat('en-US', { timeZone: TZ_PLATAFORMA, year: 'numeric' }).format(ahora)
  return new Date(`${anio}-01-01T00:00:00-04:00`)
}

/** «RD$4,310»; con dos monedas, las dos, sin sumarlas. Sin ahorro, nada que enseñar. */
export function textoDelAhorro(ahorro: readonly AhorroPorMoneda[]): string | null {
  const con = ahorro.filter((a) => a.monto > 0)
  return con.length > 0 ? con.map((a) => precioCorto(a.monto.toFixed(2), a.moneda)).join(' y ') : null
}

export const cuantos = (n: number | null, uno: string, varios: string): string | null => (n === null ? null : `${n.toLocaleString('en-US')} ${n === 1 ? uno : varios}`)

/** Los puntos de un negocio no sirven en otro: con varios saldos se dice en cuántos negocios, nunca una suma. */
export function textoDePuntos(saldos: readonly number[]): string | null {
  const con = saldos.filter((n) => n > 0)
  if (con.length === 0) return null
  return con.length === 1 ? cuantos(con[0]!, 'punto', 'puntos') : `En ${con.length} negocios`
}

export interface PasoDeLaGuia {
  readonly titulo: string
  readonly href: string
  readonly hecho: boolean
}

export function pasosDeLaGuia(hecho: { intereses: boolean; sigue: boolean; uso: boolean }): PasoDeLaGuia[] {
  return [
    { titulo: 'Crea tu cuenta', href: '/cliente/perfil', hecho: true },
    { titulo: 'Elige tus intereses', href: '/cliente/intereses', hecho: hecho.intereses },
    { titulo: 'Sigue un negocio', href: '/cliente/cerca', hecho: hecho.sigue },
    { titulo: 'Usa tu primer beneficio', href: '/cliente/mis-promociones', hecho: hecho.uso },
  ]
}

// ── Todas mis opciones ──────────────────────────────────────────────────────

export interface Opcion {
  readonly href: string
  readonly titulo: string
  /** La línea gris, si hay algo cierto que decir. */
  readonly pista?: 'puntos' | 'cupones' | 'regalos' | 'visitas'
  /** De la persona, no de un negocio: se ofrece aunque el negocio activo no tenga nada en ella. */
  readonly siempre?: boolean
}

/** Los cuatro grupos de la demo, en su orden. Lo que la demo no trae y no tiene otra entrada va al final de su grupo. */
export const OPCIONES: readonly { readonly titulo: string; readonly filas: readonly Opcion[] }[] = [
  {
    titulo: 'Ahorra y gana',
    filas: [
      { href: '/cliente/fidelizacion', titulo: 'Mis puntos', pista: 'puntos', siempre: true },
      { href: '/cliente/cupones', titulo: 'Cupones y regalos', pista: 'cupones', siempre: true },
      { href: '/cliente/bonos', titulo: 'Bonos y códigos', siempre: true },
      { href: '/cliente/ruleta', titulo: 'Ruleta de premios' },
      { href: '/cliente/invita-y-gana', titulo: 'Invita y gana', siempre: true },
      { href: '/cliente/regalos', titulo: 'Regalos', pista: 'regalos' },
      { href: '/cliente/planes', titulo: 'Planes de membresía' },
    ],
  },
  {
    titulo: 'Mi actividad',
    filas: [
      { href: '/cliente/citas', titulo: 'Citas y reservas' },
      { href: '/cliente/mis-excursiones', titulo: 'Boletos de excursión' },
      { href: '/cliente/visitas', titulo: 'Mis visitas', pista: 'visitas', siempre: true },
      { href: '/cliente/compras', titulo: 'Compras Membego', siempre: true },
      { href: '/cliente/pagos', titulo: 'Pagos y comprobantes' },
      { href: '/cliente/historial', titulo: 'Historial' },
    ],
  },
  {
    titulo: 'Lo mío',
    filas: [
      { href: '/cliente/empresas', titulo: 'Mis negocios', siempre: true },
      { href: '/cliente/menu/siguiendo', titulo: 'Tiendas que sigo', siempre: true },
      { href: '/cliente/cerca', titulo: 'Cerca de mí', siempre: true },
      { href: '/cliente/novedades', titulo: 'Novedades' },
      { href: '/cliente/vehiculos', titulo: 'Mis vehículos' },
      { href: '/cliente/intereses', titulo: 'Mis intereses' },
      { href: '/cliente/excursiones', titulo: 'Excursiones', siempre: true },
    ],
  },
  {
    titulo: 'Cuenta',
    filas: [
      { href: '/cliente/perfil', titulo: 'Mi perfil' },
      { href: '/cliente/ajustes', titulo: 'Ajustes', siempre: true },
      { href: '/cliente/identidad', titulo: 'Verificar identidad', siempre: true },
      { href: '/cliente/menu/primeros-pasos', titulo: 'Primeros pasos', siempre: true },
      { href: '/cliente/ayuda', titulo: 'Ayuda' },
      { href: '/registro-empresa', titulo: 'Vender en Membego', siempre: true },
    ],
  },
]

/** Quita lo que el negocio activo no ofrece (la misma regla del menú de siempre) y los grupos que se quedan vacíos. */
export function opcionesVisibles(ocultas: readonly string[], sin: readonly string[] = []) {
  return OPCIONES.map((g) => ({ ...g, filas: g.filas.filter((f) => !sin.includes(f.href) && (f.siempre || !ocultas.includes(f.href))) })).filter((g) => g.filas.length > 0)
}

/** Los cuatro atajos de «Cuenta». */
export const ATAJOS_DE_CUENTA = [
  { href: '/cliente/citas', titulo: 'Reservas' },
  { href: '/cliente/cupones', titulo: 'Cupones' },
  { href: '/cliente/fidelizacion', titulo: 'Puntos' },
  { href: '/cliente/menu/opciones', titulo: 'Ver todo' },
] as const

// ── Vehículos ───────────────────────────────────────────────────────────────

/** Lo que nadie escribió se guarda como «Sin marca», «Sin color»…: relleno de la base, no un dato que enseñar. */
const escrito = (x: string) => (x.trim() && !x.startsWith('Sin ') ? x.trim() : null)

/** «Toyota Corolla», o `null` si nadie escribió ni la marca ni el modelo. */
export function marcaYModelo(v: { marca: string; modelo: string }): string | null {
  return [escrito(v.marca), escrito(v.modelo)].filter(Boolean).join(' ') || null
}

export function nombreDelVehiculo(v: { marca: string; modelo: string }): string {
  return marcaYModelo(v) ?? 'Vehículo'
}

/** «Sedán, 2021, Gris, placa A123456», sin lo que falte. El año de relleno es el de hoy: solo se enseña si se escribió algo más. */
export function detalleDelVehiculo(v: { categoria: string | null; marca: string; modelo: string; anio: number; color: string; placa: string | null }): string {
  const escribioAlgo = escrito(v.marca) || escrito(v.modelo) || escrito(v.color)
  return [v.categoria, escribioAlgo && v.anio ? v.anio : null, escrito(v.color), v.placa ? `placa ${v.placa}` : null].filter(Boolean).join(', ')
}

// ── Ubicación ───────────────────────────────────────────────────────────────

interface Zona {
  readonly sector?: { readonly name: string } | null
  readonly sectorNameRaw?: string | null
  readonly city?: { readonly name: string } | null
  readonly cityNameRaw?: string | null
  readonly region?: { readonly name: string } | null
  readonly regionNameRaw?: string | null
}

/** «Bávaro, La Altagracia»: lo más preciso que se sepa y lo que le sigue. */
export function zonaEnTexto(z: Zona | null): string | null {
  if (!z) return null
  const partes = [z.sector?.name ?? z.sectorNameRaw, z.city?.name ?? z.cityNameRaw, z.region?.name ?? z.regionNameRaw].filter(Boolean)
  return partes.slice(0, 2).join(', ') || null
}
