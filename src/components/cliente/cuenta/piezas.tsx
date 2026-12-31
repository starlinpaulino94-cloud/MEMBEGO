import Link from 'next/link'
import type { ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { Titulo } from '@/components/cliente/descubrir/Titulo'
import { cn } from '@/lib/utils'

/** El esqueleto de todas las pantallas de la Cuenta: título con «volver» y las tarjetas debajo. */
export function Pantalla({ clave, titulo, volver, children, despues }: { clave: string; titulo: string; volver: string; children: ReactNode; despues?: ReactNode }) {
  return (
    <div className="ini des cue" data-sin-encabezado={clave}>
      <Titulo texto={titulo} volver={volver} />
      <div className="des-pad">{children}</div>
      {despues}
    </div>
  )
}

export interface FilaDeLista {
  readonly href: string
  readonly titulo: string
  readonly nota?: string | null
}

/** La `LISTA` de la demo: filas con flecha dentro de una tarjeta. */
export function Lista({ filas }: { filas: readonly FilaDeLista[] }) {
  return (
    <ul className="des-c des-lista-enlaces">
      {filas.map((f) => (
        <li key={f.href}>
          <Link href={f.href} className="des-enlace">
            <span className="des-x">
              {f.titulo}
              {f.nota ? <span className="ini-mut">{f.nota}</span> : null}
            </span>
            <ChevronRight className="des-flecha" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  )
}

/** Un campo de la demo: la etiqueta arriba y el control debajo. */
export function Campo({ etiqueta, className, children }: { etiqueta: string; className?: string; children: ReactNode }) {
  return (
    <label className={cn('pag-campo', className)}>
      {etiqueta}
      {children}
    </label>
  )
}
