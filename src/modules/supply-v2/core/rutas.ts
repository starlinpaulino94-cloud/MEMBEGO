/**
 * SUPPLY V2 · direcciones, monedas y formato de dinero.
 *
 * Aparte de `catalogo.ts` (las etiquetas de cada estado) para que un botón que
 * solo necesita saber a dónde ir no descargue el catálogo entero. `catalogo.ts`
 * reexporta todo esto: en el servidor da igual desde dónde se importe.
 */

export const BASE_SUPPLY_V2 = '/superadmin/supply'
export const RUTA_PORTAL_PROVEEDOR = '/admin/supply'
export const MONEDAS_SUPPLY_V2 = ['DOP', 'USD', 'EUR'] as const
export const RUTA_OFERTAS_PUBLICAS = '/promociones/membego'
/** La ficha de la oferta DENTRO DE LA APP, donde se compra (separación landing/app · F4). La pública solo informa. */
export const RUTA_OFERTAS_CLIENTE = '/cliente/ofertas-membego'
export const RUTA_COMPRAS_CLIENTE = '/cliente/compras'
// Supplier & Fulfillment Commerce · pantallas del portal (Supplier Lite).
export const RUTA_PORTAL_ESCANER = `${RUTA_PORTAL_PROVEEDOR}/escaner`
export const RUTA_PORTAL_INVENTARIO = `${RUTA_PORTAL_PROVEEDOR}/inventario`
export const RUTA_PORTAL_CANJES = `${RUTA_PORTAL_PROVEEDOR}/canjes`
export const RUTA_PORTAL_INCIDENCIAS = `${RUTA_PORTAL_PROVEEDOR}/incidencias`
export const RUTA_PORTAL_PERSONAL = `${RUTA_PORTAL_PROVEEDOR}/personal`
export const RUTA_PORTAL_CONFIGURACION = `${RUTA_PORTAL_PROVEEDOR}/configuracion`
/** Verificación de identidad de quien aceptó el contrato (Fase 5): la pantalla de la persona, dentro del portal. */
export const RUTA_PORTAL_IDENTIDAD = `${RUTA_PORTAL_PROVEEDOR}/identidad`
/** SUPPLIER & FULFILLMENT COMMERCE · visitas atribuidas y ventas adicionales (§24–§36). */
export const RUTA_PORTAL_VENTAS_ADICIONALES = `${RUTA_PORTAL_PROVEEDOR}/ventas-adicionales`
export const RUTA_VISITAS = `${BASE_SUPPLY_V2}/visitas`
export const RUTA_VISITAS_CLIENTE = '/cliente/visitas'
/** Supplier → Merchant (§39–§41): el proveedor pide ser empresa Membego; Membego revisa. */
export const RUTA_PORTAL_SOLICITUD_MERCHANT = `${RUTA_PORTAL_PROVEEDOR}/solicitud-merchant`
export const RUTA_SOLICITUDES_MERCHANT = `${BASE_SUPPLY_V2}/proveedores/solicitudes`
export const RUTA_REDENCIONES = `${BASE_SUPPLY_V2}/redenciones`
export const RUTA_FINANZAS = `${BASE_SUPPLY_V2}/finanzas`
export const RUTA_ECONOMIA = `${BASE_SUPPLY_V2}/economia`
/// Slice 9 · bloque 4 · el centro operativo. No es un tablero comercial: es
/// donde se mira si Supply está sano y qué pasó con una operación.
export const RUTA_OPERACIONES = `${BASE_SUPPLY_V2}/operaciones`
export const RUTA_LIQUIDACIONES = `${RUTA_FINANZAS}/liquidaciones`
export const RUTA_INCIDENCIAS_FINANCIERAS = `${RUTA_FINANZAS}/incidencias`
export const RUTA_PORTAL_VENTAS = `${RUTA_PORTAL_PROVEEDOR}/ventas`
export const RUTA_PORTAL_LIQUIDACIONES = `${RUTA_PORTAL_PROVEEDOR}/liquidaciones`
/** Slice 6 (§32): beneficios que afectan a las ofertas del proveedor. */
export const RUTA_PORTAL_BENEFICIOS = `${RUTA_PORTAL_PROVEEDOR}/beneficios`
export const RUTA_BENEFICIOS = `${BASE_SUPPLY_V2}/beneficios`
export const RUTA_BENEFICIOS_CLIENTE = '/cliente/bonos'
/** Formato de dinero para las pantallas de finanzas: dos decimales siempre (§52: el texto ya viene redondeado). */
export function dineroSupplyV2(n: string | number | { toString(): string }, moneda = 'DOP'): string {
  const v = Number(typeof n === 'object' ? n.toString() : n)
  // El signo va DELANTE del símbolo: «-RD$228.00», no «RD$-228.00». Las
  // contribuciones de campaña y los saldos pueden ser negativos y se leen a
  // simple vista.
  const signo = v < 0 ? '-' : ''
  return `${signo}${moneda === 'DOP' ? 'RD$' : `${moneda} `}${Math.abs(v).toLocaleString('es-DO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}
export const RUTA_CAMPANAS = `${BASE_SUPPLY_V2}/campanas`
export const RUTA_CAMPANAS_PUBLICAS = '/promociones/campanas'
export const RUTA_CAMPANAS_CLIENTE = '/cliente/campanas'
export const RUTA_CUPONES_CLIENTE = '/cliente/cupones'
export const RUTA_PORTAL_CAMPANAS = `${RUTA_PORTAL_PROVEEDOR}/campanas`
export const RUTA_FIDELIZACION = `${BASE_SUPPLY_V2}/fidelizacion`
export const RUTA_FIDELIZACION_CLIENTE = '/cliente/fidelizacion'
export const RUTA_MEMBRESIAS_PUBLICAS = '/promociones/membresias'
/** Los planes DENTRO DE LA APP, donde se contratan. */
export const RUTA_MEMBRESIAS_CLIENTE = '/cliente/membresias-membego'
export const RUTA_PORTAL_FIDELIZACION = `${RUTA_PORTAL_PROVEEDOR}/fidelizacion`
