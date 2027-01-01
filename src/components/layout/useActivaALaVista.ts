'use client'

import { useEffect, useRef } from 'react'

/** Deja a la vista la entrada en la que estás cuando la tira no cabe entera. No mueve la página, solo la tira. */
export function useActivaALaVista(clave: string | null) {
  const tira = useRef<HTMLElement>(null)
  useEffect(() => {
    const caja = tira.current
    const activa = caja?.querySelector<HTMLElement>('[aria-current="page"]')
    if (!caja || !activa || caja.scrollWidth <= caja.clientWidth) return
    caja.scrollLeft = activa.offsetLeft - (caja.clientWidth - activa.offsetWidth) / 2
  }, [clave])
  return tira
}
