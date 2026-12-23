'use client'

import { useActionState } from 'react'
import { Loader2 } from 'lucide-react'
import { elegirPlanDeCualquierEmpresa } from '@/modules/membresia/compra-directa-actions'
import type { SeleccionState } from '@/modules/membresia/actions'
import { Button } from '@/components/ui/button'

/** «Elegir este plan»: compra ESTE plan en su negocio y deja a la persona en la pantalla de pago. */
export function ElegirPlanBoton({ planId, vehiculoId }: { planId: string; vehiculoId?: string | null }) {
  const [state, formAction, isPending] = useActionState<SeleccionState, FormData>(elegirPlanDeCualquierEmpresa, {})

  return (
    <form action={formAction} className="flex-1">
      <input type="hidden" name="planId" value={planId} />
      {vehiculoId && <input type="hidden" name="vehiculoId" value={vehiculoId} />}
      <Button type="submit" className="min-h-12 w-full rounded-full" disabled={isPending}>
        {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />}
        Elegir este plan
      </Button>
      {state.error && (
        <p className="mt-2 text-small text-destructive" role="alert">
          {state.error}
        </p>
      )}
    </form>
  )
}
