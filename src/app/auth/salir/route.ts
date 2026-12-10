import { NextResponse, type NextRequest } from 'next/server'
import { createRouteClient } from '@/lib/supabase/route-client'
import { esDelMismoOrigen } from '@/lib/auth/mismo-origen'
import { sessionCookieDomain } from '@/lib/site'

export const dynamic = 'force-dynamic'

/**
 * CERRAR SESIÓN.
 *
 * Era una Server Action con `redirect('/login')`. Mal sitio para esto: la
 * acción borra la cookie y, acto seguido, Next renderiza `/login` DENTRO de la
 * misma respuesta reenviando la cookie ANTIGUA (ya revocada) → el proxy la ve
 * como sesión viva y rebota al panel, o falla con «Refresh Token Not Found», y
 * el cliente de Next acaba con «An unexpected response was received from the
 * server» y la pantalla «Algo salió mal» justo al salir.
 *
 * Aquí es un POST normal con respuesta 303: el navegador recibe las cookies
 * borradas y hace una navegación COMPLETA a `/login`, sin árbol de cliente
 * viejo ni payload RSC de por medio. Si el cierre remoto falla (red, token ya
 * caducado) igualmente se expiran las cookies de sesión en este navegador:
 * salir nunca debe terminar en una pantalla de error.
 */
export async function POST(request: NextRequest) {
  const destino = new URL('/login', request.nextUrl.origin)
  // 303: convierte el POST en un GET al seguir la redirección.
  const respuesta = NextResponse.redirect(destino, 303)
  respuesta.headers.set('Cache-Control', 'no-store')

  // Una página ajena no puede cerrarle la sesión a nadie (logout CSRF).
  if (!esDelMismoOrigen(request)) return respuesta

  const supabase = createRouteClient(request, respuesta)
  try {
    await supabase.auth.signOut()
  } catch (e) {
    console.error('[auth/salir] signOut falló:', e)
  }

  // Red de seguridad: si signOut no llegó a escribir el borrado, se expira aquí.
  const domain = sessionCookieDomain()
  for (const { name } of request.cookies.getAll()) {
    if (name.startsWith('sb-') && name.includes('auth-token')) {
      respuesta.cookies.set(name, '', {
        path: '/',
        maxAge: 0,
        ...(domain ? { domain } : {}),
      })
    }
  }

  return respuesta
}
