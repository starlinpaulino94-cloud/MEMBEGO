import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ArrowLeft, KeyRound, Mail, User } from 'lucide-react'
import { requireUser } from '@/lib/auth/guards'
import { ROLE_HOME } from '@/types'
import { roleLabel } from '@/components/layout/nav-config'
import { datosDeMiCuenta } from '@/modules/auth/cuenta'
import { NombreForm } from '@/components/cuenta/NombreForm'
import { Button } from '@/components/ui/button'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Mi cuenta', robots: { index: false, follow: false } }

/**
 * MI CUENTA — el único sitio donde el personal ve y cambia sus propios datos.
 *
 * Existe porque el correo dejó de enseñarse en la cabecera y en el menú de perfil: quien lo quiera ver viene aquí. Es de la
 * persona que la abre y de nadie más (el id sale de la sesión). El cliente tiene la suya en `/cliente/perfil`.
 */
export default async function MiCuentaPage() {
  const user = await requireUser()
  if (user.metadata.role === 'CLIENTE') redirect('/cliente/perfil')
  const datos = await datosDeMiCuenta(user.metadata.dbUserId)
  const nombre = datos?.nombre ?? null
  const email = datos?.email ?? user.email
  const inicial = ((nombre ?? email)[0] ?? 'U').toUpperCase()

  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-8">
      <Link
        href={ROLE_HOME[user.metadata.role] ?? '/'}
        className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden /> Volver
      </Link>

      <section className="rounded-2xl border border-border/70 bg-card p-6 shadow-card sm:p-8">
        <header className="flex items-center gap-4">
          <span
            className="flex h-[72px] w-[72px] shrink-0 items-center justify-center rounded-full bg-gradient-brand text-3xl font-semibold text-white shadow-sm ring-2 ring-background outline outline-1 outline-border/70"
            aria-hidden
          >
            {inicial}
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-h2 text-foreground">{nombre ?? 'Mi cuenta'}</h1>
            <p className="text-sm text-muted-foreground">{roleLabel(user.metadata.role)}</p>
          </div>
        </header>

        <dl className="mt-6 divide-y divide-border/60">
          <div className="flex items-start gap-3 py-4">
            <User className="mt-0.5 h-[18px] w-[18px] shrink-0 text-muted-foreground" aria-hidden />
            <div className="min-w-0 flex-1 space-y-1">
              <dt className="text-xs text-muted-foreground">Nombre</dt>
              <dd><NombreForm nombre={nombre} /></dd>
            </div>
          </div>

          <div className="flex items-start gap-3 py-4">
            <Mail className="mt-0.5 h-[18px] w-[18px] shrink-0 text-muted-foreground" aria-hidden />
            <div className="min-w-0 flex-1 space-y-1">
              <dt className="text-xs text-muted-foreground">Correo</dt>
              <dd className="break-all text-sm font-medium text-foreground" data-testid="cuenta-correo">{email}</dd>
              <dd className="text-xs text-muted-foreground">Para cambiarlo, pídeselo al administrador de tu empresa.</dd>
            </div>
          </div>

          <div className="flex items-start gap-3 py-4">
            <KeyRound className="mt-0.5 h-[18px] w-[18px] shrink-0 text-muted-foreground" aria-hidden />
            <div className="flex min-w-0 flex-1 items-center justify-between gap-3">
              <div className="space-y-1">
                <dt className="text-xs text-muted-foreground">Contraseña</dt>
                <dd className="text-sm font-medium text-foreground">••••••••••</dd>
              </div>
              <Button asChild variant="outline" size="sm">
                <Link href="/recuperar">Cambiar</Link>
              </Button>
            </div>
          </div>
        </dl>
      </section>
    </main>
  )
}
