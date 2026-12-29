import { cache } from 'react'
import { supabaseAuthService } from '@/lib/auth/auth-service'
import type { SessionUser } from '@/types'

/**
 * User of the current request, validated against the Supabase server.
 *
 * Wrapped in React.cache(): within a single RSC request (layout + page +
 * guards) the network validation runs ONCE instead of once per guard/query
 * that needs the user.
 *
 * Failure semantics live in `supabaseAuthService.getUser()`: transient auth
 * outages (429/5xx/network) are retried once and, if they persist, fall back
 * to a locally verified access token instead of logging the user out. A real
 * rejection (401) returns `null`.
 */
export const getSesion = cache((): Promise<SessionUser | null> => supabaseAuthService.getUser())

/**
 * Quien puede ACTUAR en esta petición. Es la sesión, salvo para el personal de una empresa suspendida, que aquí cuenta
 * como nadie: así lo rechazan todas las guardias y comprobaciones a mano sin tener que acordarse una por una. Sus datos no
 * se tocan. Solo la usan sin filtro (`getSesion`) la pantalla que lo explica y el cambio de empresa.
 */
export const getUser = cache(async (): Promise<SessionUser | null> => {
  const user = await getSesion()
  if (!user) return null
  const { personalSuspendido } = await import('@/modules/empresas/suspension')
  return (await personalSuspendido(user)) ? null : user
})

/** Auth provider abstraction used by server actions and middleware. */
export const authService = supabaseAuthService
