import { NextResponse, type NextRequest } from 'next/server'
import { createServerClient, type CookieOptions } from '@supabase/ssr'
import { getSupabaseAnonKey, getSupabaseUrl } from '@/lib/env'
import { dominioDeCookieCompartida, sessionCookieDomain } from '@/lib/site'
import { ROLE_HOME, ROUTE_PROTECTION, ADMIN_ROLES, FULL_ADMIN_ROLES, type AppMetadata } from '@/types'
import {
  adminSectionForPath,
  puedeEntrarAlPanel,
  resolverPermisosUsuario,
  seccionPermitida,
} from '@/lib/auth/permissions'
import { verifyLocalSession } from '@/lib/auth/jwt'
import { destinoParaRol } from '@/lib/auth/destino-seguro'
import { anfitrionDelHost, anfitrionesDelEntorno, cabecerasDelAnfitrion, decidirAnfitrion, estadoDeRedireccion } from '@/lib/anfitriones'
import { cookiesHeredadasALimpiar } from '@/lib/cookies-heredadas'
import { CANAL_COOKIE, CANAL_COOKIE_MAX_AGE, sanitizarCanal } from '@/modules/adquisicion/shared'
import {
  COOKIE_MANTENIMIENTO,
  HORAS_PASE,
  PARAM_MANTENIMIENTO,
  decidirMantenimiento,
  esRutaDeApi,
  htmlMantenimiento,
} from '@/modules/mantenimiento'

type CookieToSet = { name: string; value: string; options?: CookieOptions }

/**
 * Devuelve la regla de protección que aplica a un path, o undefined si es
 * público. Fuente única de verdad: `ROUTE_PROTECTION` en `src/types`.
 */
function matchProtected(path: string) {
  // Estas rutas son públicas (sin contraseña aún): no requieren auth.
  if (path.startsWith('/vendedor/establecer-contrasena')) return undefined
  if (path.startsWith('/cliente/establecer-contrasena')) return undefined
  return ROUTE_PROTECTION.find((r) => path.startsWith(r.prefix))
}

/**
 * Redirect que conserva los Set-Cookie ya escritos en `from` (tokens de
 * sesión refrescados durante getUser). Un redirect "limpio" descartaría el
 * refresh token recién rotado y el navegador reutilizaría el anterior →
 * "Invalid Refresh Token: Already Used" → sesión muerta.
 */
function redirectWithCookies(url: URL, from: NextResponse) {
  const redirect = NextResponse.redirect(url)
  from.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie))
  return redirect
}

/**
 * La dirección del login que recuerda a dónde iba la persona: ruta Y consulta.
 *
 * La consulta importa: `/cliente/explorar?ver=ofertas&q=aire` o `/cliente/carrito/pagar/x?utm=…` deben
 * volver exactamente ahí tras entrar, no a la ruta pelada. La consulta PROPIA de la petición se descarta del
 * login (si no, parámetros como `utm` viajarían dos veces: en el login y dentro de `redirect`). Lo que se
 * obedece al volver lo vuelve a validar `destino-seguro`: solo rutas internas autorizadas.
 */
function haciaElLogin(request: NextRequest, path: string): URL {
  const url = request.nextUrl.clone()
  const destino = path + request.nextUrl.search
  url.pathname = '/login'
  url.search = ''
  url.searchParams.set('redirect', destino)
  return url
}

/** ¿El request trae una cookie de sesión de Supabase? (sb-<ref>-auth-token). */
function hasSupabaseAuthCookie(request: NextRequest) {
  return request.cookies
    .getAll()
    .some((c) => c.name.startsWith('sb-') && c.name.includes('auth-token'))
}

