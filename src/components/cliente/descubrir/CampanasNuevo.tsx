import Link from 'next/link'
import { CalendarClock, ChevronRight, Clock, Store, Users } from 'lucide-react'
import { rutaDeCampana, rutaDeOfertaMembego } from '@/modules/comercio/rutas'
import { RUTA_CUPONES_CLIENTE } from '@/modules/supply-v2/core/catalogo'
import type { campanaPublicaPorCodigo, campanasPublicas } from '@/modules/supply-v2/campaigns/queries'
import { precioCorto } from '@/modules/home/inicio-nuevo'
import { Titulo } from './Titulo'

type Campana = Awaited<ReturnType<typeof campanasPublicas>>[number]
type CampanaEntera = NonNullable<Awaited<ReturnType<typeof campanaPublicaPorCodigo>>>

/** La rebaja llega como «20 %» o como un monto pelado («400.00»): al monto se le pone su moneda. */
const rebajaDe = (rebaja: string, moneda: string) => `−${rebaja.endsWith('%') ? rebaja : precioCorto(rebaja, moneda)}`

/**
 * Las campañas con el diseño nuevo, solo dentro de la app. Lleva lo mismo que `ListaDeCampanas` y `FichaDeCampana` (que la
 * landing sigue usando); las campañas no tienen foto, así que su tarjeta grande es de color.
 */
export function CampanasNuevo({ campanas }: { campanas: Campana[] }) {
  return (
    <div className="ini des" data-sin-encabezado="campanas">
      <Titulo texto="Campañas" volver="/cliente/promociones" />
      <div className="des-pad des-estrecho">
        <p className="des-texto">Promociones por tiempo limitado en los comercios de la red. Cada oferta se compra como siempre; la promoción se aplica en el checkout.</p>
        <Link href={RUTA_CUPONES_CLIENTE} className="des-chip des-suelto" data-testid="link-mis-cupones">
          Mis cupones
        </Link>
        {campanas.length === 0 ? (
          <div className="ini-vacio">
            <h2 className="des-sec">No hay campañas activas ahora mismo</h2>
            <p>Cuando Membego publique una campaña, la verás aquí con los comercios y los productos que participan.</p>
            <Link href="/cliente/promociones" className="ini-pill">
              Ver promociones
            </Link>
          </div>
        ) : (
          <ul className="des-lista-c" data-testid="campanas-publicas">
            {campanas.map((c) => (
              <li key={c.id} data-testid="campana-publica">
                <Link href={rutaDeCampana('app', c.code)} className="des-edi" data-sin-foto="">
                  <h2 data-testid="campana-publica-nombre">{c.name}</h2>
                  {c.description && <p>{c.description}</p>}
                  <span className="des-edi-pie">
                    <span>{c.empresas.join(' · ')}</span>
                    {c.paraTi === false && (
                      <span className="ini-tag" data-testid="campana-otro-publico">
                        Para otro grupo de clientes
                      </span>
                    )}
                  </span>
                </Link>
                <ul className="des-c des-lista-enlaces">
                  {c.ofertas.slice(0, 6).map((o) => (
                    <li key={o.slug}>
                      <Link href={rutaDeOfertaMembego('app', o.slug)} className="des-enlace" data-testid="campana-publica-oferta">
                        <span className="des-x">
                          <b>{o.titulo}</b>
                          <span className="ini-mut">
                            {o.proveedor} · {precioCorto(o.salePrice, o.currency)}
                            {o.exigeCupon ? ' · con código' : ''}
                          </span>
                        </span>
                        {o.rebaja && <span className="ini-tag">{rebajaDe(o.rebaja, o.currency)}</span>}
                        <ChevronRight aria-hidden />
                      </Link>
                    </li>
                  ))}
                </ul>
                <ul className="des-condiciones" data-testid="campana-condiciones">
                  {c.condiciones.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

export function CampanaNueva({ c }: { c: CampanaEntera }) {
  return (
    <div className="ini des" data-sin-encabezado="campana">
      <Titulo texto="Campaña" volver="/cliente/campanas" />
      <div className="des-pad des-estrecho">
        <div className="des-edi" data-sin-foto="">
          <h2 data-testid="campana-ficha-nombre">{c.name}</h2>
          {c.description && <p>{c.description}</p>}
          <span className="des-edi-pie">
            <span>{c.code}</span>
          </span>
        </div>
        <ul className="des-c des-datos-campana">
          <li>
            <Store aria-hidden /> {c.empresas.join(' · ')}
          </li>
          {c.endsAt && (
            <li>
              <CalendarClock aria-hidden /> Válida hasta {new Intl.DateTimeFormat('es-DO', { dateStyle: 'medium', timeZone: 'America/Santo_Domingo' }).format(new Date(c.endsAt))}
            </li>
          )}
          {c.horario && (
            <li>
              <Clock aria-hidden /> Solo de {c.horario}
            </li>
          )}
          {c.paraTi === false && (
            <li>
              <Users aria-hidden /> Esta campaña es para otro grupo de clientes.
            </li>
          )}
        </ul>

        <h2 className="des-sec">Productos que participan</h2>
        <ul className="des-c des-lista-enlaces" data-testid="campana-ficha-ofertas">
          {c.ofertas.map((o) => (
            <li key={o.slug}>
              <Link href={rutaDeOfertaMembego('app', o.slug)} className="des-enlace" data-testid="campana-ficha-oferta">
                <span className="des-x">
                  <b>{o.titulo}</b>
                  <span className="ini-mut">
                    {o.proveedor} · {o.producto}
                  </span>
                  {o.exigeCupon && <span className="ini-mut">Pide su código en el checkout</span>}
                </span>
                <span className="des-der">
                  <b>{precioCorto(o.salePrice, o.currency)}</b>
                  {o.rebaja && <span className="ini-tag">{rebajaDe(o.rebaja, o.currency)}</span>}
                </span>
                <ChevronRight aria-hidden />
              </Link>
            </li>
          ))}
        </ul>

        <h2 className="des-sec">Condiciones</h2>
        <ul className="des-condiciones" data-testid="campana-ficha-condiciones">
          {c.condiciones.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
        <Link href={RUTA_CUPONES_CLIENTE} className="des-cta des-claro">
          Ver mis cupones
        </Link>
      </div>
    </div>
  )
}
