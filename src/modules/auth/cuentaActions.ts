'use server'

import { revalidatePath } from 'next/cache'
import { requireUser } from '@/lib/auth/guards'
import { sinEmpresa } from '@/lib/tenant'

export type CuentaActionState = { ok?: boolean; error?: string }

/** La persona cambia SU nombre. Nunca el de otra: el id sale de la sesión, no del formulario. */
export async function actualizarMiNombre(_prev: CuentaActionState, formData: FormData): Promise<CuentaActionState> {
  const user = await requireUser()
  const nombre = String(formData.get('nombre') ?? '').replace(/\s+/g, ' ').trim()
  if (nombre.length < 2) return { error: 'Escribe tu nombre (al menos 2 letras).' }
  if (nombre.length > 80) return { error: 'El nombre es demasiado largo (máximo 80 caracteres).' }
  try {
    await sinEmpresa('cuenta: la persona cambia su propio nombre', (tx) =>
      tx.user.update({ where: { id: user.metadata.dbUserId }, data: { name: nombre } })
    )
  } catch {
    return { error: 'No se pudo guardar. Inténtalo de nuevo.' }
  }
  revalidatePath('/cuenta')
  return { ok: true }
}
