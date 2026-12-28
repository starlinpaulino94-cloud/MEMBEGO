import Link from 'next/link'
import type { OfertaPublica } from '@/modules/deals/publico-nucleo'
import { formatearPrecio } from '@/modules/catalog/formato'
import { porcentajeDeDescuento } from '@/modules/home/tarjetas-cortas'
import { Foto, Modulo } from './Modulo'

/**
 * «Con descuento hoy»: las ofertas vivas sobre el catálogo, en un carril, con el
 * porcentaje, el precio de ahora y el de antes. La tarjeta abre la oferta, y
 * allí está el botón para obtenerla. Sin ofertas, el bloque no se pinta.
 */
export function VibeComercio({ ofertas }: { ofertas: readonly OfertaPublica[] }) {
  if (ofertas.length === 0) return null
  return (
    <Modulo id="inicio-descuentos" titulo="Con descuento hoy" enlace={{ href: '/cliente/explorar?ver=ofertas', texto: 'Ver más descuentos' }}>
      <ul className="relative no-scrollbar -mr-3.5 flex gap-2.5 overflow-x-auto pr-3.5">
        {ofertas.map((o) => {
          const porcentaje = porcentajeDeDescuento(o.precioAntes, o.precioAhora)
          return (
            <li key={o.id} className="w-44 shrink-0 sm:w-48">
              <Link href={`/cliente/ofertas/${o.id}`} className="block rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-primary">
                <Foto src={o.imageUrl} nombre={o.itemName} sizes="11rem" className="aspect-square w-full rounded-xl" />
                {porcentaje > 0 ? (
                  <span className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-destructive">
                    <span className="rounded bg-destructive px-1.5 py-0.5 font-bold text-white">-{porcentaje}%</span>
                    Oferta
                  </span>
                ) : null}
                <span className="mt-1 flex flex-wrap items-baseline gap-x-1.5 tabular-nums">
                  <span className="text-base font-bold text-foreground">{formatearPrecio(o.precioAhora, o.currency)}</span>
                  <span className="text-xs text-muted-foreground line-through">
                    <span className="sr-only">Antes </span>
                    {formatearPrecio(o.precioAntes, o.currency)}
                  </span>
                </span>
                <span className="line-clamp-2 text-sm leading-snug text-foreground">{o.title}</span>
                <span className="line-clamp-1 text-xs text-muted-foreground">{o.empresa.name}</span>
                {o.comercial.lineaFinanciacion ? (
                  <span className="line-clamp-2 text-xs text-primary" data-testid="linea-financiacion">
                    {o.comercial.lineaFinanciacion}
                  </span>
                ) : null}
              </Link>
            </li>
          )
        })}
      </ul>
    </Modulo>
  )
}
