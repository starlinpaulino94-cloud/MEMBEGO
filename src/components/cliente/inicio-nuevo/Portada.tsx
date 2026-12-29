'use client'

import { useEffect, useRef, useState } from 'react'
import type { TarjetaPortadaVista } from '@/modules/home/portada'
import { TarjetaPortada } from './TarjetaPortada'

export const tintaDe = (t: Pick<TarjetaPortadaVista, 'tinta'>) => (t.tinta === 'claro' ? '#fff' : '#15101f')

const CADA = 5200
/** Después de tocarla, la portada no avanza sola durante este rato. */
const PAUSA_TRAS_TOCAR = 12_000

/**
 * El carrusel de la portada con sus puntos. El encabezado toma el color de la tarjeta a la vista (`--ini-hc`). Avanza solo, como en
 * la demo, salvo con «reducir movimiento», la pestaña escondida, recién tocada o ya bajando por la página.
 */
export function Portada({ tarjetas }: { tarjetas: readonly TarjetaPortadaVista[] }) {
  const carril = useRef<HTMLDivElement>(null)
  const tocada = useRef(0)
  const [activo, setActivo] = useState(0)
  const actual = tarjetas[Math.min(activo, tarjetas.length - 1)]

  const paso = () => {
    const primera = carril.current?.firstElementChild as HTMLElement | null
    return primera ? primera.offsetWidth + 10 : 0
  }
  const medir = () => {
    const el = carril.current
    if (!el || !paso()) return
    // Al final del carril manda la última: con varias a la vista, la primera visible nunca llega a serlo.
    const alFinal = el.scrollWidth - el.clientWidth - el.scrollLeft <= 2 && el.scrollLeft > 2
    setActivo(alFinal ? tarjetas.length - 1 : Math.min(tarjetas.length - 1, Math.round(el.scrollLeft / paso())))
  }

  useEffect(() => {
    if (!actual) return
    const raiz = document.documentElement
    raiz.style.setProperty('--ini-hc', actual.color)
    raiz.style.setProperty('--ini-hi', tintaDe(actual))
    return () => {
      raiz.style.removeProperty('--ini-hc')
      raiz.style.removeProperty('--ini-hi')
    }
  }, [actual])

  useEffect(() => {
    if (tarjetas.length < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const reloj = setInterval(() => {
      const el = carril.current
      if (!el || document.hidden || window.scrollY > 300 || Date.now() - tocada.current < PAUSA_TRAS_TOCAR) return
      const alFinal = el.scrollWidth - el.clientWidth - el.scrollLeft <= 2
      el.scrollTo({ left: alFinal ? 0 : el.scrollLeft + paso(), behavior: 'smooth' })
    }, CADA)
    return () => clearInterval(reloj)
  }, [tarjetas])

  if (!actual) return null
  const toque = () => {
    tocada.current = Date.now()
  }
  return (
    <>
      {/* El color de la primera ya viene pintado desde el servidor; al deslizar manda el que pone el efecto de arriba. */}
      <style>{`:root{--ini-hc:${tarjetas[0].color};--ini-hi:${tintaDe(tarjetas[0])}}`}</style>
      <div
        ref={carril}
        className="ini-hero"
        role="region"
        aria-label="Destacados"
        onScroll={medir}
        onPointerDown={toque}
        onWheel={toque}
        onFocusCapture={toque}
      >
        {tarjetas.map((t, i) => (
          <TarjetaPortada key={t.clave} t={t} href={t.href} prioridad={i < 2} />
        ))}
      </div>
      <div className="ini-puntos" aria-hidden>
        {tarjetas.map((t, i) => (
          <i key={t.clave} data-activo={i === activo ? '' : undefined} />
        ))}
      </div>
    </>
  )
}
