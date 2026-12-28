'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  Home,
  Store,
  Heart,
  QrCode,
  Menu,
  type LucideIcon,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { DESTINOS_CLIENTE, esDestinoActivo } from './destinos-cliente'

/**
 * MOB · Navegación inferior del cliente — 5 destinos fijos (contrato Stitch).
 *
 * La lista y la regla de «cuál está activo» viven en `destinos-cliente`, junto
 * con las pestañas de escritorio: son la misma navegación en dos formatos y no
 * pueden separarse. Aquí solo se le pone cara.
 *
 * Los cinco se ven iguales (aprobado 2026-12-24): icono y nombre, y una marca
 * de color arriba del que está activo. «Mi QR» ya no va elevado.
 *
 * El alto sale de `--dock-inferior`, la MISMA variable con la que el shell
 * calcula el hueco que le reserva al contenido (ver `globals.css`).
 */
const ICONOS: Record<string, LucideIcon> = {
  '/cliente/inicio': Home,
  '/cliente/explorar?ver=ofertas': Store,
  '/cliente/qr': QrCode,
  '/cliente/empresas': Heart,
  '/cliente/menu': Menu,
}

export function BottomNav() {
  const pathname = usePathname()

  return (
    <nav
      aria-label="Navegación principal"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card lg:hidden"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <ul
        className="mx-auto flex max-w-md items-stretch justify-around md:max-w-3xl"
        style={{ minHeight: 'var(--dock-inferior)' }}
      >
        {DESTINOS_CLIENTE.map((d) => {
          const activo = esDestinoActivo(pathname, d)
          const Icon = ICONOS[d.href] ?? Home
          return (
            <li key={d.href} className="flex-1">
              <Link
                href={d.href}
                prefetch={false}
                aria-current={activo ? 'page' : undefined}
                className={cn(
                  'relative flex min-h-14 flex-col items-center justify-center gap-1 px-1 py-1.5 text-[12px] transition-colors duration-fast active:scale-[0.96]',
                  activo ? 'font-bold text-primary' : 'font-medium text-muted-foreground hover:text-foreground'
                )}
              >
                {activo && <span aria-hidden className="grad-vibe absolute -top-px h-1 w-11 rounded-b-full" />}
                <Icon className="h-6 w-6" strokeWidth={activo ? 2.3 : 1.8} aria-hidden />
                <span className="truncate">{d.label}</span>
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
