import type { ReactNode } from 'react'
import Link from 'next/link'
import { PromotionViewTracker } from '@/components/marketplace/PromotionViewTracker'
import { SharePromocionMenu } from '@/components/public/SharePromocionMenu'
import { formatDescuento, PROMO_TIPO_LABEL } from '@/lib/promociones'
import type { NegocioDeFicha } from '@/modules/descubrir/datos'
import { precioCorto } from '@/modules/home/inicio-nuevo'
import type { getResenasEmpresa } from '@/modules/marketplace/cached'
import type { PromotionPublic } from '@/modules/marketplace/types'
import { FilaDeNegocio } from './FichaNueva'
import { Titulo } from './Titulo'

const fecha = (d: Date | string) =>
  new Date(d).toLocaleDateString('es-DO', { timeZone: 'America/Santo_Domingo', year: 'numeric', month: 'long', day: 'numeric' })

/** El detalle de una promoción como la demo. Lleva todo lo de `PromotionDetail`: galería, datos, compra, compartir y reseñas. */
export function PromocionNueva({
  promotion,
  retorno,
  comprarSlot,
  negocio,
  resenas,
}: {
  promotion: PromotionPublic
  retorno?: string
  comprarSlot: ReactNode
  negocio: NegocioDeFicha | null
  resenas: Awaited<ReturnType<typeof getResenasEmpresa>>
}) {
  const vencida = Boolean(promotion.vigenciaHasta && new Date(promotion.vigenciaHasta) < new Date())
  // Sin duplicados y sin huecos: portada y arte adicional.
  const fotos = [...(promotion.imagenUrl ? [promotion.imagenUrl] : []), ...(promotion.imagenes ?? [])].filter((f, i, todas) => todas.indexOf(f) === i)

  return (
    <div className="ini des" data-sin-encabezado="promocion">
      <PromotionViewTracker promocionId={promotion.id} />
      <Titulo texto="Promoción" volver={retorno ?? '/cliente/promociones'} />
      <div className="des-pad des-estrecho">
        {fotos.length > 0 ? (
          <div className="des-arte" tabIndex={fotos.length > 1 ? 0 : undefined} role={fotos.length > 1 ? 'group' : undefined} aria-label={fotos.length > 1 ? `Fotos de ${promotion.titulo}` : undefined}>
            {fotos.map((f, i) => (
              // El arte se ve entero, a su proporción: suele llevar texto y recortarlo lo estropea.
              // eslint-disable-next-line @next/next/no-img-element -- la proporción no se conoce por adelantado
              <img key={f} src={f} alt={i === 0 ? promotion.titulo : ''} />
            ))}
          </div>
        ) : null}

        <div className="des-c des-datos">
          <h2>{promotion.titulo}</h2>
          {promotion.descripcion && <p className="des-texto">{promotion.descripcion}</p>}
          <p className="des-etiquetas">
            {promotion.paraTi ? <span className="ini-tag" data-membego="">Para ti</span> : null}
            {promotion.descuento ? <span className="ini-tag">{formatDescuento(promotion.descuento, promotion.tipo)}</span> : null}
            <span>{PROMO_TIPO_LABEL[promotion.tipo] ?? promotion.tipo}</span>
            {promotion.codigo ? <span>Código {promotion.codigo}</span> : null}
            {promotion.isFeatured ? <span>Destacada</span> : null}
            {promotion.tags.map((t) => (
              <span key={t}>#{t}</span>
            ))}
          </p>
          <p className="ini-mut">
            {promotion.vigenciaDesde ? `Desde el ${fecha(promotion.vigenciaDesde)}. ` : ''}
            {promotion.vigenciaHasta ? `${vencida ? 'Venció' : 'Vence'} el ${fecha(promotion.vigenciaHasta)}.` : 'Sin fecha de vencimiento.'}
          </p>
          {negocio ? <FilaDeNegocio negocio={negocio} /> : null}
        </div>

        {!vencida && promotion.venta ? (
          <div className="des-c des-cuanto">
            <span>{promotion.venta.precio > 0 ? 'Precio' : 'Gratis'}</span>
            {promotion.venta.precio > 0 ? <b className="ini-pr">{precioCorto(promotion.venta.precio.toFixed(2), 'DOP')}</b> : null}
            {promotion.venta.usosPorCompra > 1 ? <span className="ini-mut">Incluye {promotion.venta.usosPorCompra} usos</span> : null}
          </div>
        ) : null}

        {!vencida &&
          (comprarSlot ?? (
            <Link href={`/cliente/empresas/${promotion.company.slug}`} className="des-cta">
              {promotion.company.tienePlanes === false ? 'Ver empresa' : 'Ver empresa y sus planes'}
            </Link>
          ))}

        <div className="des-compartir">
          <SharePromocionMenu promocionId={promotion.id} slug={promotion.slug} titulo={promotion.titulo} companyName={promotion.company.name} />
        </div>

        {resenas.total > 0 ? (
          <section aria-labelledby="des-resenas">
            <h2 id="des-resenas" className="des-sec">
              Reseñas de clientes de {promotion.company.name}
            </h2>
            <p className="ini-mut">
              {resenas.promedio !== null ? `${resenas.promedio.toFixed(1)} de 5 · ` : ''}
              {resenas.total.toLocaleString('es-DO')} {resenas.total === 1 ? 'reseña' : 'reseñas'}
              {resenas.comentarios.length === 0 ? ', todavía sin comentarios escritos' : ''}
            </p>
            <ul className="des-lista-c">
              {resenas.comentarios.map((r) => (
                <li key={r.id} className="des-c">
                  <p className="des-resena-de">
                    <b>{r.autor}</b>
                    <span>{r.rating} de 5</span>
                  </p>
                  <p className="des-texto">{r.comentario}</p>
                  <p className="ini-mut">{new Date(r.fecha).toLocaleDateString('es-DO', { timeZone: 'America/Santo_Domingo', year: 'numeric', month: 'long' })}</p>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <p className="ini-mut">
          {promotion.viewCount} vistas · {promotion.shareCount} compartidas
        </p>
      </div>
    </div>
  )
}
