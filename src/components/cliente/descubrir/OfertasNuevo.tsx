import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { Foto } from '@/components/cliente/inicio/Modulo'
import { formatDescuento } from '@/lib/promociones'
import { precioCorto } from '@/modules/home/inicio-nuevo'
import type { PlanConEmpresa } from '@/modules/marketplace/queries'
import type { PromotionPublic } from '@/modules/marketplace/types'
import { Titulo } from './Titulo'

export type PestanaDeOfertas = 'descuento' | 'promociones' | 'membresias'

const TITULOS: Record<PestanaDeOfertas, string> = { descuento: 'Con descuento hoy', promociones: 'Promociones', membresias: 'Membresías' }

const PESTANAS: readonly [PestanaDeOfertas, string, string][] = [
  ['descuento', 'Con descuento', '/cliente/explorar?ver=ofertas'],
  ['promociones', 'Promociones', '/cliente/promociones'],
  ['membresias', 'Membresías', '/cliente/promociones?ver=membresias'],
]

/** El título y las tres pestañas de «Ofertas» de la demo. */
export function CabeceraDeOfertas({ activa }: { activa: PestanaDeOfertas }) {
  return (
    <>
      <Titulo texto={TITULOS[activa]} volver="/cliente/explorar" />
      <nav aria-label="Tipo de oferta" className="des-tabs">
        {PESTANAS.map(([id, nombre, href]) => (
          <Link key={id} href={href} replace aria-current={activa === id ? 'page' : undefined}>
            {nombre}
          </Link>
        ))}
      </nav>
    </>
  )
}

/** Lo que dice la etiqueta amarilla de una promoción: su precio si se compra, o su descuento. */
function etiquetaDe(p: PromotionPublic): string | null {
  if (p.venta) return p.venta.agotada ? 'Agotada' : p.venta.precio > 0 ? precioCorto(p.venta.precio.toFixed(2), 'DOP') : 'Gratis'
  return p.descuento ? formatDescuento(p.descuento, p.tipo) : null
}

/** Una promoción como tarjeta grande de la demo. */
export function PromocionGrande({ p }: { p: PromotionPublic }) {
  const etiqueta = etiquetaDe(p)
  return (
    <Link href={`/cliente/promociones/${p.id}`} className="des-edi" data-sin-foto={p.imagenUrl ? undefined : ''}>
      {p.imagenUrl ? <Foto src={p.imagenUrl} nombre={p.titulo} sizes="(min-width: 64rem) 30rem, 100vw" className="des-edi-foto" /> : null}
      <h2>{p.titulo}</h2>
      <span className="des-edi-pie">
        <span>{p.company.name}</span>
        {etiqueta ? <span className="ini-tag">{etiqueta}</span> : null}
      </span>
    </Link>
  )
}

/** Los planes de todos los negocios, con su precio de catálogo. Se contratan en la tienda de cada uno. */
export function PlanesDeNegocios({ planes }: { planes: readonly PlanConEmpresa[] }) {
  if (planes.length === 0) {
    return (
      <div className="ini-vacio">
        <h2 className="des-sec">Todavía no hay membresías publicadas</h2>
      </div>
    )
  }
  return (
    <ul className="des-lista-c">
      {planes.map((p) => (
        <li key={p.id}>
          <Link href={`/cliente/empresas/${p.company.slug}#membresias`} className="des-c">
            <span className="des-plan">
              <Foto src={p.imagenUrl ?? p.company.logoUrl} nombre={p.nombre} sizes="3.125rem" className="des-mini" />
              <span className="des-x">
                <b>{p.nombre}</b>
                <span className="ini-mut">{p.company.name}</span>
              </span>
              <span className="des-der">
                <b className="ini-pr">{precioCorto(p.precio.toFixed(2), p.company.moneda ?? 'DOP')}</b>
                <span className="ini-mut">{p.vigenciaDias === 30 ? 'al mes' : `por ${p.vigenciaDias} días`}</span>
              </span>
            </span>
            {p.beneficios.length > 0 || p.descripcion ? <span className="des-desc">{p.beneficios.length > 0 ? `${p.beneficios.join('. ')}.` : p.descripcion}</span> : null}
          </Link>
        </li>
      ))}
    </ul>
  )
}

/** La lista de enlaces al final de «Promociones». */
export function MasDeOfertas() {
  return (
    <div className="des-c des-lista-enlaces">
      <Link href="/cliente/campanas" className="des-enlace">
        <span className="des-x">Campañas</span>
        <ChevronRight aria-hidden />
      </Link>
    </div>
  )
}
