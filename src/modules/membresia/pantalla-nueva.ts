/**
 * LAS CUENTAS Y LOS TEXTOS DE «MI QR» Y LAS MEMBRESÍAS (diseño nuevo). Puro: sin base de datos ni React, para probarlo solo.
 */
import { TZ_PLATAFORMA } from '@/lib/format'
import { precioCorto } from '@/modules/home/inicio-nuevo'

export type Unidad = 'lavado' | 'uso'

export interface UsosDeMembresia {
  readonly ilimitada: boolean
  /** Los que trae el plan; 0 = el plan no los declara. */
  readonly incluidos: number
  /** Los que quedan, con los de bono. */
  readonly restantes: number
  readonly unidad: Unidad
}

export interface CuentaDeUsos {
  /** Ya no queda ninguno: el código no abre nada hasta renovar. */
  readonly agotada: boolean
  /** «3 de 8», «Uso ilimitado» o `null` cuando el plan no dice cuántos trae. */
  readonly cantidad: string | null
  /** Lo que sigue a la cantidad: «lavados disponibles». */
  readonly resto: string
  /** «Te quedan 3 lavados». */
  readonly frase: string
  /** De 0 a 100, para la barra. `null` = sin barra. */
  readonly avance: number | null
}

const deVarios = (n: number, unidad: Unidad) => (n === 1 ? unidad : `${unidad}s`)

export function cuentaDeUsos({ ilimitada, incluidos, restantes, unidad }: UsosDeMembresia): CuentaDeUsos {
  if (ilimitada) return { agotada: false, cantidad: 'Uso ilimitado', resto: '', frase: 'Uso ilimitado', avance: null }
  const quedan = Math.max(0, restantes)
  if (incluidos <= 0 && quedan === 0) return { agotada: false, cantidad: null, resto: '', frase: 'Membresía activa', avance: null }
  // Con usos regalados puede haber más de los que trae el plan: «10 de 8» no se entiende, y se dice solo cuántos quedan.
  const total = Math.max(incluidos, 0)
  const conTotal = total > 0 && quedan <= total
  return {
    agotada: quedan === 0,
    cantidad: conTotal ? `${quedan} de ${total}` : String(quedan),
    resto: `${deVarios(conTotal ? total : quedan, unidad)} ${(conTotal ? total : quedan) === 1 ? 'disponible' : 'disponibles'}`,
    frase: quedan === 0 ? `Sin ${unidad}s disponibles` : quedan === 1 ? `Te queda 1 ${unidad}` : `Te quedan ${quedan} ${unidad}s`,
    avance: conTotal ? Math.round((quedan / total) * 100) : 100,
  }
}

const DIEZ_MESES_MS = 300 * 86_400_000

/** «17 ene», en hora dominicana. El año solo se dice cuando la fecha queda lejos y sin él se confundiría. */
export function fechaCorta(d: Date, ahora = new Date()): string {
  const texto = d.toLocaleDateString('es-DO', { day: 'numeric', month: 'short', timeZone: TZ_PLATAFORMA })
  if (Math.abs(d.getTime() - ahora.getTime()) < DIEZ_MESES_MS) return texto
  return `${texto} ${d.toLocaleDateString('en-CA', { year: 'numeric', timeZone: TZ_PLATAFORMA })}`
}

/** El precio de un plan se cobra cada tantos días: 30 (o sin decir) es un mes; lo demás se dice como es. */
export function cadaCuanto(vigenciaDias: number | null | undefined): string {
  if (!vigenciaDias || vigenciaDias === 30 || vigenciaDias === 31) return 'al mes'
  if (vigenciaDias === 7) return 'por semana'
  if (vigenciaDias === 365) return 'al año'
  return vigenciaDias === 1 ? 'por 1 día' : `por ${vigenciaDias} días`
}

/** Lo que trae el plan, en una línea: «8 lavados. Aspirado. Cera». Sin beneficios escritos, su descripción. */
export function queTrae(p: { beneficios: readonly string[]; descripcion?: string | null; ilimitado?: boolean; incluidos?: number; unidad?: Unidad }): string[] {
  const usos = p.ilimitado ? 'Uso ilimitado' : p.incluidos && p.incluidos > 0 ? `${p.incluidos} ${deVarios(p.incluidos, p.unidad ?? 'uso')}` : null
  const suyos = p.beneficios.map((b) => b.trim().replace(/\.+$/, '')).filter(Boolean)
  // Muchos negocios ya escriben los usos como primer beneficio: no se dice dos veces.
  const yaLoDice = usos != null && suyos.some((b) => (p.ilimitado ? /ilimitad/i.test(b) : new RegExp(`\\b${p.incluidos}\\b`).test(b)))
  const lista = usos && !yaLoDice ? [usos, ...suyos] : suyos
  return lista.length > 0 ? lista : p.descripcion?.trim() ? [p.descripcion.trim().replace(/\.+$/, '')] : []
}

/** El estado de la membresía para la persona: solo una ACTIVA y sin vencer se usa. */
export type Grupo = 'activa' | 'pendiente' | 'vencida' | 'fuera'
export function grupoDeMembresia(m: { estado: string; vence: Date | null }, ahora = new Date()): Grupo {
  if (m.estado === 'ACTIVA') return m.vence && m.vence <= ahora ? 'vencida' : 'activa'
  if (m.estado === 'VENCIDA') return 'vencida'
  if (m.estado === 'PENDIENTE' || m.estado === 'PENDIENTE_PAGO' || m.estado === 'RECHAZADA') return 'pendiente'
  return 'fuera'
}

/** La nota de una membresía por la que falta pagar. `PENDIENTE_PAGO` es la que ya mandó el comprobante y espera respuesta. */
export function notaDePago(estado: string): string {
  if (estado === 'RECHAZADA') return 'Tu comprobante fue rechazado'
  return estado === 'PENDIENTE_PAGO' ? 'Estamos revisando tu pago' : 'Falta completar el pago'
}

/** «RD$1,500» con la moneda del negocio. */
export const precioDePlan = (monto: number, moneda: string | null | undefined): string => precioCorto(monto.toFixed(2), moneda || 'DOP')
