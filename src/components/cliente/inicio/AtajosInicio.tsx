import Link from 'next/link'
import { Car, CreditCard, QrCode, RefreshCw, Sparkles } from 'lucide-react'
import type { WalletStackItem } from '@/components/wallet/WalletStack'
import { cn } from '@/lib/utils'

/**
 * ATAJOS DEL INICIO.
 *
 * Lo que la persona probablemente viene a hacer, a un toque y arriba de todo:
 * pagar lo que dejó a medias, renovar lo que se le acabó, enseñar su QR. El
 * primero (el más urgente) va resaltado. «Agregar vehículo» solo aparece en
 * negocios que trabajan con vehículos: en un salón sería una puerta a nada.
 *
 * No inventa nada: se arma con las membresías que ya se cargaron para el
 * Inicio, sin una consulta más.
 */
export interface Atajo {
  href: string
  etiqueta: string
  icono: 'pago' | 'renovar' | 'qr' | 'planes' | 'vehiculo'
  principal?: boolean
}

const ICONOS = {
  pago: CreditCard,
  renovar: RefreshCw,
  qr: QrCode,
  planes: Sparkles,
  vehiculo: Car,
} as const

export function atajosDelInicio(
  wallet: readonly WalletStackItem[],
  opciones: { pideVehiculo: boolean }
): Atajo[] {
  const pendiente = wallet.find((w) => w.card.tone === 'pending')
  const vencida = wallet.find((w) => w.card.tone === 'expired')
  const activa = wallet.find((w) => w.card.tone === 'active')

  const lista: Atajo[] = []
  if (pendiente) {
    lista.push({ href: `/membresia/${pendiente.id}`, etiqueta: 'Terminar mi pago', icono: 'pago', principal: true })
  }
  if (activa) {
    lista.push({ href: '/cliente/qr', etiqueta: 'Mostrar mi QR', icono: 'qr', principal: !pendiente })
  }
  if (vencida && !activa) {
    lista.push({ href: '/cliente/planes', etiqueta: 'Renovar', icono: 'renovar', principal: !pendiente })
  }
  if (!pendiente && !activa && !vencida) {
    lista.push({ href: '/cliente/planes', etiqueta: 'Ver planes', icono: 'planes', principal: true })
  }
  if (opciones.pideVehiculo) {
    lista.push({
      href: `/cliente/vehiculos/nuevo?next=${encodeURIComponent('/cliente/vehiculos')}`,
      etiqueta: 'Agregar vehículo',
      icono: 'vehiculo',
    })
  }
  return lista.slice(0, 3)
}

export function AtajosInicio({ atajos }: { atajos: Atajo[] }) {
  if (atajos.length === 0) return null
  return (
    <nav aria-label="Atajos" className="px-4 pb-2">
      <ul className="grid auto-cols-fr grid-flow-col gap-2.5">
        {atajos.map((a) => {
          const Icono = ICONOS[a.icono]
          return (
            <li key={a.etiqueta}>
              <Link
                href={a.href}
                className={cn(
                  'flex min-h-[4.5rem] flex-col items-center justify-center gap-1.5 rounded-2xl border px-2 py-3 text-center text-sm font-semibold transition-colors',
                  a.principal
                    ? 'border-transparent bg-primary text-primary-foreground hover:bg-brand-primary-hover'
                    : 'border-border bg-card text-foreground hover:bg-muted'
                )}
              >
                <Icono className="h-5 w-5" aria-hidden />
                {a.etiqueta}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
