'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Home, LayoutGrid, ScanQrCode, ShoppingCart, UserRound, type LucideIcon } from 'lucide-react'
import { useCarrito } from '@/components/checkout/useCarrito'
import { useExcursionCart } from '@/components/excursiones/ExcursionCarritoContext'
import { cn } from '@/lib/utils'
import { DESTINOS_CLIENTE_NUEVO, esDestinoActivo } from './destinos-cliente'

/**
 * LA NAVEGACIÓN DEL CLIENTE EN EL DISEÑO NUEVO: la barra flotante del teléfono y la fila del encabezado en computadora. Las dos leen
 * `DESTINOS_CLIENTE_NUEVO` y se pintan desde el mismo sitio, para que no puedan separarse.
 */
const ICONOS: Record<string, LucideIcon> = {
  Inicio: Home,
  Explorar: LayoutGrid,
  'Mi QR': ScanQrCode,
  Carrito: ShoppingCart,
  Cuenta: UserRound,
}

function useDestinos() {
  const pathname = usePathname()
  const { unidades } = useCarrito()
  const { items } = useExcursionCart()
  // Un solo carrito: productos y servicios por unidad, y cada excursión cuenta una.
  const total = unidades + items.length
  return DESTINOS_CLIENTE_NUEVO.map((d) => {
    const cuenta = d.label === 'Carrito' ? total : 0
    return {
      ...d,
      Icono: ICONOS[d.label]!,
      activo: esDestinoActivo(pathname, d),
      esQr: d.label === 'Mi QR',
      cuenta: cuenta > 99 ? '99+' : cuenta || null,
      nombre: cuenta > 0 ? `Carrito, ${cuenta} ${cuenta === 1 ? 'elemento' : 'elementos'}` : undefined,
    }
  })
}

const Contador = ({ children, className }: { children: React.ReactNode; className?: string }) => (
  <span aria-hidden data-slot="contador" data-testid="carrito-contador" className={className}>
    {children}
  </span>
)

/** Teléfono y tableta: flota sobre el contenido, con «Mi QR» en el centro y más grande. */
export function BarraCliente() {
  const destinos = useDestinos()
  return (
    <nav
      aria-label="Navegación principal"
      data-barra-cliente
      // El hueco que se le reserva al contenido sale de `--dock-inferior` (rediseno.css).
      className="pointer-events-none fixed inset-x-0 bottom-0 z-30 px-2.5 lg:hidden"
      style={{ paddingBottom: 'max(0.625rem, env(safe-area-inset-bottom, 0px))' }}
    >
      <ul className="pointer-events-auto mx-auto flex h-[3.6875rem] max-w-md items-center rounded-[1.4375rem] bg-background shadow-(--rd-sombra-barra)">
        {destinos.map(({ href, label, Icono, activo, esQr, cuenta, nombre }) => (
          <li key={href} className="min-w-0 flex-1">
            <Link
              href={href}
              prefetch={false}
              aria-label={nombre}
              aria-current={activo ? 'page' : undefined}
              data-testid={label === 'Carrito' ? 'carrito-icono' : undefined}
              // Sin `cn`: al juntar `text-overline` con un color, se come el tamaño y las letras salen de 14 en vez de 12.
              className={`relative flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-lg text-overline ${
                activo || esQr ? 'text-primary' : 'text-muted-foreground'
              }${activo ? ' font-bold!' : ''}`}
            >
              {esQr ? (
                <span className="-mt-7 grid size-[3.1875rem] place-items-center rounded-full bg-primary text-primary-foreground ring-[5px] ring-background">
                  <Icono className="size-6" aria-hidden />
                </span>
              ) : (
                <Icono className={cn('size-[1.3125rem]', activo && label === 'Inicio' && 'fill-current')} strokeWidth={activo ? 2.4 : 1.9} aria-hidden />
              )}
              <span className="max-w-full truncate">{label}</span>
              {cuenta && <Contador className="absolute -top-1 left-1/2 ml-1">{cuenta}</Contador>}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}

/**
 * Teléfono y tableta, solo donde la pantalla trae su propia barra de acción y la flotante se esconde (una excursión): el carrito sube al
 * encabezado para que siga a mano. Lo muestra `rediseno.css`.
 */
export function CarritoDelEncabezado({ className }: { className?: string }) {
  const { href, cuenta, nombre } = useDestinos().find((d) => d.label === 'Carrito')!
  return (
    <Link
      href={href}
      aria-label={nombre ?? 'Carrito'}
      data-carrito-encabezado
      data-testid="carrito-icono"
      className={cn('relative hidden size-11 shrink-0 items-center justify-center rounded-full', className)}
    >
      <ShoppingCart className="size-[1.4375rem]" aria-hidden />
      {cuenta && <Contador className="absolute right-0 top-0">{cuenta}</Contador>}
    </Link>
  )
}

/** Computadora: los mismos cinco, en la fila del encabezado. Hasta 1280 van sin icono, para que el buscador tenga sitio. */
export function NavegacionCliente({ className }: { className?: string }) {
  const destinos = useDestinos()
  return (
    <nav aria-label="Secciones" className={className}>
      <ul className="flex items-center gap-0.5">
        {destinos.map(({ href, label, Icono, activo, esQr, cuenta, nombre }) => (
          <li key={href}>
            <Link
              href={href}
              aria-label={nombre}
              aria-current={activo ? 'page' : undefined}
              data-testid={label === 'Carrito' ? 'carrito-icono' : undefined}
              className="group flex h-11 items-center rounded-full"
            >
              <span
                className={cn(
                  'flex h-[2.375rem] items-center gap-1.5 rounded-full px-[0.6875rem] text-body font-semibold transition-colors',
                  esQr
                    ? 'bg-primary text-primary-foreground group-hover:bg-(--primary-hover)'
                    : activo
                      ? 'bg-secondary text-primary'
                      : 'text-muted-foreground group-hover:bg-card group-hover:text-foreground',
                  esQr && activo && 'ring-3 ring-secondary'
                )}
              >
                <Icono className={cn('hidden size-[1.3125rem] xl:block', activo && label === 'Inicio' && 'fill-current')} strokeWidth={1.9} aria-hidden />
                {label}
                {cuenta && <Contador>{cuenta}</Contador>}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
