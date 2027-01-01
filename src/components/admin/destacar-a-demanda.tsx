'use client'

import dynamic from 'next/dynamic'
import type { ComponentProps } from 'react'
import type { DestacarEnInicio as Ventana } from './DestacarEnInicio'

const AlAbrir = dynamic(() => import('./DestacarEnInicio').then((m) => m.DestacarEnInicio), { ssr: false })

/** «¿Lo destacamos en el inicio?» solo sale al publicar: se descarga entonces y no con cada formulario que puede publicar algo. */
export function DestacarEnInicio(p: ComponentProps<typeof Ventana>) {
  return p.abierto ? <AlAbrir {...p} /> : null
}
