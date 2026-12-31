/**
 * Tipos y constantes del almacenamiento de comprobantes.
 *
 * Viven APARTE de `comprobantes.ts` porque aquel lleva `'use server'`, y en un
 * archivo así solo se pueden exportar funciones asíncronas: una constante
 * exportada rompe el build. Separarlas también permite importarlas desde
 * componentes de cliente sin arrastrar el módulo de servidor entero.
 */

/** Bucket privado donde viven comprobantes de pago y adjuntos de soporte. */
export const BUCKET_COMPROBANTES = 'comprobantes'

/** A qué se adjunta el comprobante. Determina quién puede subirlo y verlo. `pedido` es de Supply; el de una tienda es `pedido-tienda`. */
export type TipoComprobante = 'membresia' | 'compra' | 'soporte' | 'pedido' | 'pedido-tienda' | 'pago' | 'supply-v2'
