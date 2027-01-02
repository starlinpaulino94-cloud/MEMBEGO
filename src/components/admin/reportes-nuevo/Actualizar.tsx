'use client'

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'

/** «Actualizar lista»: vuelve a preguntarle a la base, sin perder el filtro. */
export function Actualizar() {
  const router = useRouter()
  const [actualizando, empezar] = useTransition()
  return (
    <Button variant="secondary" disabled={actualizando} aria-busy={actualizando} onClick={() => empezar(() => router.refresh())}>
      Actualizar lista
    </Button>
  )
}
