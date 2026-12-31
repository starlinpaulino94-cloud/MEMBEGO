'use server'

/** Poner como principal y quitar una tarjeta guardada. La persona sale de la sesión y la tarjeta tiene que ser suya. */
import { revalidatePath } from 'next/cache'
import { getUser } from '@/lib/auth'
import { eliminarTarjeta, establecerTarjetaPredeterminada } from './cardnetTokenGuardado'
import { fichaDeMiTarjeta } from './mis-tarjetas'

export interface RespuestaDeTarjeta {
  readonly success?: boolean
  readonly error?: string
}

const NO_ESTA = 'No encontramos esa tarjeta. Puede que ya la hayas quitado.'
const FALLO = 'No se pudo completar. Intenta de nuevo.'

async function mia(tarjetaId: unknown) {
  if (typeof tarjetaId !== 'string' || !tarjetaId || tarjetaId.length > 100) return null
  const user = await getUser()
  if (!user || user.metadata.role !== 'CLIENTE') return null
  return fichaDeMiTarjeta(user.supabaseId, tarjetaId)
}

export async function usarComoPrincipal(tarjetaId: string): Promise<RespuestaDeTarjeta> {
  try {
    const ficha = await mia(tarjetaId)
    if (!ficha) return { error: NO_ESTA }
    if (!(await establecerTarjetaPredeterminada(tarjetaId, ficha.clienteId, ficha.companyId))) return { error: 'Esa tarjeta no se puede usar. Revisa si está vencida.' }
    revalidatePath('/cliente/ajustes/tarjetas')
    return { success: true }
  } catch (e) {
    console.error('[mis-tarjetas] principal:', e)
    return { error: FALLO }
  }
}

export async function quitarTarjeta(tarjetaId: string): Promise<RespuestaDeTarjeta> {
  try {
    const ficha = await mia(tarjetaId)
    if (!ficha) return { error: NO_ESTA }
    // «pendiente» también es quitada: aquí ya no se puede usar y el banco termina de borrarla después.
    if ((await eliminarTarjeta(tarjetaId, ficha.clienteId, ficha.companyId)) === 'no_encontrada') return { error: NO_ESTA }
    revalidatePath('/cliente/ajustes/tarjetas')
    return { success: true }
  } catch (e) {
    console.error('[mis-tarjetas] quitar:', e)
    return { error: FALLO }
  }
}
