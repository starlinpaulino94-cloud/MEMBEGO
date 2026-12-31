import type {
  MembegoAttributionChannel,
  MembegoOrderOrigin,
  MembegoOrderStatus,
  MembegoPaymentMethod,
  MembegoVerificationLevel,
} from '@prisma/client'
import { formatDateTime } from '@/lib/format'

/**
 * COMMERCE CORE · pedidos — textos y formato para la interfaz.
 *
 * Puro y sin dependencias de servidor: lo importan también los componentes de
 * cliente (que NO pueden importar el servicio ni las lecturas, arrastrarían
 * Prisma al navegador).
 */

export const ETIQUETA_ESTADO: Record<MembegoOrderStatus, string> = {
  CREATED: 'Creado',
  AWAITING_MERCHANT: 'Esperando a la empresa',
  IN_PROGRESS: 'En preparación',
  READY: 'Listo para recoger',
  COMPLETED: 'Completado',
  CANCELLED: 'Cancelado',
  REFUNDED: 'Reembolsado',
}

/** Cómo se llama cada estado en el diseño nuevo del cliente, y su color: `espera` amarillo, `va` violeta, `bien` verde, `mal` rojo. */
export const ESTADO_PARA_EL_CLIENTE: Record<MembegoOrderStatus, { texto: string; tono: 'espera' | 'va' | 'bien' | 'mal' }> = {
  CREATED: { texto: 'Por aceptar', tono: 'espera' },
  AWAITING_MERCHANT: { texto: 'Por aceptar', tono: 'espera' },
  IN_PROGRESS: { texto: 'Preparando', tono: 'va' },
  READY: { texto: 'Listo para recoger', tono: 'va' },
  COMPLETED: { texto: 'Entregado', tono: 'bien' },
  CANCELLED: { texto: 'Cancelado', tono: 'mal' },
  REFUNDED: { texto: 'Reembolsado', tono: 'mal' },
}

export type VarianteBadge = 'default' | 'secondary' | 'destructive' | 'warning' | 'success' | 'outline'

export const BADGE_ESTADO: Record<MembegoOrderStatus, VarianteBadge> = {
  CREATED: 'secondary',
  AWAITING_MERCHANT: 'warning',
  IN_PROGRESS: 'default',
  READY: 'success',
  COMPLETED: 'success',
  CANCELLED: 'destructive',
  REFUNDED: 'secondary',
}

export const ETIQUETA_ORIGEN: Record<MembegoOrderOrigin, string> = {
  MARKETPLACE: 'Marketplace',
  POS: 'Caja',
  SUPPLY: 'Oferta MembeGo',
  EXCURSION: 'Excursión',
  API: 'API',
}

export const ETIQUETA_CANAL: Record<MembegoAttributionChannel, string> = {
  MARKETPLACE_BROWSE: 'Navegando el marketplace',
  MARKETPLACE_SEARCH: 'Buscando en el marketplace',
  PROMOTION_CLAIM: 'Obtuvo una oferta con descuento',
  CAMPAIGN: 'Campaña',
  REFERRAL: 'Referido',
  QR_SCAN: 'Escaneó un QR',
  SUPPLY_OFFER: 'Oferta MembeGo',
  DIRECT: 'Directo',
}

export const ETIQUETA_METODO: Record<MembegoPaymentMethod, string> = {
  CASH: 'Efectivo',
  CARD: 'Tarjeta',
  TRANSFER: 'Transferencia',
  MEMBEGO_CHECKOUT: 'Checkout MembeGo',
  OTHER: 'Otro',
}

export const ETIQUETA_NIVEL: Record<MembegoVerificationLevel, string> = {
  ATTRIBUTED: 'Atribuido',
  REDEEMED: 'Canjeado con QR',
  CUSTOMER_VERIFIED: 'Confirmado por el cliente',
  EXTERNAL_PAYMENT_REPORTED: 'Pago reportado por el negocio',
  PAYMENT_VERIFIED: 'Pago verificado',
  FISCALLY_RECONCILED: 'Conciliado fiscalmente',
}

/** Qué evidencia falta para el siguiente nivel, en palabras (para la ficha del pedido). */
export const AYUDA_NIVEL: Record<MembegoVerificationLevel, string> = {
  ATTRIBUTED: 'Se sabe de dónde vino. Falta que el cliente lo recoja con su QR.',
  REDEEMED: 'El QR cerró el pedido. Falta que el cliente confirme el monto.',
  CUSTOMER_VERIFIED: 'El cliente confirmó el monto. Falta registrar un pago con tarjeta o transferencia y su referencia.',
  EXTERNAL_PAYMENT_REPORTED: 'El negocio registró un pago con tarjeta o transferencia por el monto del pedido, con referencia. Falta que una fuente externa (pasarela, banco) lo confirme.',
  PAYMENT_VERIFIED: 'Una fuente externa (pasarela de pago, conciliación bancaria o proveedor) confirmó el pago por el monto del pedido.',
  FISCALLY_RECONCILED: 'Conciliado con el comprobante fiscal.',
}

