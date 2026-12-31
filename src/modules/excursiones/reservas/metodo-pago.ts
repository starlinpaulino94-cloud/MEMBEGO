/**
 * EXCURSIONES · Reservas — formas de pago que el CLIENTE puede elegir al reservar.
 *
 * Hoy solo hay una: pagar en el punto de salida. Existió una opción «en línea» simulada que dejaba la reserva PAGADA,
 * con su venta y su comisión, sin cobrar nada. Se retiró.
 *
 * Las acciones de reserva son endpoints: cualquiera puede llamarlas con el valor que quiera. Por eso aquí se dice qué
 * se ACEPTA y todo lo demás se rechaza, en vez de ir prohibiendo nombres. Una reserva creada por el cliente nace
 * siempre PENDIENTE; quien cobra la marca pagada es el negocio, al registrar el pago.
 */
export const PAGO_EN_DESTINO = 'DESTINO'

export const ERROR_METODO_DE_PAGO =
  'El pago en línea no está disponible para excursiones. Elige pagar el día del tour y confirma de nuevo.'

/** `null` si la forma de pago vale; si no, el mensaje para la persona. Sin valor se entiende «en destino». */
export function rechazoDeMetodoDePago(valor: unknown): string | null {
  return valor === undefined || valor === null || valor === '' || valor === PAGO_EN_DESTINO
    ? null
    : ERROR_METODO_DE_PAGO
}
