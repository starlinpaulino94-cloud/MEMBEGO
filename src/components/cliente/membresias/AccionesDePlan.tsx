'use client'

import { useState, useTransition, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { solicitarCambioPlan } from '@/modules/membresia/actions'
import { obtenerPlan } from '@/modules/membresia/compra-directa-actions'
import { precioDePlan } from '@/modules/membresia/pantalla-nueva'

const SIN_CONEXION = 'No se pudo completar. Revisa tu conexión e intenta de nuevo.'

export interface TipoConPrecio {
  readonly id: string
  readonly nombre: string
  readonly precio: number
}

/**
 * El precio, lo que trae y «Unirme por RD$X». Donde se cobra por vehículo, el tipo se elige aquí y el precio cambia con él: el
 * botón siempre dice lo que se va a pagar. Al unirse, la compra queda creada y se pasa a «Completar pago».
 */
export function UnirmeAlPlan({
  planId,
  precio,
  moneda,
  cada,
  verbo,
  vehiculos,
  children,
}: {
  planId: string
  precio: number
  moneda: string | null
  cada: string
  verbo: 'Unirme' | 'Renovar'
  vehiculos: { readonly tipos: readonly TipoConPrecio[]; readonly mio: { id: string; etiqueta: string } | null } | null
  children: ReactNode
}) {
  const router = useRouter()
  const [ocupado, empezar] = useTransition()
  const [tipo, setTipo] = useState(vehiculos?.tipos[0]?.id ?? null)
  const [usarElMio, setUsarElMio] = useState(true)
  const elegido = vehiculos?.tipos.find((t) => t.id === tipo)
  const total = precioDePlan(elegido?.precio ?? precio, moneda)

  const unirme = () =>
    empezar(async () => {
      const datos = new FormData()
      datos.set('planId', planId)
      if (elegido) datos.set('tipoVehiculoId', elegido.id)
      if (elegido && vehiculos?.mio && usarElMio) datos.set('reusarVehiculoId', vehiculos.mio.id)
      const r = await obtenerPlan({}, datos).catch(() => ({ error: SIN_CONEXION, membershipId: undefined, elegirVehiculo: undefined }))
      if (r.membershipId) {
        router.push(`/membresia/${r.membershipId}`)
        return
      }
      // Sin error y sin compra: hoy hace falta el tipo de vehículo y al abrir la página no hacía falta. Se vuelve a leer.
      toast.error(r.error ?? 'Dinos qué vehículo tienes.')
      router.refresh()
    })

  return (
    <>
      <p className="mem-precio" aria-live="polite">
        <b className="ini-pr">{total}</b> {cada}
      </p>
      {children}
      {vehiculos ? (
        <fieldset className="mem-vehiculo" disabled={ocupado}>
          <legend>¿Qué vehículo tienes?</legend>
          <div className="des-opciones">
            {vehiculos.tipos.map((t) => (
              <label key={t.id} className="des-chip">
                <input type="radio" name="tipo" className="sr-only" checked={t.id === tipo} onChange={() => setTipo(t.id)} />
                {t.nombre}
              </label>
            ))}
          </div>
          <p className="ini-mut">El precio depende del tamaño. La placa te la pedimos antes de tu primera visita.</p>
          {vehiculos.mio ? (
            <label className="cue-permiso">
              <input type="checkbox" checked={usarElMio} onChange={(e) => setUsarElMio(e.target.checked)} />
              Es tu {vehiculos.mio.etiqueta}
            </label>
          ) : null}
        </fieldset>
      ) : null}
      <Button className="des-cta" loading={ocupado} disabled={ocupado} onClick={unirme}>
        {verbo} por {total}
      </Button>
    </>
  )
}

/** Pide el cambio (el servidor decide si se puede y cuánto falta) y pasa a pagarlo. */
export function CambiarDePlan({ membershipId, planId }: { membershipId: string; planId: string }) {
  const router = useRouter()
  const [ocupado, empezar] = useTransition()
  const cambiar = () =>
    empezar(async () => {
      const datos = new FormData()
      datos.set('membershipId', membershipId)
      datos.set('planId', planId)
      const r = await solicitarCambioPlan({}, datos).catch(() => ({ error: SIN_CONEXION, success: false }))
      if (r.success) router.push(`/membresia/${membershipId}?pagar=1`)
      else {
        toast.error(r.error ?? SIN_CONEXION)
        router.refresh()
      }
    })
  return (
    <Button className="des-cta" loading={ocupado} disabled={ocupado} onClick={cambiar}>
      Cambiar a este plan
    </Button>
  )
}
