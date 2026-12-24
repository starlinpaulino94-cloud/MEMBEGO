import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import type { InicioVista } from '@/modules/home/vista'
import { RetailEmptyState } from './RetailEmptyState'
import { Foto, Modulo } from './Modulo'

/** «Membresías»: tres planes en lista (foto, nombre, negocio y precio). */
export function VibeRelacionado({
  planes,
  total,
  categoriaActiva,
}: {
  planes: InicioVista['planes']
  total: number
  categoriaActiva?: string | null
}) {
  if (planes.length === 0) {
    if (categoriaActiva) return null
    return (
      <RetailEmptyState
        title="Membresías"
        description="Cuando haya membresías publicadas, aparecerán aquí."
      />
    )
  }

  const verTodas = categoriaActiva
    ? `/cliente/planes?todos=1&categoria=${encodeURIComponent(categoriaActiva)}`
    : '/cliente/planes?todos=1'

  return (
    <Modulo
      id="inicio-membresias"
      titulo="Membresías"
      enlace={{ href: verTodas, texto: total > 3 ? `Ver las ${total} membresías` : 'Ver todas las membresías' }}
    >
      <ul className="divide-y divide-border">
        {planes.slice(0, 3).map((p) => (
          <li key={p.id}>
            <Link href={p.href} className="flex items-center gap-3 py-2.5 outline-none focus-visible:ring-2 focus-visible:ring-primary">
              <Foto src={p.imagen} nombre={p.empresa} sizes="3rem" className="size-12 shrink-0 rounded-xl" />
              <span className="min-w-0 flex-1">
                <span className="line-clamp-1 text-[15px] font-semibold text-foreground">{p.nombre}</span>
                <span className="line-clamp-1 text-xs text-muted-foreground">{p.empresa}</span>
              </span>
              <span className="shrink-0 text-right">
                <span className="block text-[15px] font-bold tabular-nums text-foreground">{p.precio}</span>
                <span className="block text-xs text-muted-foreground">{p.periodo}</span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </Modulo>
  )
}
