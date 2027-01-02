'use client'

import { useRef, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'

/**
 * Los filtros de una lista: se aplican solos al elegir y, al escribir, cuando la persona hace una pausa. Lo elegido queda en la
 * dirección, así que se puede compartir y volver atrás; sin JavaScript el formulario se envía con Intro.
 */
export function FormFiltros({ ruta, etiqueta, hay, className, children }: { ruta: string; etiqueta: string; hay?: boolean; className?: string; children: React.ReactNode }) {
  const router = useRouter()
  const espera = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const [buscando, empezar] = useTransition()

  function aplicar(form: HTMLFormElement) {
    clearTimeout(espera.current)
    const p = new URLSearchParams()
    for (const [clave, valor] of new FormData(form)) if (typeof valor === 'string' && valor.trim()) p.set(clave, valor.trim())
    const q = p.toString()
    empezar(() => router.replace(q ? `${ruta}?${q}` : ruta, { scroll: false }))
  }

  return (
    <form
      action={ruta}
      role="search"
      aria-label={etiqueta}
      aria-busy={buscando || undefined}
      className={className ?? 'emp-k emp-filtros'}
      onSubmit={(e) => {
        e.preventDefault()
        aplicar(e.currentTarget)
      }}
      onChange={(e) => {
        const form = e.currentTarget
        const escribe = e.target instanceof HTMLInputElement && e.target.type !== 'date'
        clearTimeout(espera.current)
        espera.current = setTimeout(() => aplicar(form), escribe ? 400 : 0)
      }}
    >
      {children}
      {hay ? (
        <Button
          type="button"
          variant="link"
          className="emp-lnk"
          onClick={(e) => {
            const form = e.currentTarget.form
            if (!form) return
            for (const campo of form.elements) if (campo instanceof HTMLInputElement || campo instanceof HTMLSelectElement) campo.value = ''
            aplicar(form)
          }}
        >
          Quitar filtros
        </Button>
      ) : null}
    </form>
  )
}
