import Link from 'next/link'
import type { PromocionesNovedadesVista } from '@/modules/home/vista'
import { Foto, Modulo } from './Modulo'

/**
 * «Ofertas para ti»: cuatro promociones en cuadrícula. La tarjeta es la foto y
 * su nombre; al tocarla se abre la promoción.
 */
export function VibePromocionesNovedades({
  promociones,
  categoriaActiva,
}: {
  promociones: PromocionesNovedadesVista
  categoriaActiva?: string | null
}) {
  const cuatro = promociones.paraTi.slice(0, 4)
  if (cuatro.length === 0) return null

  return (
    <Modulo
      id="inicio-ofertas"
      titulo="Ofertas para ti"
      // Con un filtro puesto, la lista completa no lo respetaría: se ofrece solo sin filtro.
      enlace={categoriaActiva ? undefined : { href: '/cliente/novedades', texto: 'Ver todas las ofertas' }}
    >
      <ul className="grid grid-cols-2 gap-x-2.5 gap-y-4 md:grid-cols-4">
        {cuatro.map((p) => (
          <li key={p.id} className="min-w-0">
            <Link href={p.href} className="block rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-primary">
              <Foto src={p.imagenUrl} nombre={p.empresa.nombre} sizes="(min-width: 768px) 14rem, 46vw" className="aspect-square w-full rounded-xl" />
              <span className="mt-1.5 line-clamp-2 text-sm leading-snug text-foreground">{p.titulo}</span>
              <span className="line-clamp-1 text-xs text-muted-foreground">
                {p.esPrivadaMiembros ? <strong className="font-bold text-vibe-violet">Exclusiva · </strong> : null}
                {p.empresa.nombre}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Modulo>
  )
}
