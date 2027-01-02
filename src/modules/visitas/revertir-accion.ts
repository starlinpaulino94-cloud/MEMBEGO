'use server'

import { revalidatePath } from 'next/cache'
import { requireSection } from '@/lib/auth/guards'
import { fichaDeVisita } from './hoy'
import { sePuedeRevertir } from './hoy-nucleo'
import { revertirVisita } from './reversa'

/**
 * Revertir una visita de hoy desde el panel. Hace falta el permiso «Revertir una visita» y un motivo; la reversa guarda quién, cuándo
 * y por qué, y devuelve el uso una sola vez aunque dos personas lo pidan a la vez.
 */
export async function revertirVisitaDeHoy(visitId: string, motivo: string): Promise<{ ok?: boolean; error?: string }> {
  const user = await requireSection('scanner', 'revertir')
  if (!user) return { error: 'No tienes permiso para revertir visitas.' }
  const companyId = user.metadata.companyId
  const quien = user.metadata.dbUserId
  // Sin la persona identificada no se puede guardar quién lo hizo, y eso no es opcional.
  if (!companyId || !quien) return { error: 'No pudimos identificarte en esta empresa. Vuelve a entrar e inténtalo de nuevo.' }
  const razon = motivo.trim().slice(0, 300)
  if (razon.length < 3) return { error: 'Escribe el motivo.' }

  const visita = await fichaDeVisita(companyId, visitId).catch(() => undefined)
  if (visita === undefined) return { error: 'No se pudo leer la visita. Intenta de nuevo en un momento.' }
  if (!visita) return { error: 'Esa visita no es de hoy o no es de tu empresa.' }
  if (visita.estado === 'anulada') return { error: 'Ese uso ya se anuló en Movimientos. Si hay que devolvérselo al cliente, súmaselo en su membresía con «Ajustar usos».' }
  if (!sePuedeRevertir(visita)) return { error: 'Esa visita ya estaba revertida.' }

  const r = await revertirVisita({ origen: 'PANEL', dbUserId: quien, companyId }, visitId, razon)
  if (!r.ok) return { error: r.mensaje }
  for (const ruta of ['/admin/scanner/visitas', '/admin/scanner', '/admin/registros', '/admin/membresias', '/admin/dashboard']) revalidatePath(ruta)
  return r.aplicada ? { ok: true } : { error: 'Esa visita ya estaba revertida.' }
}
