import Link from 'next/link'
import {
  Car,
  Compass,
  Dumbbell,
  HeartPulse,
  LayoutGrid,
  Scissors,
  ShoppingBag,
  Sparkles,
  UtensilsCrossed,
  Wrench,
  type LucideIcon,
} from 'lucide-react'
import type { InicioVista } from '@/modules/home/vista'
import type { TarjetaCorta } from '@/modules/home/tarjetas-cortas'
import { cn } from '@/lib/utils'
import { colorDeCategoria } from '@/modules/home/categorias-color'
import { Foto } from './Modulo'

/**
 * LAS TARJETAS PEQUEÑAS (aprobado 2026-12-24): una fila bajo los banners con
 * «Seguir con tu negocio», la mejor oferta y una tarjeta por categoría, que
 * filtra el Inicio sin salir de él. Con un filtro puesto, la primera tarjeta es
 * «Ver todo».
 *
 * El color de cada categoría sale de su slug (`categorias-color.ts`), no de su
 * posición en la lista. El icono también se deduce del slug.
 */

export const ICONOS: Record<string, LucideIcon> = {
  lavado: Car, lavados: Car, carwash: Car, automotriz: Car, vehiculos: Car, autos: Car,
  gastronomia: UtensilsCrossed, restaurante: UtensilsCrossed, restaurantes: UtensilsCrossed, comida: UtensilsCrossed,
  tours: Compass, turismo: Compass, excursiones: Compass,
  bienestar: HeartPulse, salud: HeartPulse,
  spa: Sparkles, belleza: Scissors, barberia: Scissors, salon: Scissors,
  gimnasio: Dumbbell, fitness: Dumbbell,
  servicios: Wrench,
  tienda: ShoppingBag, tiendas: ShoppingBag, comercio: ShoppingBag,
}

const CLASE_TARJETA =
  'flex h-48 w-36 shrink-0 flex-col overflow-hidden rounded-2xl border border-border shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-vibe-violet'
const CLASE_TITULO = 'line-clamp-2 font-display text-[15px] font-extrabold leading-tight tracking-tight'

/** Dos líneas como mucho; el aire va fuera del recorte para que no asome una tercera. */
function Titulo({ children }: { children: React.ReactNode }) {
  return (
    <span className="block h-16 shrink-0 px-3 pt-2.5">
      <span className={CLASE_TITULO}>{children}</span>
    </span>
  )
}

/** El degradado de la marca, solo para «Ver todo». */
const COLOR_TODOS = 'grad-vibe'

export function VibeCategorias({
  categorias,
  categoriaActiva,
  atajos = [],
}: {
  categorias: InicioVista['categorias']
  categoriaActiva?: string | null
  /** Las tarjetas que no son categorías (tu negocio, la mejor oferta). */
  atajos?: readonly TarjetaCorta[]
}) {
  const hayFiltro = Boolean(categoriaActiva)
  if (categorias.length === 0 && atajos.length === 0 && !hayFiltro) return null

  return (
    <section aria-label="Categorías">
      {/* La clave devuelve el carril al principio al filtrar: «Ver todo» queda a la vista. */}
      <div key={categoriaActiva ?? 'todo'} className="relative no-scrollbar flex gap-2.5 overflow-x-auto px-3.5 pb-4 pt-1">
        {hayFiltro ? (
          <Link href="/cliente/inicio" scroll={false} className={cn(CLASE_TARJETA, COLOR_TODOS, 'text-white')}>
            <Titulo>Ver todo</Titulo>
            <span className="flex flex-1 items-center justify-center">
              <LayoutGrid className="size-14" strokeWidth={1.4} aria-hidden />
            </span>
          </Link>
        ) : null}
        {atajos.map((a) => (
          <Link key={a.id} href={a.href} className={cn(CLASE_TARJETA, 'bg-card text-foreground')}>
            <Titulo>{a.titulo}</Titulo>
            <Foto src={a.imagen} nombre={a.titulo} sizes="9rem" className="w-full flex-1" />
          </Link>
        ))}
        {categorias.map((c) => {
          const Icono = ICONOS[c.slug.toLowerCase()] ?? LayoutGrid
          const esActiva = categoriaActiva === c.slug
          return (
            <Link
              key={c.id}
              href={esActiva ? '/cliente/inicio' : `/cliente/inicio?categoria=${encodeURIComponent(c.slug)}`}
              scroll={false}
              aria-current={esActiva ? 'page' : undefined}
              className={cn(CLASE_TARJETA, colorDeCategoria(c.slug), 'text-vibe-deep', esActiva && 'ring-2 ring-vibe-violet')}
            >
              <Titulo>{c.name}</Titulo>
              <span className="flex flex-1 items-center justify-center">
                <Icono className="size-14" strokeWidth={1.4} aria-hidden />
              </span>
            </Link>
          )
        })}
      </div>
    </section>
  )
}
