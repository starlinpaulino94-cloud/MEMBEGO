'use client'

import { useMemo, useSyncExternalStore } from 'react'
import { CLAVE_ELECCION, leerEleccion, type Eleccion } from '@/modules/checkout/carrito-nuevo'

/**
 * QUÉ SE PIDE AHORA, en el diseño nuevo. Vive en el navegador, aparte del carrito, y solo guarda lo que se dejó FUERA: sin este dato (o con
 * el diseño de hoy) se pide todo, como siempre.
 */
const EVENTO = 'mg-carrito-eleccion'
let enMemoria: string | null = null

function crudo(): string | null {
  try {
    return window.localStorage.getItem(CLAVE_ELECCION) ?? enMemoria
  } catch {
    return enMemoria
  }
}

export function cambiarEleccion(cambio: (e: Eleccion) => Eleccion): void {
  const antes = leerEleccion(crudo())
  const nueva = cambio(antes)
  if (nueva === antes) return
  enMemoria = JSON.stringify(nueva)
  try {
    window.localStorage.setItem(CLAVE_ELECCION, enMemoria)
  } catch {
    // Sin almacenamiento: queda en memoria durante esta visita.
  }
  window.dispatchEvent(new Event(EVENTO))
}

/** Lo que se acaba de agregar se quiere pedir, aunque antes se hubiera desmarcado. */
export function marcarAgregado(varianteId: string): void {
  if (leerEleccion(crudo()).fuera.includes(varianteId)) cambiarEleccion((e) => ({ ...e, fuera: e.fuera.filter((id) => id !== varianteId) }))
}

function suscribir(avisar: () => void) {
  window.addEventListener(EVENTO, avisar)
  window.addEventListener('storage', avisar)
  return () => {
    window.removeEventListener(EVENTO, avisar)
    window.removeEventListener('storage', avisar)
  }
}

export function useEleccion(): Eleccion {
  const texto = useSyncExternalStore(suscribir, crudo, () => null)
  return useMemo(() => leerEleccion(texto), [texto])
}
