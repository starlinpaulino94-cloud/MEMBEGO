import { formatearMonto } from '@/modules/orders/formato'
import type { RenglonPublico } from '@/modules/checkout/service'

/** La rebaja de un renglón del carrito (o por qué la que se anuncia no aplica). Igual en el carrito y al pagar. */
export function OfertaDelRenglon({ renglon, moneda }: { renglon: RenglonPublico; moneda: string }) {
  if (renglon.oferta) {
    return (
      <p className="text-sm font-medium text-primary" data-testid="renglon-oferta">
        Oferta «{renglon.oferta.titulo}»: −{formatearMonto(renglon.oferta.ahorro, moneda)} en 1 unidad
      </p>
    )
  }
  if (!renglon.notaOferta) return null
  return (
    <p className="text-sm text-muted-foreground" data-testid="renglon-nota-oferta">
      {renglon.notaOferta}
    </p>
  )
}
