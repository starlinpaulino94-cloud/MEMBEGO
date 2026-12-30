'use server'

/**
 * «Obtener» el plan que se está mirando, sea del negocio que sea, y volver a un pago que quedó pendiente en un negocio
 * que no es el activo. Las reglas de la compra viven en `cliente-service.ts`; aquí solo se prepara lo que falta (ficha y
 * vehículo) y se deja la sesión en ese negocio para poder pagar.
 */
import { revalidatePath, revalidateTag } from 'next/cache'
import { redirect } from 'next/navigation'
import { conEmpresa, sinEmpresa } from '@/lib/tenant'
import { formatPrice } from '@/lib/format'
import { asegurarClienteEnEmpresa, fichaEnEmpresa } from '@/modules/cliente/afiliacion'
import { miVehiculoDeOtroNegocio, registrarVehiculoPorTipo, type VehiculoMio } from '@/modules/cliente/vehiculo-por-tipo'
import { categoriaDeEmpresa, vehiculosDe } from '@/modules/elegibilidad'
import { flujoRequiereVehiculo } from '@/modules/onboarding/flujos'
import { EMPRESA_EN_VITRINA } from '@/modules/promociones/vigencia'
import { getUser } from '@/lib/auth'
import { activarFichaDeCliente } from '@/modules/cliente/ficha-activa'
import { NAV_CLIENTE_TAG } from '@/modules/cliente/cacheTags'
import { solicitarMembresiaCliente } from '@/modules/membresia/cliente-service'
import type { SeleccionState } from '@/modules/membresia/actions'
import type { SessionUser } from '@/types'
import { empresaSuspendida, MENSAJE_NEGOCIO_SUSPENDIDO } from '@/modules/empresas/suspension'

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

export interface TipoElegible {
  id: string
  nombre: string
  /** El precio de ESTE plan para ese tipo. */
  precioTexto: string
}

export interface ObtenerState {
  error?: string
  /** La compra quedó creada: la pantalla abre ahí mismo la hoja de pago. */
  membershipId?: string
  /** Carwash sin vehículo: falta decir el tipo (un toque). `mio` es su carro de otro negocio, para reutilizarlo. */
  elegirVehiculo?: { tipos: TipoElegible[]; mio: VehiculoMio | null }
}

/**
 * «OBTENER» un plan desde donde se está mirando, sea del negocio que sea.
 *
 * Seguir es unirse, así que primero se compra: crea la ficha si falta, pide el tipo de vehículo solo si el negocio lo
 * necesita, y deja la membresía pendiente con las reglas de siempre (`solicitarMembresiaCliente`).
 */
export async function obtenerPlan(_prev: ObtenerState, formData: FormData): Promise<ObtenerState> {
  try {
    const user = await getUser()
    if (!user || user.metadata.role !== 'CLIENTE') return { error: 'No autorizado.' }
    const planId = String(formData.get('planId') ?? '').trim()
    const tipoVehiculoId = String(formData.get('tipoVehiculoId') ?? '').trim()
    const reusarDe = String(formData.get('reusarVehiculoId') ?? '').trim() || undefined

    const plan = await sinEmpresa('compra: el plan que se quiere obtener', (tx) =>
      tx.plan.findFirst({
        where: {
          id: planId,
          activo: true,
          // Del negocio propio siempre; de otro, solo lo que está a la vista (no se crean fichas en negocios ocultos).
          OR: [{ company: EMPRESA_EN_VITRINA }, ...(user.metadata.companyId ? [{ companyId: user.metadata.companyId }] : [])],
        },
        select: {
          companyId: true,
          precio: true,
          company: { select: { moneda: true, idioma: true } },
          preciosPorCategoria: { where: { activo: true }, select: { tipoVehiculoId: true, precio: true } },
        },
      })
    )
    if (!plan) return { error: 'Este plan ya no está disponible para solicitarse en línea.' }
    const { companyId } = plan
    if (await empresaSuspendida(companyId)) return { error: MENSAJE_NEGOCIO_SUSPENDIDO }

    let vehicleId: string | undefined
    const { categoria, tipos } = await conEmpresa(companyId, async (tx) => ({
      categoria: await categoriaDeEmpresa(tx, companyId),
      tipos: await tx.tipoVehiculo.findMany({
        where: { companyId, activo: true },
        select: { id: true, nombre: true },
        orderBy: { orden: 'asc' },
      }),
    }))
    if (flujoRequiereVehiculo(categoria) && tipos.length > 0) {
      const ficha = await fichaEnEmpresa(user.supabaseId, companyId)
      const tieneTipo = ficha
        ? await conEmpresa(companyId, async (tx) => (await vehiculosDe(tx, ficha)).some((v) => v.tipoVehiculoId))
        : false
      if (!tieneTipo) {
        if (!tipoVehiculoId) {
          return {
            elegirVehiculo: {
              tipos: tipos.map((t) => ({
                id: t.id,
                nombre: t.nombre,
                precioTexto: formatPrice(
                  Number(plan.preciosPorCategoria.find((p) => p.tipoVehiculoId === t.id)?.precio ?? plan.precio),
                  plan.company
                ),
              })),
              mio: await miVehiculoDeOtroNegocio(user.supabaseId, companyId),
            },
          }
        }
        // El tipo tiene que ser de ESTE negocio antes de crear nada en él.
        if (!tipos.some((t) => t.id === tipoVehiculoId)) return { error: 'Ese tipo de vehículo ya no está disponible.' }
        const alta = await asegurarClienteEnEmpresa(user.supabaseId, user.email, companyId)
        if ('error' in alta) return { error: alta.error }
        const carro = await registrarVehiculoPorTipo({
          supabaseId: user.supabaseId,
          clienteId: alta.clienteId,
          companyId,
          tipoVehiculoId,
          reusarDe,
        })
        if ('error' in carro) return carro
        vehicleId = carro.vehiculoId
      }
    }

    const solicitud = await solicitarMembresiaCliente(user, { planId, vehicleId })
    if ('error' in solicitud) return { error: solicitud.error }
    const { membershipId } = solicitud

    // Si no se pudiera cambiar de negocio, la pantalla de la membresía ofrece hacerlo: la compra ya quedó guardada.
    const membresia = await fichaDeMiMembresia(user, membershipId)
    if (membresia) await activarFichaDeCliente(user, membresia.clienteId)
    revalidatePath('/mis-membresias')
    revalidateTag(NAV_CLIENTE_TAG, 'max')
    return { membershipId }
  } catch (e) {
    console.error('[membresia] obtenerPlan:', e)
    return { error: ERROR_INESPERADO }
  }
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
