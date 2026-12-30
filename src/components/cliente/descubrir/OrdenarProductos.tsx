'use client'

import { useRouter } from 'next/navigation'
import { ChevronDown } from 'lucide-react'
import { useTransition } from 'react'
import type { OrdenDeCategoria } from '@/modules/descubrir/reglas'

/** El orden de la columna de Explorar, como en la demo: un selector pequeño junto al título. */
export function OrdenarProductos({ base, orden, opciones }: { base: string; orden: OrdenDeCategoria; opciones: readonly { id: OrdenDeCategoria; nombre: string }[] }) {
  const router = useRouter()
  const [cambiando, iniciar] = useTransition()
  const elegir = (id: string) => {
    const url = new URL(base, window.location.origin)
    if (id !== 'rec') url.searchParams.set('orden', id)
    iniciar(() => router.replace(`${url.pathname}${url.search}`, { scroll: false }))
  }
  return (
    <span className="des-exs">
      <select aria-label="Ordenar los productos" value={orden} disabled={cambiando} onChange={(e) => elegir(e.target.value)}>
        {opciones.map((o) => (
          <option key={o.id} value={o.id}>
            {o.nombre}
          </option>
        ))}
      </select>
      <ChevronDown aria-hidden />
    </span>
  )
}