/** Monto con la moneda del pedido (`DOP` → `RD$`), siempre a dos decimales. */
export function formatearMonto(monto: number | string, moneda = 'DOP'): string {
  const n = typeof monto === 'string' ? Number(monto) : monto
  const valor = Number.isFinite(n) ? n : 0
  try {
    return new Intl.NumberFormat('es-DO', { style: 'currency', currency: moneda, minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(valor)
  } catch {
    return `${moneda} ${valor.toFixed(2)}`
  }
}

/**
 * Fecha y hora cortas en español, SIEMPRE en hora dominicana (`TZ_PLATAFORMA`). Nunca la zona del proceso: en
 * el despliegue es UTC y adelantaba cuatro horas —de noche, también el día— cada fecha de un pedido.
 */
export function formatearFechaHora(d: Date | string): string {
  return formatDateTime(d)
}

/** «Hoy, 9:12 a. m.» o «29 dic, 9:12 a. m.», en hora dominicana. */
export function cuandoCorto(d: Date, ahora: Date): string {
  const zona = { timeZone: 'America/Santo_Domingo' } as const
  const dia = (x: Date) => x.toLocaleDateString('en-CA', zona)
  const hora = d.toLocaleTimeString('es-DO', { hour: 'numeric', minute: '2-digit', ...zona })
  return `${dia(d) === dia(ahora) ? 'Hoy' : d.toLocaleDateString('es-DO', { day: 'numeric', month: 'short', ...zona })}, ${hora}`
}

/** Los pasos del camino feliz, para el indicador de progreso (un pedido cancelado o reembolsado se pinta aparte). */
export const PASOS: ReadonlyArray<{ estado: MembegoOrderStatus; etiqueta: string }> = [
  { estado: 'AWAITING_MERCHANT', etiqueta: 'Enviado' },
  { estado: 'IN_PROGRESS', etiqueta: 'Aceptado' },
  { estado: 'READY', etiqueta: 'Listo' },
  { estado: 'COMPLETED', etiqueta: 'Completado' },
]

/** El camino de un pedido como lo cuenta el diseño nuevo, y el título de su pantalla en cada estado. */
export const PASOS_PARA_EL_CLIENTE = ['Pedido enviado', 'Preparando', 'Listo para recoger', 'Entregado'] as const
export const TITULO_PARA_EL_CLIENTE: Record<MembegoOrderStatus, string> = {
  CREATED: 'Esperando a la tienda',
  AWAITING_MERCHANT: 'Esperando a la tienda',
  IN_PROGRESS: 'Lo están preparando',
  READY: 'Ya puedes recogerlo',
  COMPLETED: 'Entregado',
  CANCELLED: 'Cancelado',
  REFUNDED: 'Reembolsado',
}

/** Un motivo escrito por una persona, para seguir una frase: «Motivo: ya no lo necesito.» Lo que empieza en siglas se deja igual. */
export function motivoEnFrase(motivo: string): string {
  const m = motivo.trim().replace(/[.\s]+$/, '')
  return /^\p{Lu}\p{Lu}/u.test(m) ? m : m.charAt(0).toLowerCase() + m.slice(1)
}

/** Cuántos pasos del camino feliz lleva un pedido (0 si no entra en él). */
export function pasoActual(estado: MembegoOrderStatus): number {
  const i = PASOS.findIndex((p) => p.estado === estado)
  if (i >= 0) return i + 1
  if (estado === 'CREATED') return 0
  if (estado === 'REFUNDED') return PASOS.length
  return 0
}

/** Cómo se llama cada paso de la historia del pedido (la bitácora guarda la acción en crudo). */
export const ETIQUETA_EVENTO: Record<string, string> = {
  ORDER_CREATED: 'Pedido creado',
  ORDER_ACCEPTED: 'Aceptado por la empresa',
  ORDER_ADJUSTED: 'Monto ajustado',
  ORDER_READY: 'Marcado listo (QR emitido)',
  ORDER_CONFIRMED: 'El cliente confirmó el monto',
  ORDER_COMPLETED: 'Completado (QR escaneado)',
  ORDER_CANCELLED: 'Cancelado',
  ORDER_REFUNDED: 'Reembolsado',
  ORDER_PAYMENT_RECORDED: 'Pago registrado',
}
