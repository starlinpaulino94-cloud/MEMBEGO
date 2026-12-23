'use client'

import { useActionState, useEffect } from 'react'
import { Car, Loader2 } from 'lucide-react'
import { ponerPlacaEnMembresia, type PlacaState } from '@/modules/membresia/placa-actions'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

/** La placa que falta en una membresía comprada solo con el tipo de vehículo. La usan el cliente y el escáner. */
export function PonerPlaca({
  membershipId,
  ayuda,
  alGuardar,
}: {
  membershipId: string
  ayuda: string
  alGuardar?: () => void
}) {
  const [state, formAction, pending] = useActionState<PlacaState, FormData>(ponerPlacaEnMembresia, {})

  useEffect(() => {
    if (state.success) alGuardar?.()
  }, [state.success, alGuardar])

  if (state.success) {
    return (
      <p role="status" className="rounded-xl border border-success/25 bg-success-soft p-4 text-sm font-medium text-success">
        Placa guardada.
      </p>
    )
  }

  return (
    <form action={formAction} className="space-y-3 rounded-xl border border-warning/25 bg-warning/8 p-4">
      <input type="hidden" name="membershipId" value={membershipId} />
      <p className="flex items-start gap-2 text-sm text-foreground">
        <Car className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden /> {ayuda}
      </p>
      <div className="space-y-1.5">
        <Label htmlFor={`placa-${membershipId}`}>Placa</Label>
        <Input
          id={`placa-${membershipId}`}
          name="placa"
          placeholder="A123456"
          autoCapitalize="characters"
          autoComplete="off"
          required
          maxLength={14}
          className="h-12 uppercase"
        />
      </div>
      {state.error && (
        <p role="alert" className="text-small text-destructive">
          {state.error}
        </p>
      )}
      <Button type="submit" className="min-h-12 w-full rounded-full" disabled={pending}>
        {pending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />}
        Guardar placa
      </Button>
    </form>
  )
}
