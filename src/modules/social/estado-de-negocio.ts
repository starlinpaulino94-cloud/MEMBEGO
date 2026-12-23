import { formatDate, formatMoney } from '@/lib/format'
import { estaVigente } from '@/modules/membresia/vigencia'

/**
 * QUÉ SE DICE DE CADA NEGOCIO en «Mis negocios»: una sola línea, con lo que más le importa a la persona.
 *
 * Primero lo que ya puede usar; después lo que espera algo de ella o del negocio (un pago); después lo que
 * perdió; y si no hay ninguna membresía, qué relación tiene y desde cuánto puede tenerla.
 */
export interface MembresiaDeNegocio {
  estado: string
  fechaVencimiento: Date | null
  usosRestantes: number
  plan: { nombre: string; esIlimitado: boolean; lavadosIncluidos: number }
}

export interface EstadoDeNegocio {
  texto: string
  /** Tiene una membresía que puede usar hoy. */
  activa: boolean
}

function detalleDeActiva(m: MembresiaDeNegocio): string {
  if (m.plan.esIlimitado) return 'ilimitado'
  if (m.plan.lavadosIncluidos > 0) {
    if (m.usosRestantes <= 0) return 'sin usos disponibles'
    return m.usosRestantes === 1 ? 'te queda 1 uso' : `te quedan ${m.usosRestantes} usos`
  }
  return m.fechaVencimiento
    ? `vence el ${formatDate(m.fechaVencimiento, null, { day: 'numeric', month: 'short' })}`
    : 'sin fecha de vencimiento'
}

export function estadoDeNegocio(
  negocio: { membresias: readonly MembresiaDeNegocio[]; sigo: boolean; planesDesde: number | null },
  ahora: Date = new Date()
): EstadoDeNegocio {
  const { membresias } = negocio

  const vigentes = membresias.filter((m) => estaVigente(m, ahora))
  const primera = vigentes[0]
  if (primera) {
    const mas = vigentes.length > 1 ? ` (+${vigentes.length - 1} más)` : ''
    return { texto: `${primera.plan.nombre} activo · ${detalleDeActiva(primera)}${mas}`, activa: true }
  }

  const con = (estado: string) => membresias.find((m) => m.estado === estado)
  const enRevision = con('PENDIENTE_PAGO')
  if (enRevision) return { texto: `${enRevision.plan.nombre}: pago en revisión`, activa: false }
  const sinPago = con('PENDIENTE')
  if (sinPago) return { texto: `${sinPago.plan.nombre}: falta el pago`, activa: false }
  const rechazada = con('RECHAZADA')
  if (rechazada) return { texto: `${rechazada.plan.nombre}: pago rechazado`, activa: false }
  // Caducada: marcada como vencida, o «activa» con la fecha pasada porque el proceso diario no ha corrido.
  const vencida = membresias.find((m) => m.estado === 'VENCIDA' || m.estado === 'ACTIVA')
  if (vencida) return { texto: `Tu ${vencida.plan.nombre} venció`, activa: false }

  const relacion = negocio.sigo ? 'La sigues' : 'Eres cliente'
  const planes = negocio.planesDesde == null ? '' : ` · planes desde ${formatMoney(negocio.planesDesde)}`
  return { texto: `${relacion}${planes}`, activa: false }
}
