import { calcularModificacion, type PoliticaReembolso } from './nucleo'

/**
 * CAMBIAR PASAJEROS DE UN BOLETO (diseño nuevo). Puro: la hoja lo enseña y el servidor lo aplica con la misma cuenta.
 *
 * La referencia es lo que la persona reservó, no el catálogo de hoy: su subtotal, su descuento y su impuesto. Una reserva sin pagar también se
 * puede reducir, porque se paga en el punto de salida: el total baja y no hay nada que cobrar ahora. Solo se quitan personas; para
 * sumar se hace otra reserva, que sí comprueba el cupo.
 */
export interface ReservaParaCambiar {
  readonly adultos: number
  readonly ninos: number
  /** Lo que valía cada uno en su salida. Solo importa la proporción entre los dos: el monto lo fija `subtotal`. */
  readonly precioAdulto: number
  readonly precioNino: number
  readonly subtotal: number
  readonly descuento: number
  readonly impuestos: number
  readonly total: number
  readonly pagado: number
  readonly politica: PoliticaReembolso
  readonly horasRestantes: number
}

export type CambioDePasajeros =
  | { readonly ok: false; readonly error: string }
  | {
      readonly ok: true
      readonly subtotal: number
      readonly impuestos: number
      readonly total: number
      /** Lo que el negocio devuelve de lo ya pagado. */
      readonly devuelve: number
      readonly comoCredito: boolean
      /** Lo que ya pagó de más y su política no devuelve. */
      readonly noDevuelve: number
    }

const redondo = (n: number) => Math.round(n * 100) / 100

export function calcularCambio(r: ReservaParaCambiar, adultos: number, ninos: number): CambioDePasajeros {
  if (![adultos, ninos].every((n) => Number.isInteger(n) && n >= 0)) return { ok: false, error: 'Revisa cuántas personas van.' }
  if (adultos > r.adultos || ninos > r.ninos) return { ok: false, error: 'Aquí solo puedes quitar personas. Para sumar, haz otra reserva.' }
  if (adultos === r.adultos && ninos === r.ninos) return { ok: false, error: 'No cambiaste nada.' }
  if (r.adultos > 0 && adultos === 0) return { ok: false, error: 'Tiene que ir al menos un adulto.' }

  const lista = r.adultos * r.precioAdulto + r.ninos * r.precioNino
  const escala = lista > 0 ? r.subtotal / lista : 0
  const gravado = r.subtotal - r.descuento
  const impuestoPct = gravado > 0 ? (r.impuestos / gravado) * 100 : 0
  const m = calcularModificacion({
    adultosOriginales: r.adultos,
    ninosOriginales: r.ninos,
    adultosNuevos: adultos,
    ninosNuevos: ninos,
    precioAdulto: r.precioAdulto * escala,
    precioNino: r.precioNino * escala,
    impuestoPct,
    descuentoActual: r.descuento,
    pagado: r.pagado,
    politica: r.politica,
    horasRestantes: r.horasRestantes,
  })
  if (!m.permitido) return { ok: false, error: m.razon ?? 'Ese cambio no se puede hacer.' }
  if (m.nuevoTotal > r.total) return { ok: false, error: 'Ese cambio sube el total. Habla con el negocio.' }

  const subtotal = redondo((adultos * r.precioAdulto + ninos * r.precioNino) * escala)
  return {
    ok: true,
    subtotal,
    impuestos: redondo(m.nuevoTotal - Math.max(0, subtotal - r.descuento)),
    total: m.nuevoTotal,
    devuelve: m.montoReembolso,
    comoCredito: m.montoReembolso > 0 && r.politica.tipoReembolso === 'CREDITO',
    noDevuelve: redondo(Math.max(0, r.pagado - m.nuevoTotal - m.montoReembolso)),
  }
}

/** Sin nada pagado, el estado que puso el negocio (por confirmar o confirmada) no cambia. */
export function estadoTrasElCambio(estado: string, pagado: number, c: { total: number; devuelve: number }): string {
  if (pagado <= 0) return estado
  return pagado - c.devuelve >= c.total ? 'PAGADA' : 'PARCIALMENTE_PAGADA'
}
