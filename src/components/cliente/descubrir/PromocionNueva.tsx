import type { ReactNode } from 'react'
import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { SavePromoButton } from '@/components/cliente/SavePromoButton'
import { Avatar } from '@/components/cliente/inicio-nuevo/TarjetaPortada'
import { PromotionViewTracker } from '@/components/marketplace/PromotionViewTracker'
import { SharePromocionMenu } from '@/components/public/SharePromocionMenu'
import type { NegocioDeFicha } from '@/modules/descubrir/datos'
import { precioCorto, type ProductoDelInicio } from '@/modules/home/inicio-nuevo'
import type { getResenasEmpresa } from '@/modules/marketplace/cached'
import type { PromotionPublic } from '@/modules/marketplace/types'
import { Titulo } from './Titulo'
import { Vitrina } from './Vitrina'

const fecha = (d: Date | string) =>
  new Date(d).toLocaleDateString('es-DO', { timeZone: 'America/Santo_Domingo', year: 'numeric', month: 'long', day: 'numeric' })

/** El detalle de una promoción como la demo: foto con el corazón, datos, precio, botón, compartir, opiniones y «Más de…». */
export function PromocionNueva({
  promotion,
  retorno,
  comprarSlot,
  negocio,
  resenas,
  guardada,
  masDelNegocio,
}: {
  promotion: PromotionPublic
  retorno?: string
  comprarSlot: ReactNode
  negocio: NegocioDeFicha | null
  resenas: Awaited<ReturnType<typeof getResenasEmpresa>>
  guardada: boolean
  masDelNegocio: readonly ProductoDelInicio[]
}) {
  const { venta } = promotion
  const vencida = Boolean(promotion.vigenciaHasta && new Date(promotion.vigenciaHasta) < new Date())
  // Sin duplicados y sin huecos: portada y arte adicional.
  const fotos = [...(promotion.imagenUrl ? [promotion.imagenUrl] : []), ...(promotion.imagenes ?? [])].filter((f, i, todas) => todas.indexOf(f) === i)
  const vence = promotion.vigenciaHasta ? `${vencida ? 'Venció' : 'Vence'} el ${fecha(promotion.vigenciaHasta)}.` : 'Sin fecha de vencimiento.'

  return (
    <div className="ini des" data-sin-encabezado="promocion">
      <PromotionViewTracker promocionId={promotion.id} />
      <Titulo texto="Promoción" volver={retorno ?? '/cliente/promociones'} />
      <div className="des-pad des-estrecho">
        <div className="des-foto-caja">
          {fotos.length > 0 ? (
            <div className="des-arte" tabIndex={fotos.length > 1 ? 0 : undefined} role={fotos.length > 1 ? 'group' : undefined} aria-label={fotos.length > 1 ? `Fotos de ${promotion.titulo}` : undefined}>
              {fotos.map((f, i) => (
                // El arte se ve entero, a su proporción: suele llevar texto y recortarlo lo estropea.
                // eslint-disable-next-line @next/next/no-img-element -- la proporción no se conoce por adelantado
                <img key={f} src={f} alt={i === 0 ? promotion.titulo : ''} />
              ))}
            </div>
          ) : (
            <div className="des-arte des-sin-foto des-arte-vacio" aria-hidden />
          )}
          <SavePromoButton promocionId={promotion.id} guardada={guardada} nuevo />
        </div>

        <div className="des-c des-datos">
          <h2>{promotion.titulo}</h2>
          {promotion.descripcion && <p className="des-texto">{promotion.descripcion}</p>}
          <p className="ini-mut des-nota">
            {vence}
            {venta?.limitePorCliente === 1 ? ' Una vez por persona.' : ''}
          </p>
          {negocio ? (
            <Link href={`/cliente/empresas/${negocio.slug}`} className="des-quien">
              <Avatar nombre={negocio.nombre} logo={negocio.logo} color={negocio.color} />
              <b className="des-x">{negocio.nombre}</b>
              <ChevronRight className="des-flecha" aria-hidden />
            </Link>
          ) : null}
        </div>

        {!vencida && venta ? (
          <div className="des-c des-cuanto">
            <span>{venta.precio > 0 ? 'Precio' : 'Gratis'}</span>
            {venta.precio > 0 ? <b className="ini-pr">{precioCorto(venta.precio.toFixed(2), 'DOP')}</b> : null}
            {venta.usosPorCompra > 1 ? <span className="ini-mut">Incluye {venta.usosPorCompra} usos</span> : null}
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

        <h2 className="des-sec">Lo que dicen de {promotion.company.name}</h2>
        {resenas.comentarios.slice(0, 2).map((r) => (
          <div key={r.id} className="des-c">
            <b>{r.autor}</b> <span className="ini-mut des-desde">{r.rating} de 5</span>
            <p className="des-texto">{r.comentario}</p>
          </div>
        ))}
        {resenas.comentarios.length === 0 ? <p className="ini-mut">Aún no hay opiniones escritas.</p> : null}
      </div>
      <Vitrina titulo={`Más de ${promotion.company.name}`} productos={masDelNegocio} />
    </div>
  )
}
