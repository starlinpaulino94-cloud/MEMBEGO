'use client'

import { useEffect, useState } from 'react'

/** La demo enseña esta barra al bajar 62 px: la portada (172) menos 110. */
const DESDE = 62

/** El nombre de la pantalla, arriba, cuando la portada ya se fue. Repite el título: no se lee en voz alta. */
export function BarraAlBajar({ texto }: { texto: string }) {
  const [abajo, setAbajo] = useState(false)

  useEffect(() => {
    const mirar = () => setAbajo(window.scrollY > DESDE)
    mirar()
    window.addEventListener('scroll', mirar, { passive: true })
    return () => window.removeEventListener('scroll', mirar)
  }, [])

  return (
    <div className="ped-techo" data-abajo={abajo ? '' : undefined} aria-hidden>
      <span>{texto}</span>
    </div>
  )
}
