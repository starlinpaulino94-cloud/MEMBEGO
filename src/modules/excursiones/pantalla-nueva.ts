import { normalizarBusqueda } from '@/modules/busqueda/normalizar'
import { diaDicho, horaDicha, type Estado } from '@/modules/cliente/ganado-nucleo'
import { calcularPrecioEfectivo, calcularTotales, type ReglaPrecioDinamico, type TotalesReserva } from './reservas/nucleo'

/** LO QUE DICEN LAS PANTALLAS NUEVAS DE EXCURSIONES. Puro: lo usan el servidor y el teléfono, y se prueba sin base de datos. */

export interface Salida {
  /** «2027-01-05». */
  readonly fecha: string
  /** «09:00», o vacío en un pase de día. */
  readonly horaSalida: string
  readonly cupoDisponible: number
  readonly agotada: boolean
  readonly fechaPasada: boolean
}

const DIA_MS = 86_400_000
const mediodia = (ymd: string) => new Date(`${ymd.slice(0, 10)}T12:00:00Z`)
const masDias = (ymd: string, n: number) => new Date(mediodia(ymd).getTime() + n * DIA_MS).toISOString().slice(0, 10)
const lejosDe = (ymd: string, hoy: string) => Math.round((mediodia(ymd).getTime() - mediodia(hoy).getTime()) / DIA_MS)

/** «5 ene», y «Hoy» o «Mañana» cuando toca. La fecha de una salida es un día del calendario, no un instante. */
export const diaDeSalida = (ymd: string, hoy: string): string =>
  diaDicho(ymd.slice(0, 10), hoy, mediodia(ymd).toLocaleDateString('es-DO', { day: 'numeric', month: 'short', timeZone: 'UTC' }))
export const fechaDeBoleto = (d: Date): string => d.toLocaleDateString('es-DO', { day: 'numeric', month: 'short', timeZone: 'UTC' }).replaceAll('.', '')
export const horaDeSalida = (hora: string | null | undefined): string | null => (/^\d{1,2}:\d{2}/.test(hora ?? '') ? horaDicha(hora!.slice(0, 5)) : null)
export const personasDichas = (n: number): string => (n === 1 ? '1 persona' : `${n} personas`)

export const salidasConCupo = <T extends Salida>(salidas: readonly T[]): T[] => salidas.filter((s) => !s.agotada && !s.fechaPasada && s.cupoDisponible > 0)

/** Con más de diez, el número no ayuda a decidir y no se dice. */
export const POCOS_CUPOS = 10

/** «hoy», «mañana», «el sábado» o «el 5 de enero», para meterlo en una frase. */
function cuandoSale(ymd: string, hoy: string): string {
  const lejos = lejosDe(ymd, hoy)
  if (lejos === 0) return 'hoy'
  if (lejos === 1) return 'mañana'
  return `el ${mediodia(ymd).toLocaleDateString('es-DO', lejos < 7 ? { weekday: 'long', timeZone: 'UTC' } : { day: 'numeric', month: 'long', timeZone: 'UTC' })}`
}

/** La línea debajo del nombre en la lista: «Quedan 5 cupos para el sábado», «Sale todos los días» o cuándo es la próxima salida. */
export function fraseDeSalidas(salidas: readonly Salida[], hoy: string): string {
  const vivas = salidasConCupo(salidas)
  if (vivas.length === 0) return 'Sin cupo por ahora'
  const primera = vivas.reduce((a, s) => (s.fecha < a ? s.fecha : a), vivas[0].fecha)
  const cupos = vivas.filter((s) => s.fecha === primera).reduce((n, s) => n + s.cupoDisponible, 0)
  if (cupos <= POCOS_CUPOS) return `${cupos === 1 ? 'Queda 1 cupo' : `Quedan ${cupos} cupos`} para ${cuandoSale(primera, hoy)}`
  const dias = new Set(vivas.map((s) => s.fecha.slice(0, 10)))
  if (Array.from({ length: 7 }, (_, i) => masDias(hoy, i + 1)).every((d) => dias.has(d))) return 'Sale todos los días'
  return `Próxima salida ${cuandoSale(primera, hoy)}`
}

export const saleEstaSemana = (salidas: readonly Salida[], hoy: string): boolean => salidasConCupo(salidas).some((s) => lejosDe(s.fecha, hoy) < 7)

