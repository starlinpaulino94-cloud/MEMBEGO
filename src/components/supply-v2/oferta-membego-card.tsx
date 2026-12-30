import Link from 'next/link'
import Image from 'next/image'
import { Sparkles } from 'lucide-react'
import { formatPrice } from '@/lib/format'
import type { MarketplaceSupplyOffer } from '@/modules/supply-v2/marketplace/read-model'

function dinero(n: string, moneda: string): string {
  return `${moneda === 'DOP' ? 'RD$' : `${moneda} `}${Number(n).toLocaleString('es-DO', { minimumFractionDigits: 0 })}`
}

/**
 * MEMBEGO SUPPLY · tarjeta pública de una oferta Membego (§19).
 * Solo lo que el cliente necesita: producto, proveedor, precio regular,
 * precio Membego y ahorro. Nunca costos ni lotes.
 */
export function OfertaMembegoCard({ oferta }: { oferta: MarketplaceSupplyOffer }) {
  return (
    <Link href={oferta.href} className="group flex flex-col overflow-hidden rounded-2xl border border-border/70 bg-card shadow-sm transition hover:shadow-premium" data-testid="oferta-membego-card" data-modo-comercial={oferta.comercial.modo}>
      <div className="relative flex aspect-square items-center justify-center bg-primary/10 text-primary">
        {oferta.image ? (
          <Image src={oferta.image} alt="" fill sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw" className="object-cover" />
        ) : (
          <Sparkles className="h-10 w-10" aria-hidden />
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-4">
        <span className="inline-flex w-fit items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-caption font-semibold text-primary" data-testid="etiqueta-comercial">
          {oferta.comercial.etiqueta}{oferta.comercial.modo === 'MEMBEGO_GIFT' ? '' : ` · −${oferta.discountPercentage} %`}
        </span>
        <p className="text-h4 group-hover:underline">{oferta.title}</p>
        <p className="text-caption text-muted-foreground" data-testid="linea-vendedor">{oferta.comercial.lineaVendedor}</p>
        <p className="text-caption text-muted-foreground" data-testid="linea-canje">{oferta.comercial.lineaCanje}</p>
        {oferta.comercial.modo === 'MEMBEGO_GIFT' ? (
          <p className="mt-auto pt-2 text-h3 text-success" data-testid="oferta-card-precio">GRATIS</p>
        ) : (
          <>
            <div className="mt-auto flex items-baseline gap-2 pt-2">
              <span className="text-h3 tabular-nums" data-testid="oferta-card-precio">{formatPrice(oferta.salePrice, { moneda: oferta.currency })}</span>
              <span className="text-caption text-muted-foreground line-through tabular-nums">{formatPrice(oferta.publicPrice, { moneda: oferta.currency })}</span>
            </div>
            <p className="text-caption text-success">Ahorras {dinero(oferta.savings, oferta.currency)}</p>
          </>
        )}
      </div>
    </Link>
  )
}
