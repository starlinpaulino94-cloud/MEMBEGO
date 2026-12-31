'use client'

import type { ReactNode } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ChevronLeft, Package } from 'lucide-react'
import { FotoProducto } from '@/components/cliente/inicio-nuevo/FotoProducto'
import { CarritoDelEncabezado } from '@/components/layout/BarraCliente'

/** Volver a donde se estaba; si se llegó directo (un enlace compartido), a `respaldo`. */
export function BotonVolver({ respaldo, className }: { respaldo: string; className: string }) {
  const router = useRouter()
  return (
    <Link
      href={respaldo}
      className={className}
      aria-label="Volver"
      onClick={(e) => {
        if (window.history.length <= 1) return
        e.preventDefault()
        router.back()
      }}
    >
      <ChevronLeft aria-hidden />
    </Link>
  )
}

/** Las fotos a todo lo ancho, con «volver», el corazón y el carrito encima, como en la ficha de la demo. */
export function Galeria({ fotos, nombre, respaldo, corazon, carrito = true }: { fotos: readonly string[]; nombre: string; respaldo: string; corazon: ReactNode; carrito?: boolean }) {
  return (
    <div className="des-gal-caja">
      <div className="des-gal" tabIndex={fotos.length > 1 ? 0 : undefined} role={fotos.length > 1 ? 'group' : undefined} aria-label={fotos.length > 1 ? `Fotos de ${nombre}` : undefined}>
        {fotos.length > 0 ? (
          fotos.map((f, i) => (
            <FotoProducto key={f} src={f} nombre={nombre} alt={i === 0 ? nombre : ''} sizes="(min-width: 64rem) 32rem, 100vw" className="des-gal-foto" priority={i === 0} />
          ))
        ) : (
          <span className="des-gal-foto des-sin-foto">
            <Package className="size-14" aria-hidden />
          </span>
        )}
      </div>
      <div className="des-sobre">
        <BotonVolver respaldo={respaldo} className="des-ico des-bola" />
        {corazon}
        {carrito ? <CarritoDelEncabezado className="des-ico des-bola des-bolsa" /> : null}
      </div>
    </div>
  )
}
