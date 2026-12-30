'use client'

import { useEffect } from 'react'
import { usePathname, useRouter } from 'next/navigation'

/**
 * Como en la demo: tocar el buscador del encabezado abre la pantalla de buscar, con lo reciente y las sugerencias. Solo al tocar:
 * quien llega con el teclado puede escribir ahí mismo y enviar, y el micrófono sigue escribiendo en este campo.
 */
export function AbrirBuscadorAlTocar({ inputId }: { inputId: string }) {
  const router = useRouter()
  const ruta = usePathname()
  useEffect(() => {
    const campo = document.getElementById(inputId)
    if (!campo || ruta === '/cliente/buscar') return
    const abrir = () => router.push('/cliente/buscar')
    campo.addEventListener('click', abrir)
    return () => campo.removeEventListener('click', abrir)
  }, [inputId, router, ruta])
  return null
}
