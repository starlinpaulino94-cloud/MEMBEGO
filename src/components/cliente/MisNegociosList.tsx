import Link from 'next/link'
import Image from 'next/image'
import { ChevronRight, Star } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { NegocioEnMiLista } from '@/modules/social/mis-negocios'

/**
 * Una fila por negocio. Toda la fila lleva a su página, que es donde está lo suyo: membresías, beneficios,
 * catálogo y los botones de seguir, dejar de seguir y favorita.
 */
export function MisNegociosList({ negocios }: { negocios: NegocioEnMiLista[] }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {negocios.map(({ company, esFavorita, estado, ofertasParaMi }) => (
        <li key={company.id}>
          <Link
            href={`/cliente/empresas/${company.slug}`}
            className="flex h-full items-center gap-3 rounded-2xl border border-border bg-card p-4 outline-none transition hover:border-primary/30 hover:shadow-sm focus-visible:ring-2 focus-visible:ring-primary"
          >
            {company.logoUrl ? (
              <span className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-border bg-card">
                <Image src={company.logoUrl} alt="" fill sizes="48px" className="object-cover" />
              </span>
            ) : (
              <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary text-sm font-bold text-primary-foreground">
                {company.name.slice(0, 2).toUpperCase()}
              </span>
            )}
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5">
                <span className="truncate font-semibold text-foreground">{company.name}</span>
                {esFavorita && (
                  <>
                    <Star className="h-3.5 w-3.5 shrink-0 fill-current text-warning" aria-hidden />
                    <span className="sr-only">(favorita)</span>
                  </>
                )}
              </span>
              <span className={cn('block text-sm', estado.activa ? 'font-semibold text-success' : 'text-muted-foreground')}>
                {estado.texto}
              </span>
              {ofertasParaMi > 0 && (
                <span className="block text-sm text-muted-foreground">
                  {ofertasParaMi === 1 ? '1 oferta para ti' : `${ofertasParaMi} ofertas para ti`}
                </span>
              )}
            </span>
            <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  )
}
