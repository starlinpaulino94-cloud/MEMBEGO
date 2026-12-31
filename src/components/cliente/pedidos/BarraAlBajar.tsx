'use client'

import { useEffect, useState } from 'react'

/** La demo enseña esta barra al bajar lo que mide la portada menos 110: 62 px en un pedido, 105 en una tienda, 264 en un producto. */
const DEL_PEDIDO = 62

/** El nombre de la pantalla, arriba, cuando la portada ya se fue. Repite el título: no se lee en voz alta. */
export function BarraAlBajar({ texto, desde = DEL_PEDIDO }: { texto: string; desde?: number }) {
  const [abajo, setAbajo] = useState(false)

  useEffect(() => {
    const mirar = () => setAbajo(window.scrollY > desde)
    mirar()
    window.addEventListener('scroll', mirar, { passive: true })
    return () => window.removeEventListener('scroll', mirar)
  }, [desde])

  return (
    <div className="ped-techo" data-abajo={abajo ? '' : undefined} aria-hidden>
      <span>{texto}</span>
    </div>
  )
}
