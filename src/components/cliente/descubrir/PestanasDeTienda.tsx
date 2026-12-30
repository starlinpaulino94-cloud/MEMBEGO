'use client'

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'

export interface PestanaDeTienda {
  readonly id: string
  readonly nombre: string
  /** Las anclas (`#membresias`, `#ofertas`…) que viven dentro: llegar con una abre su pestaña. */
  readonly anclas: readonly string[]
  readonly panel: ReactNode
}

/**
 * Las pestañas de la tienda de un negocio. Los enlaces que ya apuntaban a una sección (`…/empresas/x#membresias`) siguen
 * llegando: se abre su pestaña y se baja hasta ella.
 */
export function PestanasDeTienda({ pestanas, inicial }: { pestanas: readonly PestanaDeTienda[]; inicial: string }) {
  const [activa, setActiva] = useState(inicial)
  const [ancla, setAncla] = useState<string | null>(null)
  const botones = useRef(new Map<string, HTMLButtonElement>())

  useEffect(() => {
    const leer = () => {
      const a = window.location.hash.slice(1)
      const destino = pestanas.find((p) => p.anclas.includes(a))
      if (!destino) return
      setActiva(destino.id)
      setAncla(a)
    }
    leer()
    window.addEventListener('hashchange', leer)
    return () => window.removeEventListener('hashchange', leer)
    // Solo al llegar: las pestañas de un negocio no cambian de anclas mientras se mira.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Se baja a la sección cuando su pestaña ya se ve: oculta no tiene dónde.
  useEffect(() => {
    if (ancla) document.getElementById(ancla)?.scrollIntoView({ block: 'start' })
  }, [ancla, activa])

  const conTeclado = (e: KeyboardEvent, i: number) => {
    const paso = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!paso) return
    e.preventDefault()
    const siguiente = pestanas[(i + paso + pestanas.length) % pestanas.length]!
    setActiva(siguiente.id)
    setAncla(null)
    botones.current.get(siguiente.id)?.focus()
  }

  return (
    <>
      <div role="tablist" aria-label="Secciones de la tienda" className="tie-tabs">
        {pestanas.map((p, i) => (
          <button
            key={p.id}
            ref={(el) => {
              if (el) botones.current.set(p.id, el)
              else botones.current.delete(p.id)
            }}
            type="button"
            role="tab"
            id={`tie-t-${p.id}`}
            aria-controls={`tie-p-${p.id}`}
            aria-selected={activa === p.id}
            tabIndex={activa === p.id ? 0 : -1}
            onClick={() => {
              setActiva(p.id)
              setAncla(null)
            }}
            onKeyDown={(e) => conTeclado(e, i)}
          >
            {p.nombre}
          </button>
        ))}
      </div>
      {pestanas.map((p) => (
        <div key={p.id} role="tabpanel" id={`tie-p-${p.id}`} aria-labelledby={`tie-t-${p.id}`} hidden={activa !== p.id} className="tie-panel">
          {p.panel}
        </div>
      ))}
    </>
  )
}
