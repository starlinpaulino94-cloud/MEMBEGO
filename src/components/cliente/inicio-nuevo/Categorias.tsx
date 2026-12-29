import Link from 'next/link'
import { LayoutGrid } from 'lucide-react'
import { ICONOS } from '@/components/cliente/inicio/VibeCategorias'
import { Foto } from '@/components/cliente/inicio/Modulo'
import { cn } from '@/lib/utils'
import { colorDeCategoria } from '@/modules/home/categorias-color'
import type { TarjetaCorta } from '@/modules/home/tarjetas-cortas'
import type { InicioVista } from '@/modules/home/vista'
import { CARRIL, FOCO } from './Piezas'

const ELEMENTO = 'flex w-[4.75rem] flex-col items-center gap-1.5 rounded-xl text-center break-words lg:w-[6.25rem]'
const CUADRO = 'size-16 rounded-(--rd-radio-tarjeta) lg:size-18'

/** Las categorías, con la foto de una oferta pública o su icono; al final, los atajos. Cada categoría filtra el Inicio. */
export function Categorias({
  categorias,
  activa,
  fotos,
  atajos,
}: {
  categorias: InicioVista['categorias']
  activa?: string | null
  fotos: Readonly<Record<string, string>>
  atajos: readonly TarjetaCorta[]
}) {
  if (categorias.length === 0 && atajos.length === 0 && !activa) return null
  return (
    <nav aria-label="Categorías" className="mt-4">
      <ul key={activa ?? 'todo'} className={cn(CARRIL, 'gap-2 pb-1 lg:gap-4 lg:[justify-content:safe_center]')}>
        {activa ? (
          <li className="shrink-0">
            <Link href="/cliente/inicio" scroll={false} className={cn(ELEMENTO, FOCO)}>
              <span className={cn(CUADRO, 'flex items-center justify-center bg-primary text-primary-foreground')}>
                <LayoutGrid className="size-7" strokeWidth={1.6} aria-hidden />
              </span>
              <span className="text-caption font-semibold">Ver todo</span>
            </Link>
          </li>
        ) : null}
        {categorias.map((c) => {
          const Icono = ICONOS[c.slug.toLowerCase()] ?? LayoutGrid
          const foto = fotos[c.slug]
          const esActiva = activa === c.slug
          return (
            <li key={c.id} className="shrink-0">
              <Link
                href={esActiva ? '/cliente/inicio' : `/cliente/inicio?categoria=${encodeURIComponent(c.slug)}`}
                scroll={false}
                aria-current={esActiva ? 'page' : undefined}
                className={cn(ELEMENTO, FOCO)}
              >
                {foto ? (
                  <Foto src={foto} nombre={c.name} sizes="4.5rem" className={cn(CUADRO, esActiva && 'ring-2 ring-primary ring-offset-2 ring-offset-background')} />
                ) : (
                  <span className={cn(CUADRO, 'flex items-center justify-center text-vibe-deep', colorDeCategoria(c.slug), esActiva && 'ring-2 ring-primary ring-offset-2 ring-offset-background')}>
                    <Icono className="size-7" strokeWidth={1.6} aria-hidden />
                  </span>
                )}
                <span className={cn('line-clamp-2 text-caption font-semibold', esActiva && 'text-primary')}>{c.name}</span>
              </Link>
            </li>
          )
        })}
        {atajos.map((a) => (
          <li key={a.id} className="shrink-0">
            <Link href={a.href} className={cn(ELEMENTO, FOCO)}>
              <Foto src={a.imagen} nombre={a.titulo} sizes="4.5rem" className={CUADRO} />
              <span className="line-clamp-2 text-caption font-semibold">{a.titulo}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
