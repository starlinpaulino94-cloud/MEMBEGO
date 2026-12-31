import type { ReactNode } from 'react'
import Link from 'next/link'
import { ChevronLeft } from 'lucide-react'

/** El título de una pantalla de la demo, con el botón de volver cuando se llegó desde otra y, si la tiene, su acción a la derecha. */
export function Titulo({ texto, volver, accion }: { texto: string; volver?: string; accion?: ReactNode }) {
  return (
    <div className="des-tit">
      {volver ? (
        <Link href={volver} className="des-ico" aria-label="Volver">
          <ChevronLeft aria-hidden />
        </Link>
      ) : null}
      <h1>{texto}</h1>
      {accion}
    </div>
  )
}