async function procesar(request: NextRequest) {
  // Nonce por petición para la CSP (auditoría · A-04).
  //
  // Se EMITE ya, pero la CSP todavía lleva `'unsafe-inline'` (ver la nota en
  // next.config.ts). Tenerlo disponible es lo que permite dar el último paso
  // —cambiar `'unsafe-inline'` por `'nonce-…'`— cuando se pueda verificar en
  // navegador que ni la hidratación de Next ni el escáner se rompen. Emitirlo
  // ahora no cuesta nada y evita que ese día haya que tocar el proxy bajo
  // presión.
  //
  // `crypto.randomUUID` y no un contador: un nonce predecible es un nonce
  // inútil, porque un XSS podría incluirlo en el script que inyecta.
  const nonce = crypto.randomUUID().replace(/-/g, '')
  request.headers.set('x-nonce', nonce)

  // Esta ruta es pública (el vendedor aún no tiene contraseña): saltar auth.
  // Se setea ANTES de NextResponse.next() para que el header llegue al server component.
  const path = request.nextUrl.pathname
  if (path.startsWith('/vendedor/establecer-contrasena')) {
    request.headers.set('x-skip-vendedor-auth', '1')
  }
  if (path.startsWith('/cliente/establecer-contrasena')) {
    request.headers.set('x-skip-cliente-auth', '1')
  }

  let response = NextResponse.next({ request })
  const matched = matchProtected(path)
  const isLoginPage = path === '/login' || path === '/acceso'

  // MODO MANTENIMIENTO (auditoría · A-08, Fase 5) — lo PRIMERO que se decide.
  //
  // Va antes de Supabase, antes de la cookie de canal y antes de cualquier
  // consulta, porque el momento en que se enciende es justo aquel en que no se
  // puede confiar en la base: restauración en curso, migración a medias,
  // esquema desfasado. Todo lo que haya después de esta comprobación es código
  // que puede fallar; esto no.
  //
  // Ver docs/RECUPERACION.md y docs/runbooks/modo-mantenimiento.md.
  const mantenimiento = decidirMantenimiento({
    modo: process.env.MODO_MANTENIMIENTO,
    pase: process.env.MANTENIMIENTO_PASE,
    path,
    cookie: request.cookies.get(COOKIE_MANTENIMIENTO)?.value,
    parametro: request.nextUrl.searchParams.get(PARAM_MANTENIMIENTO),
  })

  if (mantenimiento === 'bloquear') {
    // 503 y no 200: los buscadores no desindexan por un 503, y QStash y
    // cualquier otro cliente automático reintentan con espera creciente en vez
    // de dar el trabajo por hecho.
    const cabeceras = {
      'Retry-After': '300',
      'Cache-Control': 'no-store',
    }
    return esRutaDeApi(path)
      ? NextResponse.json(
          { error: 'mantenimiento', mensaje: 'Servicio en mantenimiento.' },
          { status: 503, headers: cabeceras }
        )
      : new NextResponse(htmlMantenimiento(), {
          status: 503,
          headers: { ...cabeceras, 'Content-Type': 'text/html; charset=utf-8' },
        })
  }

  if (mantenimiento === 'abrir') {
    // El pase venía en la URL. Se guarda en cookie y se redirige a la MISMA
    // ruta sin el parámetro: así el pase no queda en el historial del
    // navegador, ni en el Referer que se envía al navegar a otro sitio, ni en
    // los enlaces que se copien y peguen desde la barra de direcciones.
    const limpia = request.nextUrl.clone()
    limpia.searchParams.delete(PARAM_MANTENIMIENTO)
    const redirect = NextResponse.redirect(limpia)
    redirect.cookies.set(COOKIE_MANTENIMIENTO, process.env.MANTENIMIENTO_PASE!.trim(), {
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/',
      maxAge: HORAS_PASE * 60 * 60,
    })
    return redirect
  }

  // Atribución de marketing (docs/ADQUISICION.md): si el visitante llega con
  // ?src=facebook (o utm_source), se siembra la cookie de canal ANTES de que
  // se registre. Primer toque: una cookie existente no se sobreescribe.
  const canal = sanitizarCanal(
    request.nextUrl.searchParams.get('src') ??
      request.nextUrl.searchParams.get('utm_source')
  )
  if (canal && !request.cookies.get(CANAL_COOKIE)) {
    response.cookies.set(CANAL_COOKIE, canal, {
      maxAge: CANAL_COOKIE_MAX_AGE,
      path: '/',
      sameSite: 'lax',
      ...dominioDeCookieCompartida(),
    })
  }

  // Rutas públicas SIN sesión: continuar sin tocar Supabase. Evita una llamada
  // de red por cada request anónimo, prefetch o telemetría (el grueso del
  // tráfico) que bajo carga agotaba el rate limit de Auth. Si el request SÍ
  // trae cookie de sesión, seguimos adelante aunque la ruta sea pública: hay
  // que refrescar/rotar el token (getUser lo hace) para no dejar la sesión sin
  // renovar mientras el usuario navega páginas públicas.
  if (!matched && !isLoginPage && !hasSupabaseAuthCookie(request)) {
    return response
  }

  try {
    const supabase = createServerClient(
      getSupabaseUrl(),
      getSupabaseAnonKey(),
      {
        cookies: {
          getAll() {
            return request.cookies.getAll()
          },
          setAll(cookiesToSet: CookieToSet[]) {
            // Etapa 6 · dominio de cookie (SSO cross-subdominio). undefined = host-only.
            const domain = sessionCookieDomain()
            cookiesToSet.forEach(({ name, value }) =>
              request.cookies.set(name, value)
            )
            response = NextResponse.next({ request })
            cookiesToSet.forEach(({ name, value, options }) =>
              response.cookies.set(name, value, domain ? { ...options, domain } : options)
            )
          },
        },
      }
    )

    // Rendimiento (auditoría Enterprise): el middleware corre en CADA request
    // y una validación de red contra Supabase aquí añadía 100–300 ms a cada
    // click de navegación. Camino rápido: verifyLocalSession() verifica la
    // FIRMA del access token de la cookie localmente (jose + SUPABASE_JWT_SECRET),
    // sin red. Si el token sigue fresco (>5 min para expirar) usamos ese user
    // solo para las REDIRECCIONES de UX. La AUTORIZACIÓN real no vive aquí:
    // todas las páginas y server actions validan con getUser() contra el
    // servidor (fail-closed, verificado en docs/MATURITY.md).
    // Cerca de expirar (o sin sesión verificable) sí llamamos getUser(): valida
    // en el servidor Y refresca/rota el token en las cookies — ese refresco
    // solo puede persistirse desde el middleware.
    // Sin SUPABASE_JWT_SECRET configurado, verifyLocalSession() devuelve null y
    // se cae a getSession() (decodifica sin firma) conservando el
    // comportamiento actual, solo para UX — nunca para autorización.
    const REFRESH_MARGIN_S = 5 * 60
    const localSession = await verifyLocalSession(request.cookies.getAll())

    let user: { id: string; email?: string; app_metadata?: unknown } | null = null
    if (localSession) {
      user = {
        id: localSession.user.id,
        email: localSession.user.email,
        app_metadata: localSession.user.appMetadata,
      }
      const tokenFresco = localSession.expiresAt * 1000 > Date.now() + REFRESH_MARGIN_S * 1000
      if (!tokenFresco) {
        const { data: { user: validado } } = await supabase.auth.getUser()
        user = validado
      }
    } else {
      const { data: { user: validado } } = await supabase.auth.getUser()
      user = validado
    }

    if (matched) {
      if (!user) {
        return redirectWithCookies(haciaElLogin(request, path), response)
      }
      const metadata = (user.app_metadata ?? {}) as Partial<AppMetadata>
      const role = metadata.role ?? 'CLIENTE'
      const permisos = resolverPermisosUsuario(metadata.permisos)
      // LA PUERTA DEL PANEL ADMITE DOS LLAVES. El rol la abre de par en par;
      // una sección CONCEDIDA la abre solo para lo concedido —lo de dentro lo
      // sigue decidiendo `seccionPermitida`, una por una—. Sin esto, conceder
      // Clientes a un empleado se guardaba en la base y el rebote ocurría aquí,
      // antes de mirarlo: el módulo de Permisos prometía algo que esta línea
      // deshacía. En el resto de prefijos manda el rol, como siempre.
      const puedeEntrar =
        matched.prefix === '/admin'
          ? puedeEntrarAlPanel(role, permisos)
          : matched.roles.includes(role)
      if (!puedeEntrar) {
        const url = request.nextUrl.clone()
        url.pathname = ROLE_HOME[role]
        return redirectWithCookies(url, response)
      }
      // Autorización fina del panel: el rol da la base y los PERMISOS del
      // empleado (módulo de Permisos, espejados en app_metadata) la ajustan —
      // negar 'pagos' a un cajero también le cierra la VISTA, no solo las
      // acciones. 'dashboard' siempre se permite para cualquier rol admin,
      // para que el destino del redirect nunca vuelva a fallar el gate.
      // Los cambios de permisos llegan aquí con el refresco del token; la
      // barrera inmediata son las server actions (requireSection lee la BD).
      if (path.startsWith('/admin')) {
        const section = adminSectionForPath(path)
        // El panel de inicio es gratis para quien el ROL mete en /admin, y
        // solo para ese: es el destino del rebote y no puede fallar su propio
        // gate. Quien entra por una concesión no lo tiene concedido —ni debe—,
        // así que a él se le mide como a cualquier otra sección y su rebote va
        // a su casa. Darle el dashboard habría sido un bucle o una pantalla de
        // la que no es dueño.
        const deSerie = ADMIN_ROLES.includes(role)
        const bloqueado = section
          ? !(deSerie && section === 'dashboard') &&
            !seccionPermitida(role, section, permisos)
          : // Path de /admin no reconocido: mismo trato de siempre — los
            // roles plenos pasan, los acotados no (fail-closed).
            !FULL_ADMIN_ROLES.includes(role)
        if (bloqueado) {
          const url = request.nextUrl.clone()
          url.pathname = deSerie ? '/admin/dashboard' : ROLE_HOME[role]
          return redirectWithCookies(url, response)
        }
      }
    }

    // Redirect logged-in users away from the login pages (sin entrar en bucle si vienen de un redirect)
    if (isLoginPage && user) {
      const redirectTo = request.nextUrl.searchParams.get('redirect')
      const metadata = (user.app_metadata ?? {}) as Partial<AppMetadata>
      const role = metadata.role ?? 'CLIENTE'
      const roleHome = ROLE_HOME[role]
      // El destino pedido solo se obedece si es una ruta interna AUTORIZADA que
      // ese rol puede abrir (ver `destino-seguro`): sin redirecciones abiertas, sin
      // bucles hacia el propio login, y sin mandar a un administrador a un flujo
      // de cliente. En cualquier otro caso, a su casa — en un solo salto.
      const destino = destinoParaRol(redirectTo, role, roleHome, {
        puedeEntrarAlPanel: puedeEntrarAlPanel(role, resolverPermisosUsuario(metadata.permisos)),
      })
      return redirectWithCookies(new URL(destino, request.url), response)
    }
  } catch (err) {
    // Fail-closed: si la verificación de auth falla (Supabase caído, env
    // faltante) NO dejamos pasar rutas protegidas — redirigimos a /login.
    // Las rutas públicas continúan normalmente.
    console.error('[proxy] auth check failed:', err)
    if (matched) {
      return redirectWithCookies(haciaElLogin(request, path), response)
    }
  }

  return response
}