export interface ExcursionDeLista {
  readonly id: string
  readonly nombre: string
  readonly href: string
  readonly foto: string | null
  readonly categoria: string | null
  readonly frase: string
  readonly estaSemana: boolean
  /** Por dónde se la encuentra además del nombre: lugar, negocio y descripción. */
  readonly palabras: string
}

export const TODAS = 'Todas'
export const ESTA_SEMANA = 'Esta semana'

export function filtrarExcursiones(lista: readonly ExcursionDeLista[], texto: string, filtro: string): ExcursionDeLista[] {
  const q = normalizarBusqueda(texto)
  return lista.filter(
    (e) =>
      (filtro === TODAS || (filtro === ESTA_SEMANA ? e.estaSemana : e.categoria?.toLowerCase() === filtro.toLowerCase())) &&
      (!q || normalizarBusqueda(`${e.nombre} ${e.categoria ?? ''} ${e.palabras}`).includes(q))
  )
}

/** Los días con cupo, una sola vez cada uno y en orden. */
export const diasDeSalida = (salidas: readonly Salida[]): string[] => [...new Set(salidasConCupo(salidas).map((s) => s.fecha))].sort()
export const salidasDelDia = <T extends Salida>(salidas: readonly T[], dia: string): T[] =>
  salidasConCupo(salidas)
    .filter((s) => s.fecha === dia)
    .sort((a, b) => a.horaSalida.localeCompare(b.horaSalida))

export interface PrecioDeSalida {
  readonly precioAdulto: number
  /** Sin precio propio, un niño paga lo mismo que un adulto: así lo cobra el servidor. */
  readonly precioNino: number
  readonly impuestoPct: number
}

/** El precio de una salida con la misma regla y la misma hora de referencia con que cobra el servidor. */
export function precioDeSalida(
  v: { precioAdulto: number; precioNino: number | null; preciosDinamicos: unknown },
  cuando: { fecha: string; hora: string | null },
  impuestoPct: number | null
): PrecioDeSalida {
  const p = calcularPrecioEfectivo(mediodia(cuando.fecha), cuando.hora || null, v.precioAdulto, v.precioNino, Array.isArray(v.preciosDinamicos) ? (v.preciosDinamicos as ReglaPrecioDinamico[]) : null)
  return { precioAdulto: p.precioAdulto, precioNino: p.precioNino ?? p.precioAdulto, impuestoPct: impuestoPct ?? 0 }
}

export const cuentaDeExcursion = (p: PrecioDeSalida, adultos: number, ninos: number): TotalesReserva => calcularTotales({ ...p, adultos, ninos })

/** 150 → «2 horas y media». */
export function duracionDicha(minutos: number | null): string | null {
  if (!minutos || minutos <= 0) return null
  const h = Math.floor(minutos / 60)
  const m = Math.round(minutos % 60)
  const horas = h === 0 ? '' : h === 1 ? '1 hora' : `${h} horas`
  const resto = m === 0 ? '' : m === 30 && h > 0 ? 'media' : `${m} ${m === 1 ? 'minuto' : 'minutos'}`
  return [horas, resto].filter(Boolean).join(' y ')
}

/** «Agua, frutas» o una por renglón: lo que el negocio escribió, en renglones. */
export const renglones = (texto: string | null): string[] =>
  (texto ?? '')
    .split(/\r?\n/)
    .map((l) => l.replace(/^[\s•·\-*]+/, '').trim())
    .filter(Boolean)
/** Una línea detrás de otra, separadas por punto: «Transporte desde el hotel. Propinas.» */
export const enFrases = (lineas: readonly string[]): string => lineas.map((l) => (/[.!?]$/.test(l) ? l : `${l}.`)).join(' ')

/** El estado de un boleto, con los colores de la demo. */
export function estadoDelBoleto(estado: string): Estado {
  switch (estado) {
    case 'CONFIRMADA':
      return { texto: 'Confirmada', tono: 'bien' }
    case 'PAGADA':
      return { texto: 'Pagada', tono: 'bien' }
    case 'PARCIALMENTE_PAGADA':
      return { texto: 'Abonada', tono: 'va' }
    case 'COMPLETADA':
      return { texto: 'Realizada' }
    case 'CANCELADA':
      return { texto: 'Cancelada' }
    case 'NO_SHOW':
      return { texto: 'No fuiste' }
    default:
      return { texto: 'Por confirmar', tono: 'espera' }
  }
}
