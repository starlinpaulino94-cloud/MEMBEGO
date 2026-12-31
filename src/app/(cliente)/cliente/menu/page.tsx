import Link from 'next/link'
import {
  LayoutGrid,
  WalletCards,
  CalendarDays,
  Ticket,
  ReceiptText,
  LifeBuoy,
  LogOut,
  Info,
  ChevronRight,
  ChevronDown,
  Crown,
  Gift,
  Dices,
  CarFront,
  Newspaper,
  Users,
  UserRound,
  SlidersHorizontal,
  type LucideIcon,
} from 'lucide-react'
import { requireRole } from '@/lib/auth/guards'
import { getCategoriesPublic } from '@/modules/marketplace/cached'
import { getNavOcultoClienteCached } from '@/modules/cliente/navDisponible'
import { getClientePerfil } from '@/modules/cliente/queries'
import { getOnboardingCliente } from '@/modules/social/queries'
import { OnboardingClienteFirstVisit } from '@/components/cliente/OnboardingClienteFirstVisit'
import { cookies } from 'next/headers'
import { CuentaNueva } from '@/components/cliente/cuenta/CuentaNueva'
import { miNombre, miPedidoAbierto, resumenDeCuenta } from '@/modules/cliente/cuenta-nueva'
import { redisenoEncendido } from '@/modules/rediseno/interruptor'
import type { SessionUser } from '@/types'

export const dynamic = 'force-dynamic'

/** El nombre de la pestaña acompaña al de la pantalla. */
export async function generateMetadata() {
  const user = await requireRole('CLIENTE')
  return { title: (await redisenoEncendido(user.email)) ? 'Cuenta' : 'Menú' }
}

interface Fila {
  href: string
  label: string
  icon: LucideIcon
  seccion: string
}

/** Directorio completo de la app (contrato Stitch S03). */
const FILAS: Fila[] = [
  { href: '/cliente/perfil', label: 'Mi cuenta', icon: UserRound, seccion: 'Mi cuenta' },
  { href: '/cliente/planes', label: 'Planes', icon: Crown, seccion: 'Ahorrar' },
  { href: '/mis-membresias', label: 'Mis membresías', icon: WalletCards, seccion: 'Ahorrar' },
  { href: '/cliente/regalos', label: 'Regalos', icon: Gift, seccion: 'Ahorrar' },
  { href: '/cliente/ruleta', label: 'Ruleta de premios', icon: Dices, seccion: 'Ahorrar' },
  { href: '/cliente/invita-y-gana', label: 'Invita y gana', icon: Users, seccion: 'Ahorrar' },
  { href: '/cliente/vehiculos', label: 'Mis vehículos', icon: CarFront, seccion: 'Mis cosas' },
  { href: '/cliente/citas', label: 'Mis citas', icon: CalendarDays, seccion: 'Mis cosas' },
  { href: '/cliente/mis-excursiones', label: 'Mis excursiones', icon: Ticket, seccion: 'Mis cosas' },
  { href: '/cliente/historial', label: 'Historial de visitas', icon: ReceiptText, seccion: 'Mis cosas' },
  { href: '/cliente/pagos', label: 'Mis pagos', icon: WalletCards, seccion: 'Mis cosas' },
  { href: '/cliente/novedades', label: 'Novedades', icon: Newspaper, seccion: 'Descubrir' },
  { href: '/cliente/intereses', label: 'Tus intereses', icon: SlidersHorizontal, seccion: 'Descubrir' },
  { href: '/cliente/ayuda', label: 'Ayuda', icon: LifeBuoy, seccion: 'Ayuda' },
]

/** «Cuenta» del diseño nuevo: lo de todos los días. Lo demás está en «Todas mis opciones» y en «Ajustes». */
async function Cuenta({ user }: { user: SessionUser }) {
  const [resumen, pedido, nombre] = await Promise.all([resumenDeCuenta(user), miPedidoAbierto(user), miNombre(user)])
  return <CuentaNueva nombre={nombre.split(/\s+/)[0]!} resumen={resumen} pedido={pedido} quien={user.supabaseId} />
}

