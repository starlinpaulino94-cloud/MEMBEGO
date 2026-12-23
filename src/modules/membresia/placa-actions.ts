'use server'

/**
 * Poner la placa de una membresía comprada solo con el tipo de vehículo: el cliente la suya, o quien escanea en el negocio.
 * Las reglas están en `placa.ts`; aquí solo se decide QUIÉN puede.
 */
import { revalidatePath } from 'next/cache'
import { sinEmpresa } from '@/lib/tenant'
import { getUser } from '@/lib/auth'
import { formSubmitLimiter } from '@/lib/rate-limit'
import { fijarPlacaDeMembresia } from '@/modules/membresia/placa'
import { SCANNER_ROLES } from '@/types'

export interface PlacaState {
  error?: string
  success?: boolean
}

export async function ponerPlacaEnMembresia(_prev: PlacaState, formData: FormData): Promise<PlacaState> {
  try {
    const user = await getUser()
    if (!user) return { error: 'No autorizado.' }
    const membershipId = String(formData.get('membershipId') ?? '').trim()
    const membresia = membershipId
      ? await sinEmpresa('placa: de quién es la membresía y de qué empresa', (tx) =>
          tx.membership.findUnique({
            where: { id: membershipId },
            select: { companyId: true, cliente: { select: { supabaseId: true } } },
          })
        )
      : null
    if (!membresia) return { error: 'No autorizado.' }
    const esSuya = user.metadata.role === 'CLIENTE' && membresia.cliente.supabaseId === user.supabaseId
    const atiendeEnEseNegocio =
      SCANNER_ROLES.includes(user.metadata.role) &&
      (user.metadata.role === 'SUPERADMIN' || user.metadata.companyId === membresia.companyId)
    if (!esSuya && !atiendeEnEseNegocio) return { error: 'No autorizado.' }
    if (!(await formSubmitLimiter(`placa:${user.supabaseId}`))) {
      return { error: 'Demasiados intentos. Intenta de nuevo en unos minutos.' }
    }

    const r = await fijarPlacaDeMembresia(membershipId, String(formData.get('placa') ?? ''))
    if (!r.ok) return { error: r.error }
    revalidatePath(`/membresia/${membershipId}`)
    return { success: true }
  } catch (e) {
    console.error('[membresia] ponerPlacaEnMembresia:', e)
    return { error: 'No se pudo guardar la placa. Intenta de nuevo.' }
  }
}
