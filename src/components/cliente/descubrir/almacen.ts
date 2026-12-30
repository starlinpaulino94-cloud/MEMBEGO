'use client'

import { useMemo, useSyncExternalStore } from 'react'

/**
 * LO QUE EL BUSCADOR RECUERDA, solo en este teléfono: búsquedas recientes y productos abiertos. Se separa por persona, para que
 * en un teléfono compartido nadie vea lo de otro. Sin almacenamiento (modo privado) simplemente no se recuerda nada.
 */
export type Recuerdo = 'busquedas' | 'vistos'

const AVISO = 'membego:recuerdos'
const clave = (tipo: Recuerdo, quien: string) => `membego:${tipo}:${quien}`

function crudo(tipo: Recuerdo, quien: string): string {
  try {
    return window.localStorage.getItem(clave(tipo, quien)) ?? ''
  } catch {
    return ''
  }
}

function aLista(texto: string): string[] {
  try {
    const v: unknown = JSON.parse(texto || '[]')
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

export const leerRecuerdos = (tipo: Recuerdo, quien: string): string[] => aLista(crudo(tipo, quien))

export function guardarRecuerdos(tipo: Recuerdo, quien: string, lista: readonly string[]): void {
  try {
    if (lista.length === 0) window.localStorage.removeItem(clave(tipo, quien))
    else window.localStorage.setItem(clave(tipo, quien), JSON.stringify(lista))
  } catch {
    return
  }
  window.dispatchEvent(new Event(AVISO))
}

function suscribir(alCambiar: () => void) {
  window.addEventListener(AVISO, alCambiar)
  window.addEventListener('storage', alCambiar)
  return () => {
    window.removeEventListener(AVISO, alCambiar)
    window.removeEventListener('storage', alCambiar)
  }
}

export function useRecuerdos(tipo: Recuerdo, quien: string): string[] {
  const texto = useSyncExternalStore(suscribir, () => crudo(tipo, quien), () => '')
  return useMemo(() => aLista(texto), [texto])
}
