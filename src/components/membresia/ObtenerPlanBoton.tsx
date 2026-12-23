'use client'

import { useActionState, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Car, Loader2 } from 'lucide-react'
import { obtenerPlan, type ObtenerState } from '@/modules/membresia/compra-directa-actions'
import { CompraEnHoja } from '@/components/cliente/CompraEnHoja'
import { Button } from '@/components/ui/button'

/**
 * «Obtener»: compra ESE plan sin salir de la pantalla y abre ahí mismo la hoja de pago. En un carwash sin vehículo pide
 * antes el tipo, con un toque y con el precio de cada uno; si ya tiene carro en otro negocio, lo ofrece.
 */
export function ObtenerPlanBoton({
  planId,
  etiqueta = 'Obtener',
  variant = 'default',
}: {
  planId: string
  etiqueta?: string
  variant?: 'default' | 'outline'
}) {
  const router = useRouter()
  const [state, formAction, pending] = useActionState<ObtenerState, FormData>(obtenerPlan, {})
  // La respuesta cuya hoja ya se cerró: cada envío trae una nueva, así que «Obtener» la vuelve a abrir.
  const [cerrada, setCerrada] = useState<ObtenerState | null>(null)
  const compra = state.membershipId && state !== cerrada ? state.membershipId : null
  const elegir = state.elegirVehiculo

  return (
    <>
      <form action={formAction} className="w-full">
        <input type="hidden" name="planId" value={planId} />
        {elegir ? (
          <fieldset className="space-y-2" disabled={pending}>
            <legend className="mb-2 flex items-center gap-2 text-small font-semibold text-foreground">
              <Car className="h-4 w-4 text-primary" aria-hidden /> ¿Qué tipo de vehículo tienes?
            </legend>
            {elegir.mio && (
              <label className="flex min-h-11 items-center gap-2 text-small text-foreground">
                <input type="checkbox" name="reusarVehiculoId" value={elegir.mio.id} defaultChecked className="h-4 w-4" />
                Usar tu {elegir.mio.etiqueta}
              </label>
            )}
            {elegir.tipos.map((t) => (
              <Button
                key={t.id}
                type="submit"
                name="tipoVehiculoId"
                value={t.id}
                variant="outline"
                className="min-h-12 w-full justify-between rounded-full px-4"
              >
                <span>{t.nombre}</span>
                <span className="tabular-nums">{t.precioTexto}</span>
              </Button>
            ))}
          </fieldset>
        ) : (
          <Button type="submit" variant={variant} className="min-h-12 w-full rounded-full" disabled={pending}>
            {pending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />}
            {etiqueta}
          </Button>
        )}
        {state.error && (
          <p className="mt-2 text-small text-destructive" role="alert">
            {state.error}
          </p>
        )}
      </form>
      <CompraEnHoja
        membershipId={compra}
        onCerrar={() => {
          setCerrada(state)
          router.refresh()
        }}
      />
    </>
  )
}
