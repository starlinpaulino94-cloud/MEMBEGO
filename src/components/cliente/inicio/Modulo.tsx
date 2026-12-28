import Link from 'next/link'
import Image from 'next/image'
import { cn } from '@/lib/utils'

/**
 * UN BLOQUE DEL INICIO: título, contenido y, abajo, un solo enlace para ver
 * más. Todos los bloques se ven igual; los separa una franja gris.
 *
 * Un carril de lado dentro de un bloque lleva SIEMPRE `relative`: sin él, lo
 * posicionado dentro (un texto `sr-only`) se sale del recorte, ensancha la
 * página en el teléfono y descuadra la barra de abajo.
 */
export function Modulo({
  id,
  titulo,
  enlace,
  children,
}: {
  id: string
  titulo: string
  enlace?: { href: string; texto: string }
  children: React.ReactNode
}) {
  return (
    <section className="border-t-8 border-muted bg-card px-3.5 py-5" aria-labelledby={id}>
      <h2 id={id} className="mb-3.5 font-display text-xl font-extrabold tracking-tight text-foreground">
        {titulo}
      </h2>
      {children}
      {enlace ? (
        <Link href={enlace.href} className="mt-4 inline-block text-sm font-semibold text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-primary">
          {enlace.texto}
        </Link>
      ) : null}
    </section>
  )
}

/** La foto de una tarjeta, o la inicial sobre un tinte suave si no hay. */
export function Foto({ src, nombre, sizes, className }: { src: string | null; nombre: string; sizes: string; className?: string }) {
  return (
    <span className={cn('relative block overflow-hidden bg-vibe-niebla', className)}>
      {src ? (
        <Image src={src} alt="" fill sizes={sizes} className="object-cover" />
      ) : (
        <span aria-hidden className="flex size-full items-center justify-center text-2xl font-bold text-vibe-violet">
          {nombre.slice(0, 1).toUpperCase()}
        </span>
      )}
    </span>
  )
}
