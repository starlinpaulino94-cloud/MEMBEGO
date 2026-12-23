'use server'

/**
 * Comprar el plan que se está mirando, sea del negocio que sea (`/cliente/planes/[planId]`), y volver a un pago que quedó
 * pendiente en un negocio que no es el activo. Las reglas de la compra viven en `cliente-service.ts`; aquí solo se deja a la
 * persona en la pantalla de pago de ese negocio.
 */
import { revalidatePath, revalidateTag } from 'next/cache'
import { redirect } from 'next/navigation'
import { sinEmpresa } from '@/lib/tenant'
import { getUser } from '@/lib/auth'
import { activarFichaDeCliente } from '@/modules/cliente/ficha-activa'
import { NAV_CLIENTE_TAG } from '@/modules/cliente/cacheTags'
import { solicitarMembresiaCliente } from '@/modules/membresia/cliente-service'
import type { SeleccionState } from '@/modules/membresia/actions'
import type { SessionUser } from '@/types'

const ERROR_INESPERADO = 'Ocurrió un error inesperado. Intenta de nuevo.'

/** La ficha de una membresía, solo si es de esta persona. */
function fichaDeMiMembresia(user: SessionUser, membershipId: string) {
  return sinEmpresa('compra: la ficha de mi membresía (puede ser de cualquiera de mis negocios)', (tx) =>
    tx.membership.findFirst({
      where: { id: membershipId, cliente: { supabaseId: user.supabaseId } },
      select: { clienteId: true },
    })
  )
}

/** La ficha de una compra de promoción, solo si es de esta persona. */
function fichaDeMiCompra(user: SessionUser, compraId: string) {
  return sinEmpresa('compra: la ficha de mi promoción (puede ser de cualquiera de mis negocios)', (tx) =>
    tx.productoCompra.findFirst({
      where: { id: compraId, cliente: { supabaseId: user.supabaseId } },
      select: { clienteId: true },
    })
  )
}

export async function elegirPlanDeCualquierEmpresa(
  _prev: SeleccionState,
  formData: FormData
): Promise<SeleccionState> {
  let membershipId: string
  try {
    const user = await getUser()
    if (!user) return { error: 'No autorizado.' }

    const solicitud = await solicitarMembresiaCliente(user, {
      planId: String(formData.get('planId') ?? '').trim(),
      vehicleId: String(formData.get('vehiculoId') ?? '').trim() || undefined,
    })
    if ('error' in solicitud) return solicitud
    membershipId = solicitud.membershipId

    // Si no se pudiera cambiar de negocio, la pantalla de pago ofrece hacerlo: la compra ya quedó guardada.
    const membresia = await fichaDeMiMembresia(user, membershipId)
    if (membresia) await activarFichaDeCliente(user, membresia.clienteId)

    revalidatePath('/mis-membresias')
    revalidatePath('/cliente/planes')
    revalidateTag(NAV_CLIENTE_TAG, 'max')
  } catch (e) {
    console.error('[membresia] elegirPlanDeCualquierEmpresa:', e)
    return { error: ERROR_INESPERADO }
  }
  // Fuera del try: `redirect` lanza y no es un error.
  redirect(`/membresia/${membershipId}`)
}

/** Lo mismo para una membresía (`membershipId`) o una promoción (`compraId`) pendientes en un negocio no activo. */
export async function continuarPagoEnSuEmpresa(
  _prev: SeleccionState,
  formData: FormData
): Promise<SeleccionState> {
  const membershipId = String(formData.get('membershipId') ?? '').trim()
  const compraId = String(formData.get('compraId') ?? '').trim()
  try {
    const user = await getUser()
    if (!user || user.metadata.role !== 'CLIENTE') return { error: 'No autorizado.' }

    const pendiente = membershipId
      ? await fichaDeMiMembresia(user, membershipId)
      : compraId
        ? await fichaDeMiCompra(user, compraId)
        : null
    if (!pendiente) return { error: 'No encontramos esa compra.' }
    if (!(await activarFichaDeCliente(user, pendiente.clienteId))) {
      return { error: 'No pudimos abrir el pago. Intenta de nuevo.' }
    }
    revalidateTag(NAV_CLIENTE_TAG, 'max')
  } catch (e) {
    console.error('[membresia] continuarPagoEnSuEmpresa:', e)
    return { error: ERROR_INESPERADO }
  }
  redirect(membershipId ? `/membresia/${membershipId}` : `/cliente/mis-promociones/${compraId}`)
}
