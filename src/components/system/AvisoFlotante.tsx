'use client'

import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'

/** El botón de acción de un aviso: blanco sobre el color del aviso, con texto oscuro fijo. */
export const CLASE_BOTON_AVISO =
  'shrink-0 rounded-full bg-white px-4 py-2 text-sm font-bold text-vibe-deep outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-60'

/**
 * UN AVISO QUE NO SE QUEDA.
 *
 * Flota encima de la barra inferior y se quita solo al cabo de unos segundos, o
 * antes si la persona lo cierra. Mientras se está tocando (puntero o foco
 * dentro) la cuenta se detiene: nadie debe perder el botón que iba a pulsar.
 *
 * El tiempo lo lleva un temporizador y no la animación de la barra: con
 * «reducir movimiento» las animaciones se saltan y el aviso desaparecería al
 * instante.
 */
export function AvisoFlotante({
  duracionMs,
  onCerrar,
  etiqueta,
  children,
  className,
  testId,
}: {
  duracionMs: number
  onCerrar: () => void
  /** Nombre de la región para lectores de pantalla. */
  etiqueta: string
  children: React.ReactNode
  className?: string
  testId?: string
}) {
  const [detenido, setDetenido] = useState(false)
  const restante = useRef(duracionMs)
  // La función cambia en cada pintado del padre; el temporizador no debe
  // reiniciarse por eso.
  const cerrar = useRef(onCerrar)
  useEffect(() => {
    cerrar.current = onCerrar
  })

  useEffect(() => {
    if (detenido) return
    const desde = Date.now()
    const id = window.setTimeout(() => cerrar.current(), restante.current)
    return () => {
      window.clearTimeout(id)
      restante.current = Math.max(0, restante.current - (Date.now() - desde))
    }
  }, [detenido])

  return (
    <div
      role="region"
      aria-label={etiqueta}
      data-testid={testId}
      onPointerEnter={() => setDetenido(true)}
      onPointerLeave={() => setDetenido(false)}
      onFocusCapture={() => setDetenido(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDetenido(false)
      }}
      className="fixed inset-x-0 z-40 px-3"
      style={{ bottom: 'calc(var(--dock-inferior) + env(safe-area-inset-bottom, 0px) + 0.75rem)' }}
    >
      <div data-pieza="aviso-flotante" className={cn('animate-slide-up relative mx-auto flex max-w-md items-center gap-3 overflow-hidden rounded-2xl p-3 pb-4 shadow-xl', className)}>
        {children}
        <button
          type="button"
          onClick={() => cerrar.current()}
          aria-label="Cerrar aviso"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full opacity-80 outline-none hover:opacity-100 focus-visible:ring-2 focus-visible:ring-current"
        >
          <X className="h-5 w-5" aria-hidden />
        </button>
        <span
          aria-hidden
          className="aviso-cuenta absolute bottom-0 left-0 h-1 w-full"
          style={{ animationDuration: `${duracionMs}ms`, animationPlayState: detenido ? 'paused' : 'running' }}
        />
      </div>
    </div>
  )
}
