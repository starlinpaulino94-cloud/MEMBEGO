import type { ReactNode } from 'react'
import Link from 'next/link'
import { ChevronRight, MapPin, ShoppingBag } from 'lucide-react'
import { Avatar } from '@/components/cliente/inicio-nuevo/TarjetaPortada'
import { TarjetaProducto } from '@/components/cliente/inicio-nuevo/Tarjeta'
import { ETIQUETA_TIPO } from '@/modules/catalog/formato'
import { ETIQUETA_DISPONIBILIDAD } from '@/modules/catalog/publico-nucleo'
import { rutaDeEmpresa, rutaDeOfertaMembego } from '@/modules/comercio/rutas'
import type { FichaDeItemDatos } from '@/modules/comercio/ficha-item'
import type { NegocioDeFicha } from '@/modules/descubrir/datos'
import { lineaDeNegocio } from '@/modules/descubrir/reglas'
import { precioCorto, type ProductoDelInicio } from '@/modules/home/inicio-nuevo'
import { Galeria } from './PiezasDeFicha'

/** La fila del negocio de la demo: su inicial o logo, nombre, calificación y ciudad. */
export function FilaDeNegocio({ negocio }: { negocio: NegocioDeFicha }) {
  return (
    <Link href={`/cliente/empresas/${negocio.slug}`} className="des-quien">
      <Avatar nombre={negocio.nombre} logo={negocio.logo} color={negocio.color} />
      <span className="des-x">
        <b>{negocio.nombre}</b>
        <span className="ini-mut">{lineaDeNegocio(negocio.nota, negocio.ciudad) || 'Ver la tienda'}</span>
      </span>
      <ChevronRight className="size-4 shrink-0" aria-hidden />
    </Link>
  )
}

/**
 * LA FICHA DE UN PRODUCTO O SERVICIO COMO LA DEMO: fotos arriba y la hoja blanca con negocio, nombre, precio, disponibilidad,
 * oferta, opciones y dónde recoger, con UN solo botón fijo abajo. Muestra lo mismo que `FichaDeItem`; no lo que la app no tiene
 * (estrellas del producto, opiniones, envío a domicilio, «Llega hoy»).
 */