export default async function MenuPage() {
  const user = await requireRole('CLIENTE')
  if (await redisenoEncendido(user.email)) return <Cuenta user={user} />
  const [categorias, ocultas, perfil] = await Promise.all([
    getCategoriesPublic().catch(() => []),
    user.metadata.clienteId
      ? getNavOcultoClienteCached(user.metadata.clienteId, user.metadata.companyId).catch(
        () => [] as string[]
      )
      : Promise.resolve([] as string[]),
    user.metadata.clienteId
      ? getClientePerfil(user.metadata.clienteId).catch(() => null)
      : Promise.resolve(null),
  ])
  // «Primeros pasos»: antes salía en el Inicio; el Inicio ya no lleva nada
  // pendiente fijo (2026-12-24). Se puede posponer desde la propia tarjeta.
  const pospuesto = (await cookies()).has('membego_onboarding_seen')
  const onboarding =
    !pospuesto && user.metadata.dbUserId
      ? await getOnboardingCliente(user.metadata.dbUserId, user.supabaseId).catch(() => null)
      : null
  const oculto = new Set(ocultas)
  const filas = FILAS.filter((f) => !oculto.has(f.href))
  // Las ocultas ya salieron en el filtro: una sección vacía no se renderiza.
  const secciones: { titulo: string; filas: typeof filas }[] = []
  for (const f of filas) {
    const ultima = secciones[secciones.length - 1]
    if (ultima && ultima.titulo === f.seccion) ultima.filas.push(f)
    else secciones.push({ titulo: f.seccion, filas: [f] })
  }
  const nombre = perfil?.nombre?.split(' ')[0] || user.email

  return (
    <div className="space-y-3 animate-fade-up">
      <h1 className="px-1 text-[22px] font-bold tracking-tight text-foreground">
        Explora Membego
      </h1>

      {onboarding ? (
        <section aria-label="Primeros pasos">
          <OnboardingClienteFirstVisit onboarding={onboarding} />
        </section>
      ) : null}

      <details className="group overflow-hidden rounded-xl border border-border bg-card">
        <summary className="flex cursor-pointer list-none items-center gap-3 p-4 outline-none transition focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary [&::-webkit-details-marker]:hidden">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
            <LayoutGrid className="h-5 w-5" aria-hidden />
          </span>
          <span className="min-w-0 flex-1 text-[15px] font-semibold text-foreground">
            Explorar por categorías
          </span>
          <ChevronDown
            className="h-5 w-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
            aria-hidden
          />
        </summary>
        <ul className="border-t border-border">
          {categorias.length === 0 && (
            <li className="p-4 text-sm text-muted-foreground">
              No hay categorías disponibles por ahora.
            </li>
          )}
          {categorias.map((c) => (
            <li key={c.id} className="border-b border-border last:border-0">
              <Link
                href={`/cliente/explorar?category=${encodeURIComponent(c.slug)}`}
                className="flex items-center justify-between gap-3 px-4 py-3 text-sm font-medium text-foreground outline-none transition hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
              >
                {c.name}
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      </details>

      {secciones.map((s) => (
        <section key={s.titulo} aria-label={s.titulo}>
          <h2 className="px-1 pb-1 text-[13px] font-semibold uppercase tracking-wide text-muted-foreground">
            {s.titulo}
          </h2>
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {s.filas.map((f) => (
              <li key={f.href}>
                <Link
                  href={f.href}
                  className="flex items-center gap-3 rounded-xl border border-border bg-card p-4 outline-none transition hover:border-primary/30 active:scale-[0.99] focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                    <f.icon className="h-5 w-5" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1 text-[15px] font-semibold text-foreground">
                    {f.label}
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <form
        method="post"
        action="/auth/salir"
        className="flex items-center gap-3 rounded-xl border border-border bg-card p-4 hover:border-destructive/30 active:scale-[0.99] focus-within:ring-2 focus-within:ring-destructive"
      >
        <button
          type="submit"
          aria-label="Cerrar sesión"
          className="rounded-lg p-1 text-muted-foreground outline-none transition hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary flex items-center justify-between w-full hover:cursor-pointer"
        >
          <div className="flex gap-3 items-center">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-destructive/10 text-destructive">
              <LogOut className="h-5 w-5" aria-hidden />
            </span>
            <p className="min-w-0 flex-1 truncate text-[15px] font-semibold text-foreground">
              ¿No eres {nombre}? Cerrar sesión
            </p>
          </div>
          <ChevronRight className="h-4 w-4" aria-hidden />
        </button>
      </form>

      <p className="flex items-start gap-2 rounded-xl bg-muted/60 p-4 text-[13px] text-muted-foreground">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
        <span>
          ¿Buscas la configuración de tu cuenta y datos personales? Vive en{' '}
          <Link
            href="/cliente/ajustes"
            className="font-semibold text-primary hover:underline"
          >
            Configuración
          </Link>
        </span>
      </p>
    </div>
  )
}
