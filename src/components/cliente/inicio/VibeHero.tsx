import Link from 'next/link'
import type { InicioVista } from '@/modules/home/vista'
import { RetailEmptyState } from './RetailEmptyState'
import { PieBanner, TarjetaBanner, llevaPie } from './TarjetaBanner'

/**
 * LOS BANNERS GRANDES (aprobado 2026-12-24): título arriba y foto debajo, en
 * tarjetas que se deslizan de lado y dejan asomar la siguiente.
 *
 * Cómo va el texto sobre cada foto lo sigue decidiendo el negocio banner a
 * banner (`TarjetaBanner`); la tarjeta conserva la proporción 4:5 con la que se
 * recorta la imagen al subirla, para no cortar el arte de nadie. La tarjeta
 * entera es el enlace; el botón y el pie son visuales.
 */
export function VibeHero({
  heroes,
  categoriaActiva,
}: {
  heroes: InicioVista['heroes']
  categoriaActiva?: string | null
}) {
  if (heroes.length === 0) {
    if (categoriaActiva) return null
    return (
      <RetailEmptyState
        title="Novedades"
        description="Cuando haya beneficios destacados, aparecerán aquí."
      />
    )
  }

  return (
    <section aria-label="Beneficios destacados">
      <div className="relative no-scrollbar flex snap-x snap-mandatory scroll-px-3.5 items-start gap-2.5 overflow-x-auto px-3.5 py-2">
        {heroes.map((hero, i) => (
          <Link
            key={`${hero.href}-${i}`}
            href={hero.href}
            aria-label={`${hero.titulo || hero.cta} · ${hero.empresa}`}
            className="block w-[74vw] max-w-[300px] shrink-0 snap-start rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-vibe-violet"
          >
            <TarjetaBanner hero={hero} compacta className="aspect-[4/5] w-full" prioridad={i === 0} />
            {llevaPie(hero) ? <PieBanner hero={hero} compacta /> : null}
          </Link>
        ))}
      </div>
    </section>
  )
}
