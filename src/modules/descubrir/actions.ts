'use server'

import { requireRole } from '@/lib/auth/guards'
import { cargarProductos } from '@/modules/home/inicio-nuevo-datos'
import type { ProductoDelInicio } from '@/modules/home/inicio-nuevo'
import { MAX_VISTOS } from './reglas'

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
