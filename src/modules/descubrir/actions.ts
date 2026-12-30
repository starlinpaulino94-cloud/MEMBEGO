'use server'

import { revalidatePath } from 'next/cache'
import { getUser } from '@/lib/auth'
import { requireRole } from '@/lib/auth/guards'
import { cargarProductos } from '@/modules/home/inicio-nuevo-datos'
import type { ProductoDelInicio } from '@/modules/home/inicio-nuevo'
import { ponerGuardado } from './guardados'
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
