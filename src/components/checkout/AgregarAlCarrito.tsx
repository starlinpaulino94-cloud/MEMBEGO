'use client'

import { RUTA_CARRITO, rutaDePago, rutaDeReserva } from '@/modules/comercio/rutas'
import Link from 'next/link'
import { useState, useTransition, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { ShoppingBag, ShoppingCart } from 'lucide-react'
import { reclamarOferta } from '@/modules/deals/cliente-actions'
import type { OfertaAlReservar } from '@/modules/descubrir/reglas'
import { precioCorto } from '@/modules/home/inicio-nuevo'
import { toast } from 'sonner'
import { MAX_CANTIDAD_POR_LINEA, lineasDe } from '@/modules/checkout/domain'
import { formatearMonto } from '@/modules/orders/formato'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { elegirSolo } from '@/modules/checkout/carrito-nuevo'
import { cambiarEleccion } from './eleccion'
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
  /** Ficha del diseño nuevo: opciones como botones y los botones fijos abajo. */
  nuevo?: FichaDeCompra
}

/** Lo que la ficha del diseño nuevo necesita además. */
export interface FichaDeCompra {
  servicio: string
  /** Donde se recoge o se atiende. */
  sucursales: readonly { id: string; nombre: string }[]
  /**
   * Si el negocio tiene agenda activa, «Reservar» abre Citas; si no, se compra como siempre. `volver` es la ruta de esta ficha y
   * `ofertas`, por opción, el precio de oferta con el que se reserva: el mismo botón la obtiene y lleva el cupón a Citas.
   */
  agenda: { volver: string; ofertas: Readonly<Record<string, OfertaAlReservar>>; campaignId?: string } | null
  /** «Obtener oferta»: cuando la oferta se obtiene como cupón, no la aplica el carrito y no hay agenda donde reservar. */
  obtener: ReactNode
  /** La opción de la oferta que se enseña arriba. */
  inicial?: string
}

/**
 * El ÚNICO camino de compra de la ficha: «Agregar al carrito» (o «Reservar»). El precio que se enseña es informativo; en el
 * carrito y al pagar se vuelve a leer del catálogo, con la misma oferta.
 */
