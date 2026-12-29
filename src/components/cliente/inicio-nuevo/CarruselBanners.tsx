'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

const FLECHA =
  'absolute top-1/2 z-10 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full bg-card text-foreground shadow-(--rd-sombra-suelta) outline-none focus-visible:ring-2 focus-visible:ring-primary lg:flex'

/** Los banners se deslizan de lado. En computadora hay flechas; debajo, un punto por banner. */
export function CarruselBanners({ total, children }: { total: number; children: React.ReactNode }) {
  const carril = useRef<HTMLDivElement>(null)
  const [estado, setEstado] = useState({ activo: 0, antes: false, despues: false })

  const medir = useCallback(() => {
    const el = carril.current
    if (!el) return
    const paso = (el.firstElementChild as HTMLElement | null)?.offsetWidth ?? el.clientWidth
    const resto = el.scrollWidth - el.clientWidth - el.scrollLeft
    // Al final del carril manda el último: con varios a la vista, el primero visible nunca llega a serlo.
    const activo = resto <= 2 && el.scrollLeft > 2 ? total - 1 : Math.min(total - 1, Math.round(el.scrollLeft / (paso + 12)))
    setEstado({ activo, antes: el.scrollLeft > 2, despues: resto > 2 })
  }, [total])

  useEffect(() => {
    medir()
    window.addEventListener('resize', medir)
    return () => window.removeEventListener('resize', medir)
  }, [medir])

  const mover = (sentido: 1 | -1) => {
    const el = carril.current
    const paso = (el?.firstElementChild as HTMLElement | null)?.offsetWidth ?? 0
    el?.scrollBy({ left: sentido * (paso + 12), behavior: 'smooth' })
  }

  return (
    <div>
      <div className="relative">
        <div
          ref={carril}
          onScroll={medir}
          className="no-scrollbar relative -mx-4 flex snap-x snap-mandatory scroll-px-4 items-start gap-3 overflow-x-auto px-4 pb-1 lg:mx-0 lg:scroll-px-0 lg:px-0"
        >
          {children}
        </div>
        {estado.antes ? (
          <button type="button" aria-label="Banners anteriores" onClick={() => mover(-1)} className={`${FLECHA} -left-5`}>
            <ChevronLeft className="size-5" aria-hidden />
          </button>
        ) : null}
        {estado.despues ? (
          <button type="button" aria-label="Más banners" onClick={() => mover(1)} className={`${FLECHA} -right-5`}>
            <ChevronRight className="size-5" aria-hidden />
          </button>
        ) : null}
      </div>
      {total > 1 ? (
        <div aria-hidden className="mt-2 flex justify-center gap-1.5">
          {Array.from({ length: total }, (_, i) => (
            <span key={i} className={`h-1.5 rounded-full transition-all ${i === estado.activo ? 'w-5 bg-foreground' : 'w-1.5 bg-foreground/20'}`} />
          ))}
        </div>
      ) : null}
    </div>
  )
}