export function FichaNueva({
  ficha,
  negocio,
  parecidos,
  compra,
}: {
  ficha: FichaDeItemDatos
  negocio: NegocioDeFicha | null
  parecidos: readonly ProductoDelInicio[]
  /** El formulario de compra (con su botón fijo). `null` si el negocio no recibe pedidos. */
  compra: ReactNode
}) {
  const { item, ofertaSlug, pedido, ofertas, mejorOferta, pct, agotado, servicio } = ficha
  const { comercial } = item
  const respaldo = `${rutaDeEmpresa('app', ofertaSlug ? (comercial.canje.slug ?? item.company.slug) : item.company.slug)}`
  const viva = mejorOferta && !agotado ? mejorOferta : null
  const unica = item.variants.length === 1 ? item.variants[0]! : null
  const precio = viva ? viva.precioAhora : item.priceFrom
  const antes = viva ? viva.precioAntes : (unica?.compareAtPrice ?? null)
  const etiqueta = viva ? (pct ? `-${pct} %` : viva.etiqueta) : ofertaSlug && comercial.modo !== 'MEMBEGO_GIFT' ? 'Precio Membego' : null
  const conCompra = Boolean(pedido?.habilitado) || Boolean(ofertaSlug)

  return (
    <div className="ini des des-ficha" data-sin-encabezado="ficha" data-oculta-barra={conCompra ? '' : undefined} data-modo-comercial={comercial.modo}>
      <Galeria fotos={item.images} nombre={item.name} respaldo={respaldo} />

      <div className="des-hoja">
        {!ofertaSlug && negocio ? <FilaDeNegocio negocio={negocio} /> : null}
        <h1>{item.name}</h1>

        {ofertaSlug ? (
          <div className="des-lineas">
            {comercial.etiqueta && <p data-testid="etiqueta-comercial">{comercial.etiqueta}</p>}
            <p data-testid="linea-vendedor">{comercial.lineaVendedor}</p>
            {comercial.lineaCanje && (
              <p data-testid="linea-canje">
                {comercial.canje.slug ? (
                  <>
                    Canje en <Link href={rutaDeEmpresa('app', comercial.canje.slug)} className="underline">{comercial.canje.nombre}</Link>
                  </>
                ) : (
                  comercial.lineaCanje
                )}
              </p>
            )}
            {comercial.lineaFinanciacion && <p data-testid="linea-financiacion">{comercial.lineaFinanciacion}</p>}
          </div>
        ) : comercial.lineaFinanciacion ? (
          <p className="des-lineas" data-testid="linea-financiacion">{comercial.lineaFinanciacion}</p>
        ) : null}

        <div className="des-precios" aria-label="Precio">
          {comercial.modo === 'MEMBEGO_GIFT' && !viva ? (
            <span className="des-precio" data-testid="precio-gratis">Gratis</span>
          ) : precio != null ? (
            <>
              <span className="des-precio">
                {item.hasVariants && !viva ? <span className="ini-mut des-desde">Desde </span> : null}
                {precioCorto(String(precio), item.currency)}
              </span>
              {antes != null && Number(antes) > Number(precio) ? (
                <s className="ini-old">
                  <span className="sr-only">Antes </span>
                  {precioCorto(String(antes), item.currency)}
                </s>
              ) : null}
              {etiqueta ? <span className="ini-tag">{etiqueta}</span> : null}
            </>
          ) : null}
        </div>

        <p className="des-estado">
          <span className="ini-mut">{ETIQUETA_TIPO[item.type]}</span>
          <b data-estado={item.disponibilidad}>{ETIQUETA_DISPONIBILIDAD[item.disponibilidad]}</b>
        </p>

        {viva ? (
          <section className="des-aviso des-amarillo" aria-label="Oferta activa">
            <h2>
              {viva.paraTi ? <span className="ini-tag" data-membego="">Para ti</span> : null} {viva.title}
            </h2>
            {viva.description && <p>{viva.description}</p>}
            <ul>
              <li>Ahorras {precioCorto(viva.ahorro, viva.currency)}.{ofertas.length > 1 ? ` Hay ${ofertas.length} ofertas sobre este ítem; esta es la mejor.` : ''}</li>
              <li>El precio de oferta vale para una unidad{item.hasVariants ? ` de «${viva.variantName}»` : ''}, una vez por persona: se aplica solo en tu carrito.</li>
              <li>Desde que haces el pedido tienes {viva.voucherDays} días para recogerlo a ese precio.</li>
              {viva.endsAt && <li>Oferta vigente hasta el {new Date(viva.endsAt).toLocaleDateString('es-DO', { day: 'numeric', month: 'long', timeZone: 'America/Santo_Domingo' })}.</li>}
              {viva.soloClientesNuevos && <li>Solo para quienes aún no han visitado este negocio.</li>}
              {viva.quedan !== null && <li>{viva.quedan === 1 ? 'Queda 1' : `Quedan ${viva.quedan}`}</li>}
            </ul>
          </section>
        ) : null}

        {ficha.notaOferta && !agotado && (
          <p className="des-aviso" data-testid="nota-oferta">
            {ficha.notaOferta}
          </p>
        )}

        {item.description && <p className="des-texto">{item.description}</p>}

        {item.categories.length > 0 && (
          <ul className="des-etiquetas">
            {item.categories.map((c) => (
              <li key={c.slug}>{c.name}</li>
            ))}
          </ul>
        )}

        {/* Con compra, las opciones son los botones del formulario; sin ella, la lista. */}
        {item.hasVariants && !compra ? (
          <>
            <h2 className="des-sec">Opciones</h2>
            <ul className="des-c des-lista-enlaces">
              {item.variants.map((v) => (
                <li key={v.id} className="des-enlace">
                  <span className="des-x">
                    <b>{v.name}</b>
                    {Object.keys(v.attributes).length > 0 && Object.values(v.attributes).join(' · ') !== v.name ? (
                      <span className="ini-mut">{Object.values(v.attributes).join(' · ')}</span>
                    ) : null}
                  </span>
                  <span className="des-der">
                    <span>
                      {v.compareAtPrice ? <s className="ini-old">{precioCorto(v.compareAtPrice, item.currency)}</s> : null}{' '}
                      <b>{precioCorto(v.price, item.currency)}</b>
                    </span>
                    <span className="ini-mut">{ETIQUETA_DISPONIBILIDAD[v.disponibilidad]}</span>
                  </span>
                </li>
              ))}
            </ul>
          </>
        ) : null}

        {compra}

        {pedido?.habilitado && pedido.sucursales.length > 0 ? (
          <div className="des-op">
            {servicio ? <MapPin aria-hidden /> : <ShoppingBag aria-hidden />}
            <b>{servicio ? 'Se atiende en' : 'Recoger'}</b>
            <span>{pedido.sucursales.map((s) => s.nombre).join(' · ')}</span>
            {!servicio ? <span className="ini-mut">Se recoge en la sucursal con tu QR</span> : null}
          </div>
        ) : null}

        {ofertaSlug ? (
          <div className="des-abajo">
            <Link href={rutaDeOfertaMembego('app', ofertaSlug)} className="des-cta">
              Ver la oferta y comprar
            </Link>
          </div>
        ) : null}
      </div>

      {parecidos.length > 0 ? (
        <section className="des-parecidos" aria-labelledby="des-parecidos">
          <h2 id="des-parecidos" className="des-sec">
            También te puede gustar
          </h2>
          <div className="ini-rail">
            {parecidos.map((p) => (
              <TarjetaProducto key={p.id} p={p} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  )
}
