import 'server-only'
import { sinEmpresa } from '@/lib/tenant'
import { createAdminClient } from '@/lib/supabase/admin'
import type { SessionUser } from '@/types'

/**
 * Pasa la sesión del cliente a UNA DE SUS fichas (una por empresa).
 *
 * Se usa cuando la persona pide algo que solo se puede terminar dentro de ese negocio —comprar su membresía y pagarla—:
 * las rutas de pago con tarjeta solo aceptan compras de la ficha activa. Adquirir una recompensa NO cambia de negocio
 * (ver `afiliacion.ts`).
 *
 * @returns `false` si la ficha no es suya o la cuenta no se pudo actualizar. No lanza.
 */
export async function activarFichaDeCliente(user: SessionUser, clienteId: string): Promise<boolean> {
  const [ficha, cuenta] = await sinEmpresa('cliente: la ficha a activar y mi cuenta', (tx) =>
    Promise.all([
      tx.cliente.findFirst({
        where: { id: clienteId, supabaseId: user.supabaseId },
        select: { id: true, companyId: true },
      }),
      tx.user.findUnique({ where: { supabaseId: user.supabaseId }, select: { id: true } }),
    ])
  )
  if (!ficha) return false
  if (ficha.id === user.metadata.clienteId && ficha.companyId === user.metadata.companyId) return true

  // Nunca lanza: quien llama ya guardó lo suyo (una compra), y no poder cambiar de negocio no puede convertirlo en error.
  try {
    const { error } = await createAdminClient().auth.admin.updateUserById(user.supabaseId, {
      app_metadata: {
        role: 'CLIENTE',
        dbUserId: cuenta?.id ?? user.metadata.dbUserId,
        clienteId: ficha.id,
        companyId: ficha.companyId,
      },
    })
    if (error) console.error('[cliente] no se pudo activar la ficha:', error.message)
    return !error
  } catch (e) {
    console.error('[cliente] no se pudo activar la ficha:', e)
    return false
  }
}