/**
 * LA PUERTA: primero se decide a qué host pertenece la petición (separación landing/app · F7) y solo después corre todo lo
 * demás. Con los dos dominios activos, la landing no sirve rutas de la app ni la app rutas de la landing: se redirigen
 * (307, reversible) al host que corresponde, conservando ruta y consulta. Sin las variables de entorno de los dos
 * dominios, o con un host que no es ninguno de los dos (local, previews), `decidirAnfitrion` siempre dice «seguir» y
 * esto es idéntico a lo de antes.
 */
export async function proxy(request: NextRequest) {
  const anfitriones = anfitrionesDelEntorno()
  if (anfitriones) {
    const host = request.headers.get('host')
    const decision = decidirAnfitrion(
      { host, ruta: request.nextUrl.pathname, busqueda: request.nextUrl.search, metodo: request.method },
      anfitriones
    )
    if (decision.accion === 'redirigir') {
      const salto = NextResponse.redirect(decision.destino, estadoDeRedireccion(process.env.ANFITRIONES_REDIRECCION_PERMANENTE === '1'))
      for (const [clave, valor] of Object.entries(cabecerasDelAnfitrion(host, anfitriones))) salto.headers.set(clave, valor)
      return salto
    }
    const respuesta = await procesar(request)
    for (const [clave, valor] of Object.entries(cabecerasDelAnfitrion(host, anfitriones))) respuesta.headers.set(clave, valor)
    // Con el dominio compartido, las cookies de sesión *host-only* de antes del corte sobran y pueden mezclar trozos con las
    // nuevas: se borran una vez por navegador y host (ver `cookies-heredadas.ts`). Se añaden como líneas crudas porque el
    // mapa de cookies de Next va por nombre y no distingue la compartida de la *host-only*.
    for (const linea of cookiesHeredadasALimpiar({
      nombres: request.cookies.getAll().map((c) => c.name),
      dominioCompartido: sessionCookieDomain(),
      anfitrion: anfitrionDelHost(host, anfitriones),
      habilitada: process.env.ANFITRIONES_LIMPIAR_COOKIES_HEREDADAS !== '0',
    })) {
      respuesta.headers.append('Set-Cookie', linea)
    }
    return respuesta
  }
  return procesar(request)
}

export const config = {
  matcher: [
    // Excluye estáticos, imágenes, el túnel de Sentry (/monitoring) y
    // endpoints operativos que nunca requieren sesión.
    '/((?!_next/static|_next/image|favicon.ico|monitoring|api/health|api/cron|api/webhooks|api/pagos/cardnet-token/3ds/retorno|sitemap\\.xml|robots\\.txt|manifest\\.json|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