export function AgregarAlCarrito({ companySlug, moneda, conVariantes, variantes, servicio, nuevo }: Props) {
  const router = useRouter()
  const { carrito, agregar, fijar } = useCarrito()
  const disponibles = variantes.filter((v) => v.available)
  const [reservando, reservar] = useTransition()
  const [varianteId, setVarianteId] = useState((disponibles.find((v) => v.id === nuevo?.inicial) ?? disponibles[0])?.id ?? '')
  const [cantidad, setCantidad] = useState('1')
  const [sucursalId, setSucursalId] = useState('')
  const [nota, setNota] = useState('')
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

  const aPagar = () => {
    // Diseño nuevo: «Comprar» pide solo esto; lo que ya había en el carrito se queda guardado allí.
    if (nuevo) cambiarEleccion((e) => elegirSolo(e, carrito, variante.id))
    const q = new URLSearchParams({ ...(sucursalId ? { sucursal: sucursalId } : {}), ...(nota.trim() ? { nota: nota.trim() } : {}) }).toString()
    router.push(`${rutaDePago(companySlug)}${q ? `?${q}` : ''}`)
  }

  /** `directo`: reservar, o «Comprar» en la ficha nueva; en vez de quedarse aquí, pasa a elegir sucursal y enviar. */
  function comprar(directo: boolean) {
    const n = Number(cantidad)
    // Reservar dos veces el mismo servicio (volver atrás y pulsar otra vez) no lo pide doble.
    if (directo && lineasDe(carrito, companySlug).some((l) => l.varianteId === variante.id)) {
      if (servicio) fijar(companySlug, variante.id, n)
      aPagar()
      return
    }
    const r = agregar(companySlug, variante.id, n)
    if (!r.ok) {
      toast.error(r.error)
      return
    }
    if (directo) {
      aPagar()
      return
    }
    toast.success('Agregado al carrito.', { action: { label: 'Ver carrito', onClick: () => router.push(RUTA_CARRITO) } })
  }

  function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (nuevo?.agenda) reservarEnAgenda(nuevo, nuevo.agenda)
    else comprar(servicio)
  }

  /** Con oferta, primero se obtiene (o se usa el cupón que ya tiene) y Citas se abre con él: así se paga el precio que se vio. */
  function reservarEnAgenda({ servicio: nombre }: FichaDeCompra, agenda: NonNullable<FichaDeCompra['agenda']>) {
    const oferta = agenda.ofertas[variante.id]
    const citas = (cuponId?: string, sucursal = sucursalId) =>
      router.push(rutaDeReserva({ empresaSlug: companySlug, servicio: conVariantes ? `${nombre} (${variante.name})` : nombre, volver: agenda.volver, sucursalId: sucursal, nota, cuponId }))
    if (!oferta || oferta.cuponId) return citas(oferta?.cuponId)
    const sucursal = oferta.sucursales.length === 1 ? oferta.sucursales[0]!.id : sucursalId
    if (!oferta.sucursales.some((s) => s.id === sucursal)) {
      toast.error('Elige la sucursal donde vas a usar la oferta.')
      return
    }
    reservar(async () => {
      const r = await reclamarOferta({ dealId: oferta.dealId, sucursalId: sucursal, campaignId: agenda.campaignId })
      if (r.ok && r.vigente) return citas(r.pedidoId, sucursal)
      if (r.ok) {
        toast.error('Ya usaste esta oferta. Te enseñamos el precio normal.')
        router.refresh()
        return
      }
      if (r.sinSesion) return router.push(`/login?redirect=${encodeURIComponent(agenda.volver)}`)
      toast.error(r.error)
      if (r.requiereVehiculo && r.empresaId) {
        router.push(`/cliente/vehiculos/nuevo?empresa=${encodeURIComponent(r.empresaId)}&next=${encodeURIComponent(agenda.volver)}`)
      }
    })
  }

  if (nuevo) {
    const { agenda, obtener } = nuevo
    const alReservar = agenda?.ofertas[variante.id]
    // La oferta puede valer solo en algunas sucursales; con el cupón ya obtenido, la suya está elegida.
    const sucursales = alReservar ? alReservar.sucursales : nuevo.sucursales
    const precio = (v: OpcionVariante) => agenda?.ofertas[v.id]?.precio ?? (agenda ? undefined : v.precioConOferta) ?? v.price
    return (
      <form onSubmit={enviar} className="des-compra" aria-label={titulo}>
        {conVariantes && (
          <fieldset className="des-opciones">
            <legend className="sr-only">Opción</legend>
            {variantes.map((v) => (
              <label key={v.id} className="des-chip">
                <input type="radio" name="variante" value={v.id} checked={variante.id === v.id} onChange={() => setVarianteId(v.id)} disabled={!v.available} className="sr-only" />
                {v.name} · {precioCorto(precio(v), moneda)}
                {v.detalle ? ` · ${v.detalle}` : ''}
              </label>
            ))}
          </fieldset>
        )}
        {servicio ? (
          <>
            {/* Con «Obtener oferta» la sucursal se elige junto a su botón. */}
            {sucursales.length > 1 && !obtener ? (
              <label className="des-fl">
                Sucursal
                <select className="des-campo" value={sucursalId} onChange={(e) => setSucursalId(e.target.value)}>
                  <option value="">Elige una</option>
                  {sucursales.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nombre}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            {obtener ? null : (
              <label className="des-fl">
                ¿Algo que deban saber?
                <input className="des-campo" value={nota} onChange={(e) => setNota(e.target.value)} maxLength={150} placeholder="Opcional" autoComplete="off" />
              </label>
            )}
          </>
        ) : sucursales.length > 0 ? (
          <div className="des-op">
            <ShoppingBag aria-hidden />
            <b>Recoger</b>
            <span>{sucursales.map((s) => s.nombre).join(' · ')}</span>
          </div>
        ) : null}
        <div className={`des-abajo${!servicio && !obtener ? ' des-dos' : ''}`}>
          {obtener ? (
            obtener
          ) : servicio ? (
            <button type="submit" className="des-cta" disabled={reservando}>
              Reservar por {precioCorto(precio(variante), moneda)}
            </button>
          ) : (
            <>
              <button type="button" className="des-cta des-claro" onClick={() => comprar(true)}>
                Comprar
              </button>
              <button type="submit" className="des-cta">
                Agregar al carrito
              </button>
            </>
          )}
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
