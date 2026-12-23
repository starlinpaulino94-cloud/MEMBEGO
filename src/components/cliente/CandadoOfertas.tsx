import type { ReactNode } from 'react'
import { Lock } from 'lucide-react'

/**
 * Las ofertas que un negocio reserva a sus clientes, vistas por quien aún no lo es: solo CUÁNTAS hay. Ni título ni foto.
 */
export function CandadoOfertas({ cantidad, sigo, children }: { cantidad: number; sigo: boolean; children: ReactNode }) {
  const quienes = sigo ? 'para clientes de este negocio' : 'para quienes siguen este negocio'
  return (
    <div className="mt-4 rounded-lg border border-dashed border-primary/40 bg-brand-primary-soft p-5 text-center">
      <Lock className="mx-auto h-6 w-6 text-primary" aria-hidden />
      <p className="mt-2 text-label-lg text-foreground">
        {cantidad === 1 ? `1 oferta solo ${quienes}` : `${cantidad} ofertas solo ${quienes}`}
      </p>
      <div className="mt-3 flex justify-center">{children}</div>
    </div>
  )
}
