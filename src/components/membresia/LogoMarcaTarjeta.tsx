import { CreditCard } from 'lucide-react'
import { cn } from '@membego/ui/cn'

export type MarcaTarjeta = 'mastercard' | 'visa' | null

export function normalizarMarcaTarjeta(marca: string | null | undefined): MarcaTarjeta {
  const normalizada = (marca ?? '').trim().toUpperCase()
  if (!normalizada) return null
  if (/MASTER|^MC\b/.test(normalizada)) return 'mastercard'
  if (/\bVISA\b|^VISA/.test(normalizada)) return 'visa'
  return null
}

/**
 * Logo compacto de la red de la tarjeta (Mastercard / Visa) con fallback al
 * icono genérico. Evita superficies blancas fijas para respetar el modo oscuro.
 */
export function LogoMarcaTarjeta({
  marca,
  tamano = 'md',
  className,
}: {
  marca?: string | null
  tamano?: 'sm' | 'md'
  className?: string
}) {
  const red = normalizarMarcaTarjeta(marca)
  const esChico = tamano === 'sm'

  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-md border border-border/70 bg-muted/40',
        esChico ? 'h-6 w-9' : 'h-7 w-11',
        className
      )}
    >
      {red === 'mastercard' ? (
        <svg
          viewBox="0 0 36 24"
          className={esChico ? 'h-4 w-6' : 'h-5 w-7'}
          fill="none"
          aria-hidden="true"
        >
          <circle cx="13.5" cy="12" r="7.5" fill="#EB001B" />
          <circle cx="22.5" cy="12" r="7.5" fill="#F79E1B" />
          <path d="M18 6A7.5 7.5 0 0 0 18 18A7.5 7.5 0 0 0 18 6Z" fill="#FF5F00" />
        </svg>
      ) : red === 'visa' ? (
        <svg
          viewBox="0 0 47 16"
          className={cn(
            'text-[#1434CB] dark:text-[#60A5FA]',
            esChico ? 'h-3 w-7' : 'h-3.5 w-8'
          )}
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M0.8 2.0H5.0L5.4 2.7L8.3 10.6L11.8 2.0H15.6L10.0 14.5H6.3L2.5 4.1C2.2 3.3 1.7 2.8 0.8 2.6V2.0Z" />
          <path d="M18.0 2.0H21.5L18.5 14.5H15.0L18.0 2.0Z" />
          <path d="M32.3 2.5L31.7 5.2C30.8 4.8 29.8 4.5 28.6 4.5C26.9 4.5 26.0 5.1 25.9 5.9C25.9 6.6 26.7 7.0 28.0 7.6C30.2 8.6 31.4 9.7 31.1 11.5C30.7 13.7 28.4 14.8 25.2 14.8C23.2 14.8 21.4 14.4 20.1 13.8L20.7 11.0C22.0 11.6 23.3 12.0 24.9 12.0C26.5 12.0 27.6 11.5 27.7 10.6C27.8 9.9 27.1 9.5 25.7 8.8C23.5 7.8 22.3 6.7 22.6 5.0C23.0 3.0 25.2 1.7 28.3 1.7C29.9 1.7 31.3 2.0 32.3 2.5Z" />
          <path
            fillRule="evenodd"
            clipRule="evenodd"
            d="M39.6 2.0H43.2L45.8 14.5H42.4L41.9 12.1H37.1L35.8 14.5H32.2L39.6 2.0ZM40.6 5.6L38.4 9.5H41.4L40.6 5.6Z"
          />
        </svg>
      ) : (
        <CreditCard className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
      )}
    </span>
  )
}
