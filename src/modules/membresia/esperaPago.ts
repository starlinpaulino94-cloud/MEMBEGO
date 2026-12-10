/**
 * ¿ESTA MEMBRESÍA ESPERA SU PRIMER PAGO?
 *
 * Una sola lista para las dos pantallas que cobran una compra nueva: la página
 * `/membresia/[id]` y la hoja de compra de Planes. Cuando cada una tenía la
 * suya, la hoja olvidó `PENDIENTE_PAGO` (comprobante enviado, cobro sin
 * cerrar): quien ya había mandado su comprobante tocaba «Seleccionar este
 * plan» y recibía «esta compra ya no está pendiente de pago», mientras la
 * página sí le dejaba completar o corregir el pago.
 */
export const ESTADOS_QUE_ESPERAN_PAGO = ['PENDIENTE', 'PENDIENTE_PAGO', 'RECHAZADA'] as const

export function esperaPagoInicial(estado: string): boolean {
  return (ESTADOS_QUE_ESPERAN_PAGO as readonly string[]).includes(estado)
}
