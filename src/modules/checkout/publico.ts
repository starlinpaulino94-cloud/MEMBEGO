import { getUser } from '@/lib/auth'
import { conEmpresa, sinEmpresa } from '@/lib/tenant'
import { tieneCapacidad } from '@/modules/capacidades/resolver'
import { getCuentasTransferencia } from '@/modules/pagos/metodosDisponibles'
import { empresaRecibePedidos } from '@/modules/orders/publico'
import { empresaOfreceOfertas } from '@/modules/deals/publico'
import { preciosDeVariasEnTx, preciosParaLaPersonaEnTx, type PrecioParaLaPersona } from './service'

/**
 * MARKETPLACE CHECKOUT · lo que la página de pago necesita saber de un negocio público (Fase 8).
 *
 * «Transferencia» solo se ofrece si el negocio tiene el método encendido Y al menos una cuenta activa donde
 * transferir: ofrecer una transferencia sin decir adónde es una trampa. La acción de pagar lo comprueba otra
 * vez, por su cuenta (`hacerCheckout`).
 */

export interface OpcionesDeCheckout {
  companyId: string
  nombre: string
  slug: string
  sucursales: { id: string; nombre: string; direccion: string | null }[]
  /** El horario que el negocio enseña en su perfil. */
  horario: string | null
  transferencia: boolean
}

/** ¿Este negocio (por id) admite pagar por transferencia ahora mismo? Fail-closed. */
export async function transferenciaDisponible(companyId: string): Promise<boolean> {
  const encendida = await tieneCapacidad(companyId, 'PAGO_TRANSFERENCIA').catch(() => false)
  if (!encendida) return false
  return (await getCuentasTransferencia(companyId)).length > 0
}

/** Las opciones de pago de un negocio publicado que recibe pedidos, o `null` si no (o no existe: se ven igual). */
export async function opcionesDeCheckout(companySlug: string): Promise<OpcionesDeCheckout | null> {
  if (!companySlug) return null
  try {
    const e = await sinEmpresa('checkout: empresa pública de la página de pago (por slug)', (tx) =>
      tx.company.findFirst({
        where: { slug: companySlug, isPublished: true, isActive: true, esDemo: false },
        select: { id: true, slug: true, name: true, horario: true, sucursales: { where: { activa: true }, select: { id: true, nombre: true, direccion: true }, orderBy: [{ nombre: 'asc' }, { id: 'asc' }] } },
      })
    )
    if (!e || e.sucursales.length === 0 || !(await empresaRecibePedidos(e.id))) return null
    return { companyId: e.id, nombre: e.name, slug: e.slug, sucursales: e.sucursales, horario: e.horario, transferencia: await transferenciaDisponible(e.id) }
  } catch (err) {
    console.error('[opcionesDeCheckout]', err)
    return null
  }
}

/**
 * ¿Quien pregunta tiene sesión de CLIENTE? Solo decide cuánto detalle de existencias se le enseña en el carrito público;
 * NO es una guardia: sin sesión la lectura se responde igual (con menos detalle).
 */
export async function haySesionDeCliente(): Promise<boolean> {
  return (await getUser())?.metadata.role === 'CLIENTE'
}

/**
 * La ficha de cliente, en ESE negocio, de quien pregunta; `null` sin sesión de cliente o si todavía no es cliente. Solo decide
 * qué ofertas se le enseñan (las que ya usó no se le prometen otra vez); no crea nada ni es una guardia.
 */
export async function fichaDeQuienPregunta(companyId: string): Promise<string | null> {
  const user = await getUser()
  if (user?.metadata.role !== 'CLIENTE') return null
  const ficha = await conEmpresa(companyId, (tx) => tx.cliente.findFirst({ where: { companyId, supabaseId: user.supabaseId }, select: { id: true } }))
  return ficha?.id ?? null
}

/**
 * Lo que cada opción de un producto le cuesta a quien mira la ficha en la app, con la misma cuenta que el carrito. Vacío si el
 * negocio no tiene ofertas o si algo falla: entonces la ficha enseña lo público, y el carrito dirá la verdad antes de pagar.
 */
export async function preciosDeLaFichaParaMi(companySlug: string, varianteIds: string[]): Promise<Record<string, PrecioParaLaPersona>> {
  try {
    const e = await sinEmpresa('checkout: empresa de la ficha (por slug)', (tx) => tx.company.findFirst({ where: { slug: companySlug, isPublished: true, isActive: true, esDemo: false }, select: { id: true } }))
    if (!e || !(await empresaOfreceOfertas(e.id))) return {}
    const customerId = await fichaDeQuienPregunta(e.id)
    return await conEmpresa(e.id, (tx) => preciosParaLaPersonaEnTx(tx, e.id, varianteIds, customerId))
  } catch (err) {
    console.error('[preciosDeLaFichaParaMi]', err)
    return {}
  }
}

/** Los precios de quien mira para muchos productos de un negocio (tarjetas del Inicio). Vacío si no hay ofertas o si algo falla. */
export async function preciosDeTarjetasParaMi(companySlug: string, varianteIds: string[]): Promise<Record<string, PrecioParaLaPersona>> {
  try {
    const e = await sinEmpresa('checkout: empresa de las tarjetas (por slug)', (tx) => tx.company.findFirst({ where: { slug: companySlug, isPublished: true, isActive: true, esDemo: false }, select: { id: true } }))
    if (!e || !(await empresaOfreceOfertas(e.id))) return {}
    const customerId = await fichaDeQuienPregunta(e.id)
    return await conEmpresa(e.id, (tx) => preciosDeVariasEnTx(tx, e.id, varianteIds, customerId))
  } catch (err) {
    console.error('[preciosDeTarjetasParaMi]', err)
    return {}
  }
}
