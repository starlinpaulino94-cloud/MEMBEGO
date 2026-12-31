'use server'

import { revalidatePath } from 'next/cache'
import { getUser } from '@/lib/auth'
import { requireRole } from '@/lib/auth/guards'
import { cargarProductos } from '@/modules/home/inicio-nuevo-datos'
import type { ProductoDelInicio } from '@/modules/home/inicio-nuevo'
import { ponerGuardado } from './guardados'
import { combinanCon, MAX_PARECIDOS } from './datos'
import { esTipoGuardado, MAX_VISTOS, type TipoGuardado } from './reglas'

/**
 * El historial de navegación vive en el teléfono, que solo guarda qué productos se abrieron. Los datos se piden aquí cada vez:
 * así el precio es el de hoy para esa persona y lo que dejó de publicarse no aparece.
 */
export async function productosVistos(ids: string[]): Promise<ProductoDelInicio[]> {
  await requireRole('CLIENTE')
  if (!Array.isArray(ids)) return []
  const pedidos = ids.filter((id): id is string => typeof id === 'string' && id.length > 0 && id.length <= 64).slice(0, MAX_VISTOS)
  if (pedidos.length === 0) return []
  const productos = await cargarProductos({ ids: pedidos })
  const porId = new Map(productos.map((p) => [p.id, p]))
  return pedidos.flatMap((id) => porId.get(id) ?? [])
}

/** «Sigue mirando»: lo último que se abrió en este teléfono y después lo demás, sin lo que se acaba de comprar ni lo agotado. */
export async function sigueMirando(vistos: string[], comprados: string[]): Promise<ProductoDelInicio[]> {
  const [abiertos, todos] = await Promise.all([productosVistos(vistos), cargarProductos().catch(() => [])])
  const ya = new Set(Array.isArray(comprados) ? comprados : [])
  const unicos = new Map([...abiertos, ...todos].map((p) => [p.id, p]))
  return [...unicos.values()].filter((p) => !p.agotado && !ya.has(p.id)).slice(0, MAX_PARECIDOS)
}

/**
 * El corazón de una ficha. El navegador dice QUÉ y si queda guardado o no; DE QUIÉN es lo dice la sesión. Se manda el estado final y no
 * «cambia», para que un doble toque o un reintento no lo deje al revés.
 */
export async function guardarProducto(tipo: TipoGuardado, id: string, guardar: boolean): Promise<{ guardado?: boolean; error?: string }> {
  const user = await getUser()
  if (!user?.metadata.dbUserId || user.metadata.role !== 'CLIENTE') return { error: 'Inicia sesión como cliente para guardar.' }
  if (!esTipoGuardado(tipo) || typeof id !== 'string' || !id || id.length > 64 || typeof guardar !== 'boolean') return { error: 'No encontramos ese producto.' }
  try {
    if (!(await ponerGuardado(user.metadata.dbUserId, tipo, id, guardar))) return { error: 'Ese producto ya no está disponible.' }
    revalidatePath('/cliente/guardados')
    return { guardado: guardar }
  } catch (e) {
    console.error('[guardados] guardarProducto', e)
    return { error: 'No se pudo guardar. Intenta de nuevo.' }
  }
}

/** «Guardar para después» del carrito, uno o varios. Dice cuáles quedaron guardados: solo esos salen del carrito. */
export async function guardarVarios(ids: string[]): Promise<{ guardados: string[]; error?: string }> {
  const user = await getUser()
  const userId = user?.metadata.role === 'CLIENTE' ? user.metadata.dbUserId : null
  if (!userId) return { guardados: [], error: 'Inicia sesión como cliente para guardar.' }
  if (!Array.isArray(ids)) return { guardados: [], error: 'No encontramos esos productos.' }
  const limpios = [...new Set(ids.filter((id): id is string => typeof id === 'string' && id.length > 0 && id.length <= 64))].slice(0, MAX_GUARDAR_JUNTOS)
  const guardados: string[] = []
  try {
    for (const id of limpios) if (await ponerGuardado(userId, 'producto', id, true)) guardados.push(id)
    revalidatePath('/cliente/guardados')
    return guardados.length > 0 ? { guardados } : { guardados, error: 'Esos productos ya no están disponibles.' }
  } catch (e) {
    console.error('[guardados] guardarVarios', e)
    return { guardados, error: 'No se pudo guardar. Intenta de nuevo.' }
  }
}

const MAX_GUARDAR_JUNTOS = 60

/** «Combina con tu carrito»: el carrito vive en el teléfono, así que la pantalla dice qué hay y el servidor busca qué más enseñar. */
export async function combinaConMiCarrito(ids: string[]): Promise<{ titulo: string; productos: ProductoDelInicio[] }> {
  await requireRole('CLIENTE')
  const limpios = Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string' && id.length > 0 && id.length <= 64).slice(0, MAX_GUARDAR_JUNTOS) : []
  return combinanCon(limpios)
}
