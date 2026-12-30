'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { FotoProducto } from '@/components/cliente/inicio-nuevo/FotoProducto'
import type { PedidoDelInicio } from '@/modules/home/inicio-nuevo'

/** La barra del pedido abierto, sobre la de navegar. Se esconde al bajar y vuelve al subir. */
export function PedidoEnCamino({ pedido }: { pedido: PedidoDelInicio }) {
  const [fuera, setFuera] = useState(false)

  useEffect(() => {
    let antes = window.scrollY
    const alBajar = () => {
      const y = window.scrollY
      setFuera(y > antes && y > 120)
      antes = y
    }
    window.addEventListener('scroll', alBajar, { passive: true })
    return () => window.removeEventListener('scroll', alBajar)
  }, [])

  return (
    <Link href={`/cliente/pedidos/${pedido.id}`} className="ini-vivo" data-vivo data-fuera={fuera ? '' : undefined} data-testid="pedido-en-camino">
      <FotoProducto src={pedido.imagen} nombre={pedido.texto} sizes="2.5rem" className="ini-foto" />
      <span className="ini-vivo-texto">
        <b>{pedido.texto}</b>
        <span className="ini-ruta">
          <i style={{ width: `${pedido.avance}%` }} />
        </span>
      </span>
      <span className="ini-ver">Ver</span>
    </Link>
  )
}
