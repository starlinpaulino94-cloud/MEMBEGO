import Link from 'next/link'
import { PromoBadge } from '@/components/ui/promo-badge'
import { Foto } from '@/components/cliente/inicio/Modulo'
import { cn } from '@/lib/utils'

/** Un carril que en el teléfono llega al borde de la pantalla. */
export const CARRIL = 'no-scrollbar relative -mx-4 flex gap-3 overflow-x-auto px-4 lg:mx-0 lg:px-0'
export const FOCO = 'outline-none focus-visible:ring-2 focus-visible:ring-primary'

export function Seccion({
  id,
  titulo,
  enlace,
  className,
  children,
}: {
  id: string
  titulo: string
  enlace?: { href: string; texto: string }
  className?: string
  children: React.ReactNode
}) {
  return (
    <section aria-labelledby={id} className={cn('mt-6 flex min-w-0 flex-col lg:mt-7', className)}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id={id} className="min-w-0 text-h2">
          {titulo}
        </h2>
        {enlace ? (
          <Link href={enlace.href} className={cn('-my-3 flex min-h-11 shrink-0 items-center rounded-lg text-small font-bold text-primary hover:underline', FOCO)}>
            {enlace.texto}
          </Link>
        ) : null}
      </div>
      {children}
    </section>
  )
}

export interface TarjetaDeOferta {
  readonly id: string
  readonly href: string
  readonly titulo: string
  readonly empresa: string
  readonly imagen: string | null
  readonly sello: string | null
  readonly precio: string | null
  readonly precioAntes?: string | null
  readonly exclusiva?: boolean
  readonly nota?: string | null
}

/** Dos por fila en el teléfono (cuatro a la vista) y cinco en una fila en computadora. */
export function RejillaDeOfertas({ ofertas }: { ofertas: readonly TarjetaDeOferta[] }) {
  return (
    <ul className="grid grid-cols-2 gap-x-3 gap-y-4 md:grid-cols-4 lg:grid-cols-5">
      {ofertas.slice(0, 5).map((o) => (
        <li key={o.id} className="min-w-0 max-lg:nth-[n+5]:hidden">
          <Link href={o.href} className={cn('block rounded-(--rd-radio-tarjeta)', FOCO)}>
            <span className="relative block">
              <Foto src={o.imagen} nombre={o.empresa} sizes="(min-width: 1024px) 14rem, (min-width: 768px) 11rem, 46vw" className="aspect-[1.1] w-full rounded-(--rd-radio-tarjeta)" />
              {o.sello ? (
                <PromoBadge tono="hot" className="absolute left-2 top-2">
                  {o.sello}
                </PromoBadge>
              ) : null}
            </span>
            {o.precio ? (
              <span className="mt-2 flex flex-wrap items-baseline gap-x-1.5 tabular-nums">
                <span className="text-h3">{o.precio}</span>
                {o.precioAntes ? (
                  <s className="text-caption text-muted-foreground">
                    <span className="sr-only">Antes </span>
                    {o.precioAntes}
                  </s>
                ) : null}
              </span>
            ) : null}
            <span className={cn('line-clamp-2 text-body font-semibold', !o.precio && 'mt-2')}>{o.titulo}</span>
            <span className="line-clamp-1 text-caption text-muted-foreground">
              {o.exclusiva ? <strong className="font-bold text-primary">Exclusiva · </strong> : null}
              {o.empresa}
            </span>
            {o.nota ? (
              <span className="line-clamp-2 text-caption text-primary" data-testid="linea-financiacion">
                {o.nota}
              </span>
            ) : null}
          </Link>
        </li>
      ))}
    </ul>
  )
}
