import type { ReactNode } from 'react'
import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { rutaDeItem } from '@/modules/comercio/rutas'
import type { OfertaPublica } from '@/modules/deals/publico-nucleo'
import type { NegocioDeFicha } from '@/modules/descubrir/datos'
import { SIN_TU_PRECIO, type TarjetaDeDescuento } from '@/modules/descubrir/reglas'
import { precioCorto } from '@/modules/home/inicio-nuevo'
import { FilaDeNegocio } from './FichaNueva'
import { Galeria } from './PiezasDeFicha'

const hasta = (iso: string) => new Date(iso).toLocaleDateString('es-DO', { day: 'numeric', month: 'long', timeZone: 'America/Santo_Domingo' })

/** El detalle de una oferta como la ficha de la demo, con «Obtener oferta» fijo abajo. Mismos precios y condiciones que hoy. */
export function OfertaNueva({
  oferta: o,
  tarjeta,
  negocio,
  accion,
}: {
  oferta: OfertaPublica
  /** Lo mismo que se ve en la lista: su foto de respaldo y, si el precio de oferta no es el suyo, el porqué. */
  tarjeta: TarjetaDeDescuento | undefined
  negocio: NegocioDeFicha | null
  accion: ReactNode
}) {
  const antes = Number(o.precioAntes)
  const ahora = Number(o.precioAhora)
  const porcentaje = antes > ahora ? Math.round((1 - ahora / antes) * 100) : 0
  const foto = o.imageUrl ?? tarjeta?.imagen ?? null

  return (
    <article className="ini des des-ficha" data-sin-encabezado="oferta" data-oculta-barra="" data-modo-comercial={o.comercial.modo} aria-label={o.title}>
      <Galeria fotos={foto ? [foto] : []} nombre={o.itemName} respaldo="/cliente/explorar?ver=ofertas" />
      <div className="des-hoja">
        {negocio ? <FilaDeNegocio negocio={negocio} /> : null}
        <h1>{o.title}</h1>
        {o.title !== o.itemName || o.variantName !== o.itemName ? (
          <p className="ini-mut">
            {o.itemName}
            {o.variantName !== o.itemName ? ` · ${o.variantName}` : ''}
          </p>
        ) : null}
        {o.comercial.lineaFinanciacion && (
          <p className="des-lineas" data-testid="linea-financiacion">
            {o.comercial.lineaFinanciacion}
          </p>
        )}
        <div className="des-precios" aria-label="Precio">
          <span className="des-precio">{precioCorto(o.precioAhora, o.currency)}</span>
          {antes > ahora ? (
            <s className="ini-old">
              <span className="sr-only">Antes </span>
              {precioCorto(o.precioAntes, o.currency)}
            </s>
          ) : null}
          {o.paraTi ? (
            <span className="ini-tag" data-membego="">
              Para ti
            </span>
          ) : null}
          <span className="ini-tag">{porcentaje > 0 ? `-${porcentaje} %` : o.etiqueta}</span>
        </div>
        {tarjeta?.nota ? <p className="des-aviso">{tarjeta.nota === SIN_TU_PRECIO ? `${SIN_TU_PRECIO}.` : tarjeta.nota}</p> : null}

        <section className="des-aviso des-amarillo" aria-label="Condiciones de la oferta">
          <ul>
            <li>{o.etiqueta}.</li>
            <li>Tu cupón vale {o.voucherDays} días para canjearlo en el negocio.</li>
            {o.endsAt && <li>Hasta el {hasta(o.endsAt)}.</li>}
            {o.soloClientesNuevos && <li>Solo para quienes aún no han visitado este negocio.</li>}
            {o.quedan !== null && <li>{o.quedan === 1 ? 'Queda 1' : `Quedan ${o.quedan}`}</li>}
          </ul>
        </section>

        {o.description && <p className="des-texto">{o.description}</p>}

        <Link href={rutaDeItem('app', o.empresa.slug, o.itemSlug)} className="des-c des-enlace">
          <span className="des-x">Ver {o.itemName}</span>
          <ChevronRight aria-hidden />
        </Link>

        <div className="des-abajo">{accion}</div>
      </div>
    </article>
  )
}
