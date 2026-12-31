'use server'

import { revalidatePath } from 'next/cache'
import { getUser } from '@/lib/auth'
import { propagarDatosPersonales } from '@/modules/cliente/afiliacion'

const AVISOS = ['notifPromos', 'notifRecordatorios'] as const
export type AvisoPersonal = (typeof AVISOS)[number]

/**
 * Enciende o apaga UN aviso de la persona, en todas sus fichas, sin tocar el resto de su perfil. Recibe cómo queda (no «cambia»):
 * dos toques seguidos no se pisan. La persona sale de la sesión, nunca del formulario.
 */
export async function guardarAviso(aviso: AvisoPersonal, encendido: boolean): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await getUser()
  if (!user || user.metadata.role !== 'CLIENTE') return { ok: false, error: 'No autorizado.' }
  if (!AVISOS.includes(aviso) || typeof encendido !== 'boolean') return { ok: false, error: 'Ese aviso no existe.' }
  const escritas = await propagarDatosPersonales(user.supabaseId, { [aviso]: encendido }).catch(() => 0)
  if (escritas === 0) return { ok: false, error: 'No se pudo guardar. Intenta de nuevo.' }
  revalidatePath('/cliente/ajustes')
  return { ok: true }
}
