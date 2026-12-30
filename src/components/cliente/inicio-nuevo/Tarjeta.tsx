'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Check, Clock, Plus } from 'lucide-react'
import { useState } from 'react'
import { FotoProducto } from '@/components/cliente/inicio-nuevo/FotoProducto'
import { useCarrito } from '@/components/checkout/useCarrito'
import type { ProductoDelInicio } from '@/modules/home/inicio-nuevo'

/** La tarjeta de producto de la demo: foto, nombre, precio de quien mira, negocio y el botón redondo. */
export function TarjetaProducto({ p, nota, sinBoton }: { p: ProductoDelInicio; nota?: string | null; sinBoton?: boolean }) {
  const router = useRouter()
  const { agregar } = useCarrito()
  const [agregado, setAgregado] = useState(false)

  const alTocar = () => {
    // Un servicio se reserva, y lo que tiene opciones se elige: las dos cosas pasan en su ficha.
    if (!p.varianteId) return router.push(p.href)
    const r = agregar(p.empresaSlug, p.varianteId, 1)
    if (!r.ok) return router.push(p.href)
    setAgregado(true)
    setTimeout(() => setAgregado(false), 1800)
  }
  const Icono = agregado ? Check : p.servicio ? Clock : Plus

  return (
    <article className="ini-p" data-testid="producto-inicio">
      <Link href={p.href}>
        <FotoProducto src={p.imagen} nombre={p.nombre} sizes="(min-width: 1024px) 14rem, 48vw" className="ini-foto" />
        <span className="ini-n">{p.nombre}</span>
        {p.precio ? <span className="ini-pr">{p.precio}</span> : null}{' '}
        {p.antes ? (
          <s className="ini-old">
            <span className="sr-only">Antes </span>
            {p.antes}
          </s>
        ) : null}
        <span className="ini-mut">{p.negocio}</span>
        {nota ? <span className="ini-mut">{nota}</span> : null}
      </Link>
      {p.etiqueta ? (
        <span className="ini-tag" data-membego={p.etiqueta.startsWith('-') ? undefined : ''}>
          {p.etiqueta}
        </span>
      ) : null}
      {sinBoton ? null : (
        <button type="button" className="ini-ag" onClick={alTocar} aria-label={`${p.servicio ? 'Reservar' : 'Agregar'} ${p.nombre}`}>
          <Icono className="size-[1.375rem]" aria-hidden />
        </button>
      )}
    </article>
  )
}
