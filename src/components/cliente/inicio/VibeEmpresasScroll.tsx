import Link from 'next/link'
import { Store } from 'lucide-react'
import type { EmpresaScrollItem } from '@/modules/home/vista'
import { Foto, Modulo } from './Modulo'

/**
 * «Negocios para ti»: los logos en círculo, en un carril. Primero van los de la
 * persona (la lista ya llega ordenada) y al final, «Descubrir».
 */
export function VibeEmpresasScroll({
  empresas,
  categoriaActiva,
}: {
  empresas: readonly EmpresaScrollItem[]
  categoriaActiva?: string | null
}) {
  if (empresas.length === 0) return null
  const verTodos = categoriaActiva ? `/cliente/explorar?category=${encodeURIComponent(categoriaActiva)}` : '/cliente/explorar'

  return (
    <Modulo id="inicio-negocios" titulo="Negocios para ti" enlace={{ href: verTodos, texto: 'Ver todos los negocios' }}>
      <ul className="relative no-scrollbar -mr-3.5 flex gap-3 overflow-x-auto pr-3.5">
        {empresas.map((e) => (
          <li key={e.id} className="w-20 shrink-0">
            <Link href={e.href} className="flex flex-col items-center gap-1.5 rounded-xl text-center outline-none focus-visible:ring-2 focus-visible:ring-primary">
              <Foto src={e.logoUrl ?? e.bannerUrl} nombre={e.nombre} sizes="4.5rem" className="size-18 rounded-full border border-border" />
              <span className="line-clamp-2 text-xs leading-tight text-foreground">{e.nombre}</span>
              {e.etiquetaRelacion ? <span className="text-xs font-semibold text-vibe-violet">{e.etiquetaRelacion}</span> : null}
            </Link>
          </li>
        ))}
        <li className="w-20 shrink-0">
          <Link href={verTodos} className="flex flex-col items-center gap-1.5 rounded-xl text-center outline-none focus-visible:ring-2 focus-visible:ring-primary">
            <span className="flex size-18 items-center justify-center rounded-full border border-border bg-vibe-niebla text-vibe-violet">
              <Store className="size-7" strokeWidth={1.6} aria-hidden />
            </span>
            <span className="text-xs leading-tight text-foreground">Descubrir</span>
          </Link>
        </li>
      </ul>
    </Modulo>
  )
}
