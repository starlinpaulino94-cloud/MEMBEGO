'use server'

/**
 * EL CARRITO DEL DISEÑO NUEVO · acciones. Solo para la cuenta de cliente que hizo la petición; no crean pedidos ni apartan nada.
 *
 * El carrito vive en el navegador, que solo dice qué opciones y cuántas. Nombres, precios, ofertas y existencias los pone el servidor.
 */
import { getUser } from '@/lib/auth'
import { createRateLimiter, formSubmitLimiter } from '@/lib/rate-limit'
import { landingUrl } from '@/lib/site'
import type { TiendaAlDetalle } from './carrito-nuevo'
import { crearCarritoCompartido, type CarritoParaCompartir } from './compartir'
import { carritoAlDetalle } from './detalle'
import { MAX_LINEAS_CARRITO, MAX_NEGOCIOS_EN_CARRITO } from './domain'

const limiteLecturas = createRateLimiter({ interval: 60 * 1000, maxRequests: 90, name: 'carrito-nuevo' })

export async function verMiCarrito(varianteIds: string[]): Promise<{ ok: true; tiendas: TiendaAlDetalle[] } | { ok: false; error: string }> {
  const user = await getUser()
  if (!user || user.metadata.role !== 'CLIENTE') return { ok: false, error: 'Inicia sesión para ver tu carrito.' }
  if (!(await limiteLecturas(user.supabaseId))) return { ok: false, error: 'Demasiadas consultas. Espera un momento.' }
  const ids = Array.isArray(varianteIds) ? varianteIds.filter((id): id is string => typeof id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(id)).slice(0, MAX_LINEAS_CARRITO * MAX_NEGOCIOS_EN_CARRITO) : []
  try {
    return { ok: true, tiendas: await carritoAlDetalle(ids) }
  } catch (e) {
    console.error('[carrito] verMiCarrito', e)
    return { ok: false, error: 'No se pudo cargar tu carrito. Intenta de nuevo.' }
  }
}

export async function compartirMiCarrito(lineas: unknown): Promise<({ ok: true } & CarritoParaCompartir) | { ok: false; error: string }> {
  const user = await getUser()
  const userId = user?.metadata.role === 'CLIENTE' ? user.metadata.dbUserId : null
  if (!userId) return { ok: false, error: 'Inicia sesión para compartir tu carrito.' }
  if (!(await formSubmitLimiter(userId))) return { ok: false, error: 'Demasiados intentos. Intenta de nuevo en unos minutos.' }
  try {
    const r = await crearCarritoCompartido(userId, lineas, landingUrl())
    return r ? { ok: true, ...r } : { ok: false, error: 'Nada de lo que elegiste está disponible ahora.' }
  } catch (e) {
    console.error('[carrito] compartirMiCarrito', e)
    return { ok: false, error: 'No se pudo crear el enlace. Intenta de nuevo.' }
  }
}
