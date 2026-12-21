import 'server-only'
import { customerIdUtilizable } from '@/lib/payments/cardnet-tokens-core'

/**
 * ÚNICA puerta para LEER `Cliente.cardnetCustomerId` cuando se va a usar:
 * consultarlo en CardNET, cobrar con él o compararlo con una tarjeta guardada.
 *
 * La columna guarda `<huella>:<id>` (ver `obtenerCustomerId`). Cuatro lectores
 * la usaban cruda y cada uno falló a su manera: guardar la tarjeta en la web
 * respondía «No se pudo verificar la cuenta de la tarjeta», el aviso de
 * tarjeta esperando código nunca aparecía y la app no encontraba la tarjeta
 * guardada. Quien necesite el id lo pide aquí; nadie lo lee de la fila.
 *
 * Vive fuera de `cardnet-tokens.ts` para no arrastrar el cliente HTTP del
 * proveedor a quien solo necesita el id.
 */
export function customerIdGuardadoUtilizable(guardado: string | null | undefined): string | null {
  return customerIdUtilizable(
    guardado,
    process.env.CARDNET_TOKENS_PUBLIC_KEY ?? '',
    process.env.CARDNET_TOKENS_PRIVATE_KEY ?? ''
  )
}
