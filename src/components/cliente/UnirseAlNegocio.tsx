'use client'

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, UserPlus } from 'lucide-react'
import { toast } from 'sonner'
import { FollowButton } from '@/components/public/FollowButton'
import { unirmeANegocio } from '@/modules/social/actions'

/**
 * La puerta para quien todavía no es cliente de un negocio.
 *
 * Quien no lo sigue ve «Seguir» (seguir une). Quien ya lo seguía de antes y no tiene ficha no puede ver ese botón: dice
 * «Siguiendo» y tocarlo lo dejaría de seguir; a esa persona se le ofrece unirse. En los dos casos se avisa qué datos ve
 * la empresa.
 */
export function UnirseAlNegocio({
  companyId,
  companyName,
  sigo,
  redirectTo,
}: {
  companyId: string
  companyName: string
  sigo: boolean
  redirectTo: string
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()

  if (!sigo) return <FollowButton companyId={companyId} companyName={companyName} redirectTo={redirectTo} />

  return (
    <div className="w-full sm:w-auto">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const res = await unirmeANegocio(companyId)
            if (res.error) {
              toast.error(res.error)
              return
            }
            router.refresh()
          })
        }
        className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-primary px-5 py-3 text-label-lg text-primary-foreground transition-colors duration-fast hover:bg-brand-primary-hover disabled:opacity-60 sm:w-auto"
      >
        {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <UserPlus className="h-4 w-4" aria-hidden />}
        Unirme
      </button>
      <p className="mt-1.5 max-w-xs text-caption text-muted-foreground">
        Al unirte, {companyName} podrá ver tu nombre, teléfono y correo.
      </p>
    </div>
  )
}
