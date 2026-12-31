'use client'

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'

export const SIN_CONEXION = 'No se pudo completar. Revisa tu conexión e intenta de nuevo.'

interface Respuesta {
  readonly success?: boolean
  readonly error?: string
  readonly mensaje?: string
}

export function formulario(campos: Record<string, string | null | undefined>): FormData {
  const datos = new FormData()
  for (const [k, v] of Object.entries(campos)) if (v) datos.set(k, v)
  return datos
}

/** Llama a una acción de siempre (`estado, FormData`), dice cómo fue y vuelve a leer la pantalla. */
export function useAccion() {
  const router = useRouter()
  const [ocupado, empezar] = useTransition()
  const hacer = (accion: () => Promise<Respuesta>, exito: string | ((r: Respuesta) => string), despues?: () => void) =>
    empezar(async () => {
      const r = await accion().catch((): Respuesta => ({ error: SIN_CONEXION }))
      if (r.success) {
        toast.success(typeof exito === 'string' ? exito : exito(r))
        despues?.()
      } else {
        toast.error(r.error ?? SIN_CONEXION)
      }
      router.refresh()
    })
  return { ocupado, hacer, router }
}
