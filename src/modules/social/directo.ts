import { revalidatePath } from 'next/cache'
import { conEmpresa, sinEmpresa } from '@/lib/tenant'
import { formSubmitLimiter } from '@/lib/rate-limit'
import { asegurarClienteEnEmpresa } from '@/modules/cliente/afiliacion'

/**
 * Seguir y favoritas con el `userId` EXPLÍCITO. Viven aparte, en un archivo SIN `'use server'`, a propósito: una función
 * exportada desde un archivo `'use server'` es un endpoint que cualquier navegador puede invocar, y estas dos reciben a
 * QUIÉN seguir como argumento. Las llaman las acciones de `actions.ts` (con el usuario de la sesión) y el BFF de la app
 * del cliente (con el usuario de su token).
 */

export interface SocialResult {
  error?: string
  following?: boolean
  esFavorita?: boolean
  guardada?: boolean
}

/** Pantallas donde se ve lo que cambia al seguir: la relación y, si hubo regalo de bienvenida, sus beneficios. */
function refrescarSeguimiento() {
  try {
    revalidatePath('/cliente/empresas')
    revalidatePath('/cliente/explorar')
    revalidatePath('/mis-membresias')
    revalidatePath('/cliente/mis-promociones')
    revalidatePath('/cliente/ayuda')
  } catch {}
}

/**
 * SEGUIR ES UNIRSE (decisión del dueño, 23-12-2026).
 *
 * Seguir deja a la persona como cliente de la empresa: ficha, seguimiento y bienvenida (una sola vez), sin pedirle nada y
 * sin cambiarle el negocio activo. La empresa pasa a ver su nombre, teléfono y correo; la pantalla lo avisa junto al botón
 * (`AVISO_AL_SEGUIR`). Es el único camino: botón «Seguir», favorita y la app pasan por aquí.
 */
async function seguirYUnirse(userId: string, companyId: string): Promise<{ error: string } | null> {
  const [company, persona] = await sinEmpresa('social: la empresa que se sigue y la cuenta que la sigue', (tx) =>
    Promise.all([
      tx.company.findUnique({ where: { id: companyId }, select: { isActive: true, isPublished: true, esDemo: true } }),
      tx.user.findUnique({ where: { id: userId }, select: { supabaseId: true, email: true, role: true } }),
    ])
  )
  if (!company || !company.isActive || !company.isPublished || company.esDemo) return { error: 'Empresa no disponible.' }
  if (!persona || persona.role !== 'CLIENTE') return { error: 'Solo una cuenta de cliente puede seguir empresas.' }
  // Cada «seguir» nuevo crea una ficha: con freno.
  if (!(await formSubmitLimiter(`seguir:${userId}`))) {
    return { error: 'Demasiados intentos. Intenta de nuevo en unos minutos.' }
  }
  const alta = await asegurarClienteEnEmpresa(persona.supabaseId, persona.email, companyId)
  return 'error' in alta ? { error: alta.error } : null
}

/**
 * Para quien seguía un negocio ANTES de que seguir significara unirse: sigue sin ficha. No se le crea en silencio (la
 * empresa pasaría a ver sus datos sin haberlo aceptado): lo pide con un botón.
 */
export async function unirseASeguidaDirecto(userId: string, companyId: string): Promise<SocialResult> {
  try {
    const fallo = await seguirYUnirse(userId, companyId)
    if (fallo) return fallo
    refrescarSeguimiento()
    return { following: true }
  } catch (e) {
    console.error('[social] unirseASeguidaDirecto', e)
    return { error: 'No se pudo completar. Intenta de nuevo.' }
  }
}

/** Seguir / dejar de seguir una empresa con userId explícito (BFF y actions). */
export async function toggleSeguirEmpresaDirecto(
  userId: string,
  companyId: string
): Promise<SocialResult> {
  try {
    const existing = await conEmpresa(companyId, (tx) =>
      tx.companyFollow.findUnique({ where: { userId_companyId: { userId, companyId } }, select: { id: true } })
    )
    // Dejar de seguir corta los avisos y nada más: la ficha y la membresía se quedan. Se puede siempre, aunque la
    // empresa ya no esté en la vitrina.
    if (existing) {
      await conEmpresa(companyId, (tx) => tx.companyFollow.deleteMany({ where: { id: existing.id } }))
      refrescarSeguimiento()
      return { following: false }
    }

    const fallo = await seguirYUnirse(userId, companyId)
    if (fallo) return fallo
    refrescarSeguimiento()
    return { following: true }
  } catch (e) {
    console.error('[social] toggleSeguirEmpresaDirecto', e)
    return { error: 'No se pudo completar. Intenta de nuevo.' }
  }
}

/** Marcar / desmarcar una empresa seguida como favorita con userId explícito. */
export async function toggleFavoritaEmpresaDirecto(
  userId: string,
  companyId: string
): Promise<SocialResult> {
  try {
    const where = { userId_companyId: { userId, companyId } }
    const follow = await conEmpresa(companyId, (tx) =>
      tx.companyFollow.findUnique({ where, select: { id: true, esFavorita: true } })
    )
    // Marcar favorita implica seguir, y seguir implica unirse.
    if (!follow) {
      const fallo = await seguirYUnirse(userId, companyId)
      if (fallo) return fallo
    }
    const updated = await conEmpresa(companyId, (tx) =>
      tx.companyFollow.update({ where, data: { esFavorita: !follow?.esFavorita }, select: { esFavorita: true } })
    )
    refrescarSeguimiento()
    return { following: true, esFavorita: updated.esFavorita }
  } catch (e) {
    console.error('[social] toggleFavoritaEmpresaDirecto', e)
    return { error: 'No se pudo completar. Intenta de nuevo.' }
  }
}
