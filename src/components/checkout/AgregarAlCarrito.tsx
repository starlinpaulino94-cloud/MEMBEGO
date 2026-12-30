'use client'

import { RUTA_CARRITO, rutaDePago } from '@/modules/comercio/rutas'
import Link from 'next/link'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Minus, Plus, ShoppingCart } from 'lucide-react'
import { precioCorto } from '@/modules/home/inicio-nuevo'
import { toast } from 'sonner'
import { MAX_CANTIDAD_POR_LINEA, lineasDe } from '@/modules/checkout/domain'
import { formatearMonto } from '@/modules/orders/formato'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useCarrito } from './useCarrito'

const campoSelector = 'h-9 w-full rounded-lg border border-input bg-background px-3 text-sm'

export interface OpcionVariante {
  /** Lo que el diseño nuevo añade al botón de la opción (atributos, «Pocas unidades», «Agotado»). */
  detalle?: string
  id: string
  name: string
  /** Precio de catálogo. */
  price: string
  /** Precio de una unidad con la oferta que le toca a esta persona; sin oferta, `undefined`. */
  precioConOferta?: string
  available: boolean
}

interface Props {
  companySlug: string
  moneda: string
  conVariantes: boolean
  variantes: OpcionVariante[]
  /** Un servicio se reserva: el botón lleva directo a elegir sucursal y enviar. */
  servicio: boolean
  /** Ficha del diseño nuevo: opciones como botones, cantidad con − y +, y el botón fijo abajo. */
  nuevo?: boolean
}

/**
 * El ÚNICO camino de compra de la ficha: «Agregar al carrito» (o «Reservar»). El precio que se enseña es informativo; en el
 * carrito y al pagar se vuelve a leer del catálogo, con la misma oferta.
 */
export function AgregarAlCarrito({ companySlug, moneda, conVariantes, variantes, servicio, nuevo = false }: Props) {
  const router = useRouter()
  const { carrito, agregar, fijar } = useCarrito()
  const disponibles = variantes.filter((v) => v.available)
  const [varianteId, setVarianteId] = useState(disponibles[0]?.id ?? '')
  const [cantidad, setCantidad] = useState('1')
  if (disponibles.length === 0) {
    if (!nuevo) return null
    return (
      <div className="des-abajo">
        <button type="button" className="des-cta" disabled>
          Agotado
        </button>
      </div>
    )
  }
  const variante = disponibles.find((v) => v.id === varianteId) ?? disponibles[0]
  const titulo = servicio ? 'Reservar este servicio' : 'Agregar al carrito'

  function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const n = Number(cantidad)
    // Reservar dos veces el mismo servicio (volver atrás y pulsar otra vez) no lo pide doble.
    if (servicio && lineasDe(carrito, companySlug).some((l) => l.varianteId === variante.id)) {
      fijar(companySlug, variante.id, n)
      router.push(rutaDePago(companySlug))
      return
    }
    const r = agregar(companySlug, variante.id, n)
    if (!r.ok) {
      toast.error(r.error)
      return
    }
    if (servicio) {
      router.push(rutaDePago(companySlug))
      return
    }
    toast.success('Agregado al carrito.', { action: { label: 'Ver carrito', onClick: () => router.push(RUTA_CARRITO) } })
  }

  if (nuevo) {
    const n = Number(cantidad) || 1
    const fijarCantidad = (v: number) => setCantidad(String(Math.min(MAX_CANTIDAD_POR_LINEA, Math.max(1, v))))
    return (
      <form onSubmit={enviar} className="des-compra" aria-label={titulo}>
        {conVariantes && (
          <fieldset className="des-opciones">
            <legend className="sr-only">Opción</legend>
            {variantes.map((v) => (
              <label key={v.id} className="des-chip">
                <input type="radio" name="variante" value={v.id} checked={variante.id === v.id} onChange={() => setVarianteId(v.id)} disabled={!v.available} className="sr-only" />
                {v.name} · {precioCorto(v.precioConOferta ?? v.price, moneda)}
                {v.detalle ? ` · ${v.detalle}` : ''}
              </label>
            ))}
          </fieldset>
        )}
        <div className="des-cantidad">
          <label htmlFor="ac-cantidad">Cantidad</label>
          <button type="button" className="des-ico des-seguir" onClick={() => fijarCantidad(n - 1)} disabled={n <= 1} aria-label="Quitar una">
            <Minus aria-hidden />
          </button>
          <input id="ac-cantidad" name="cantidad" type="number" inputMode="numeric" min={1} max={MAX_CANTIDAD_POR_LINEA} step={1} required value={cantidad} onChange={(e) => setCantidad(e.target.value)} />
          <button type="button" className="des-ico des-seguir" onClick={() => fijarCantidad(n + 1)} disabled={n >= MAX_CANTIDAD_POR_LINEA} aria-label="Agregar una">
            <Plus aria-hidden />
          </button>
          <Link href={RUTA_CARRITO} className="ini-lnk des-fin">
            Ver mi carrito
          </Link>
        </div>
        {variante.precioConOferta && (
          <p className="des-aviso" data-testid="compra-precio">
            <b>{formatearMonto(variante.precioConOferta, moneda)}</b> con la oferta
            {Number(cantidad) > 1 ? ` en 1 unidad; las demás a ${formatearMonto(variante.price, moneda)}` : ''}
          </p>
        )}
        <div className="des-abajo">
          <button type="submit" className="des-cta">
            {servicio ? 'Reservar' : 'Agregar al carrito'}
          </button>
        </div>
      </form>
    )
  }

  return (
    <form onSubmit={enviar} className="space-y-3 rounded-lg border border-border p-4" aria-label={titulo}>
      <h2 className="flex items-center gap-2 text-h3 text-foreground">
        <ShoppingCart className="h-4 w-4" aria-hidden />
        {titulo}
      </h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {conVariantes && (
          <div className="space-y-1.5">
            <Label htmlFor="ac-variante">Opción</Label>
            <select id="ac-variante" value={variante.id} onChange={(e) => setVarianteId(e.target.value)} className={campoSelector}>
              {disponibles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} · {formatearMonto(v.precioConOferta ?? v.price, moneda)}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="ac-cantidad">Cantidad</Label>
          <Input id="ac-cantidad" name="cantidad" type="number" inputMode="numeric" min={1} max={MAX_CANTIDAD_POR_LINEA} step={1} required value={cantidad} onChange={(e) => setCantidad(e.target.value)} />
        </div>
      </div>
      {variante.precioConOferta && (
        <p className="text-sm text-muted-foreground" data-testid="compra-precio">
          <span className="font-semibold text-foreground tabular-nums">{formatearMonto(variante.precioConOferta, moneda)}</span> con la oferta
          {Number(cantidad) > 1 ? ` en 1 unidad; las demás a ${formatearMonto(variante.price, moneda)}` : ''}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href={RUTA_CARRITO} className="text-sm text-muted-foreground underline">
          Ver mi carrito
        </Link>
        <Button type="submit">{servicio ? 'Reservar' : 'Agregar al carrito'}</Button>
      </div>
    </form>
  )
}
