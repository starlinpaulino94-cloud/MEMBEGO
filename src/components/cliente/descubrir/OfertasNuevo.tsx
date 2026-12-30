import type { ReactNode } from 'react'
import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { Foto } from '@/components/cliente/inicio/Modulo'
import { SavePromoButton } from '@/components/cliente/SavePromoButton'
import { formatDescuento } from '@/lib/promociones'
import { precioCorto } from '@/modules/home/inicio-nuevo'
import type { PlanConEmpresa } from '@/modules/marketplace/queries'
import type { PromotionPublic } from '@/modules/marketplace/types'
import { Titulo } from './Titulo'

export type PestanaDeOfertas = 'descuento' | 'promociones' | 'membresias'

const TITULOS: Record<PestanaDeOfertas, string> = { descuento: 'Con descuento hoy', promociones: 'Promociones', membresias: 'Membresías' }

/** El título y las tres pestañas de «Ofertas» de la demo. Cambiar de pestaña conserva lo buscado y la categoría. */
export function CabeceraDeOfertas({ activa, q = '', categoria = '' }: { activa: PestanaDeOfertas; q?: string; categoria?: string }) {
  const con = (base: string, claveDeCategoria: string) => {
    const [ruta, consulta] = base.split('?')
    const qs = new URLSearchParams(consulta)
    if (q) qs.set('q', q)
    if (categoria) qs.set(claveDeCategoria, categoria)
    const s = qs.toString()
    return s ? `${ruta}?${s}` : ruta!
  }
  const pestanas: [PestanaDeOfertas, string, string][] = [
    ['descuento', 'Con descuento', con('/cliente/explorar?ver=ofertas', 'category')],
    ['promociones', 'Promociones', con('/cliente/promociones', 'categoria')],
    ['membresias', 'Membresías', '/cliente/promociones?ver=membresias'],
  ]
  return (
    <>
      <Titulo texto={TITULOS[activa]} volver="/cliente/explorar" />
      <nav aria-label="Tipo de oferta" className="des-tabs">
        {pestanas.map(([id, nombre, href]) => (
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

/** Una promoción como tarjeta grande de la demo. `children` es lo que va encima de la foto (el corazón de guardar). */
export function PromocionGrande({ p, href, children }: { p: PromotionPublic; href: string; children?: ReactNode }) {
  const etiqueta = etiquetaDe(p)
  return (
    <article className="des-edi-caja" aria-label={p.titulo}>
      <Link href={href} className="des-edi" data-sin-foto={p.imagenUrl ? undefined : ''}>
        {p.imagenUrl ? <Foto src={p.imagenUrl} nombre={p.titulo} sizes="(min-width: 64rem) 30rem, 100vw" className="des-edi-foto" /> : null}
        <h3>{p.titulo}</h3>
        <span className="des-edi-pie">
          <span>
            {p.company.name}
            {p.paraTi ? ' · Para ti' : ''}
          </span>
          {etiqueta ? <span className="ini-tag">{etiqueta}</span> : null}
        </span>
      </Link>
      {children}
    </article>
  )
}

/** Las promociones, como las tarjetas grandes de la demo. El corazón de guardar se conserva. */
export function PromocionesGrandes({ promociones, guardadasIds }: { promociones: readonly PromotionPublic[]; guardadasIds: ReadonlySet<string> }) {
  return (
    <div className="des-edis">
      {promociones.map((p) => (
        <PromocionGrande key={p.id} p={p} href={`/cliente/promociones/${p.id}`}>
          <SavePromoButton promocionId={p.id} guardada={guardadasIds.has(p.id)} />
        </PromocionGrande>
      ))}
    </div>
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
              <Foto src={p.imagenUrl ?? p.company.logoUrl} nombre={p.nombre} sizes="3.5rem" className="des-mini" />
              <span className="des-x">
                <b>{p.nombre}</b>
                <span className="ini-mut">{p.company.name}</span>
              </span>
              <span className="des-der">
                <b className="ini-pr">{precioCorto(p.precio.toFixed(2), p.company.moneda ?? 'DOP')}</b>
                <span className="ini-mut">{p.vigenciaDias === 30 ? 'al mes' : `por ${p.vigenciaDias} días`}</span>
              </span>
            </span>
            {p.descripcion ? <span className="des-desc">{p.descripcion}</span> : null}
          </Link>
        </li>
      ))}
    </ul>
  )
}

/** La lista de enlaces al final de «Promociones»: lo que la demo pone ahí. */
export function MasDeOfertas() {
  return (
    <div className="des-c des-lista-enlaces">
      {[
        ['/cliente/campanas', 'Campañas'],
        ['/cliente/bonos', 'Mis bonos y descuentos'],
      ].map(([href, nombre]) => (
        <Link key={href} href={href!} className="des-enlace">
          <span className="des-x">{nombre}</span>
          <ChevronRight aria-hidden />
        </Link>
      ))}
    </div>
  )
}
