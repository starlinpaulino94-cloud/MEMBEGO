import Link from 'next/link'
import { ChevronLeft } from 'lucide-react'

/** El título de una pantalla de la demo, con el botón de volver cuando se llegó desde otra. */
export function Titulo({ texto, volver }: { texto: string; volver?: string }) {
  return (
    <div className="des-tit">
      {volver ? (
        <Link href={volver} className="des-ico" aria-label="Volver">
          <ChevronLeft aria-hidden />
        </Link>
      ) : null}
      <h1>{texto}</h1>
    </div>
  )
}
