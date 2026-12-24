import Link from 'next/link'
import { ChevronRight, Gift } from 'lucide-react'

/**
 * «Invita y gana», en una fila al cierre del Inicio.
 *
 * El texto es el del programa REAL (regalo de bienvenida + puntos): prometer
 * cifras que el programa no fija es deuda con el cliente.
 */
export function VibeReferidos() {
  return (
    <section className="border-t-8 border-muted bg-card">
      <Link href="/cliente/invita-y-gana" className="flex items-center gap-3 px-3.5 py-5 outline-none focus-visible:ring-2 focus-visible:ring-primary">
        <Gift className="size-6 shrink-0 text-vibe-violet" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-bold text-foreground">Invita y gana</span>
          <span className="block text-xs text-muted-foreground">Tus amigos reciben un regalo de bienvenida y tú sumas puntos.</span>
        </span>
        <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
      </Link>
    </section>
  )
}
