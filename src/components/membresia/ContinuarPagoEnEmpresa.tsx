'use client'

import { useActionState } from 'react'
import { CreditCard, Loader2 } from 'lucide-react'
import { continuarPagoEnSuEmpresa } from '@/modules/membresia/compra-directa-actions'
import type { SeleccionState } from '@/modules/membresia/actions'
import { Button } from '@/components/ui/button'

/**
 * Una compra pendiente en un negocio que no es el activo: el pago con tarjeta solo se acepta dentro de ese negocio, así que
 * antes de ofrecerlo se pasa la sesión allí.
 */
export function ContinuarPagoEnEmpresa({
  objetivo,
  empresa,
}: {
  objetivo: { membershipId: string } | { compraId: string }
  empresa: string
}) {
  const [state, formAction, isPending] = useActionState<SeleccionState, FormData>(continuarPagoEnSuEmpresa, {})

  return (
    <form action={formAction} className="rounded-xl border border-primary/20 bg-brand-primary-soft/50 p-4">
      {Object.entries(objetivo).map(([campo, id]) => (
        <input key={campo} type="hidden" name={campo} value={id} />
      ))}
      <p className="text-small text-muted-foreground">Para pagar con tarjeta, continúa dentro de {empresa}.</p>
      <Button type="submit" className="mt-3 min-h-12 w-full rounded-full" disabled={isPending}>
        {isPending ? (
          <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
        ) : (
          <CreditCard className="mr-2 h-4 w-4" aria-hidden />
        )}
        Pagar con tarjeta
      </Button>
      {state.error && (
        <p className="mt-2 text-small text-destructive" role="alert">
          {state.error}
        </p>
      )}
    </form>
  )
}
