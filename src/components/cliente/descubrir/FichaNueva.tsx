import type { ReactNode } from 'react'
import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { Avatar } from '@/components/cliente/inicio-nuevo/TarjetaPortada'
import { TarjetaProducto } from '@/components/cliente/inicio-nuevo/Tarjeta'
import { BarraAlBajar } from '@/components/cliente/pedidos/BarraAlBajar'
import { ETIQUETA_DISPONIBILIDAD } from '@/modules/catalog/publico-nucleo'
import { rutaDeEmpresa, rutaDeOfertaMembego } from '@/modules/comercio/rutas'
import type { FichaDeItemDatos } from '@/modules/comercio/ficha-item'
import { porcentajeDeAhorro } from '@/modules/comercio/vitrina'
import type { CuponVivo } from '@/modules/deals/cupon-reserva'
import { MAX_MAS_DE, type NegocioDeFicha, type Parecidos } from '@/modules/descubrir/datos'
import { precioCorto } from '@/modules/home/inicio-nuevo'
import { Galeria } from './PiezasDeFicha'
import { Vitrina } from './Vitrina'

/** La fila del negocio de la demo: su inicial o logo, nombre, calificación y ciudad. */
export function FilaDeNegocio({ negocio }: { negocio: NegocioDeFicha }) {
  return (
    <Link href={`/cliente/empresas/${negocio.slug}`} className="des-quien">
      <Avatar nombre={negocio.nombre} logo={negocio.logo} color={negocio.color} />
      <span className="des-x">
        <b>{negocio.nombre}</b>
        <span className="ini-mut">{[negocio.nota ? `${negocio.nota.toFixed(1)} de 5` : 'Tienda nueva', negocio.ciudad].filter(Boolean).join(' · ')}</span>
      </span>
      <ChevronRight className="size-4 shrink-0" aria-hidden />
    </Link>
  )
}

const fecha = (iso: string) => new Date(iso).toLocaleDateString('es-DO', { day: 'numeric', month: 'long', timeZone: 'America/Santo_Domingo' })
/** Con menos de seis, la demo avisa en rojo. */
const POCOS = 6

/**
 * LA FICHA DE UN PRODUCTO O SERVICIO COMO LA DEMO: fotos arriba y la hoja blanca con negocio, nombre, precio, condiciones, opciones
 * y dónde recoger, con los botones fijos abajo. No muestra lo que la app no tiene (estrellas y opiniones del producto, envío
 * a domicilio).
 */
export function FichaNueva({
  ficha,
  negocio,
  parecidos,
  compra,
  porCarrito,
  cupon = null,
  corazon,
}: {
  ficha: FichaDeItemDatos
  negocio: NegocioDeFicha | null
  parecidos: Parecidos | null
  /** Las opciones y los botones fijos. `null` si no hay nada que comprar, reservar ni obtener. */
  compra: ReactNode
  /** El precio de oferta se aplica solo en el carrito; si no, se obtiene como cupón. */
  porCarrito: boolean
  /** La oferta de este servicio que la persona ya obtuvo y no ha usado: ese es su precio. */
  cupon?: CuponVivo | null
  /** El corazón, ya con lo que la persona tiene guardado. */
  corazon: ReactNode
}) {
  const { item, ofertaSlug, mejorOferta, pct, agotado } = ficha
  const { comercial } = item
  const respaldo = `${rutaDeEmpresa('app', ofertaSlug ? (comercial.canje.slug ?? item.company.slug) : item.company.slug)}`
  const suCupon = agotado ? null : cupon
  const viva = mejorOferta && !agotado && !suCupon ? mejorOferta : null
  const unica = item.variants.length === 1 ? item.variants[0]! : null
  const precio = suCupon ? suCupon.precio : viva ? viva.precioAhora : item.priceFrom
  const antes = suCupon ? suCupon.precioAntes : viva ? viva.precioAntes : (unica?.compareAtPrice ?? null)
  const rebaja = suCupon ? porcentajeDeAhorro({ precioAntes: suCupon.precioAntes, precioAhora: suCupon.precio }) : null
  const etiqueta = suCupon ? (rebaja ? `-${rebaja} %` : null) : viva ? (pct ? `-${pct} %` : viva.etiqueta) : ofertaSlug && comercial.modo !== 'MEMBEGO_GIFT' ? 'Precio Membego' : null
  // Condiciones que cambian lo que la persona recibe: no se omiten, van en el aviso de la demo.
  const condiciones = viva
    ? [
        viva.description && viva.description !== item.description ? viva.description : null,
        item.hasVariants ? `Vale para la opción «${viva.variantName}».` : null,
        viva.soloClientesNuevos ? 'Solo para quienes aún no han visitado este negocio.' : null,
        `Tienes ${viva.voucherDays} días para ${ficha.servicio ? 'usarlo' : 'recogerlo'} a este precio.`,
      ].filter((c): c is string => Boolean(c))
    : []

  return (
    <div className="ini des des-ficha" data-sin-encabezado="ficha" data-oculta-barra={compra || ofertaSlug ? '' : undefined} data-modo-comercial={comercial.modo}>
      <Galeria fotos={item.images} nombre={item.name} respaldo={respaldo} corazon={corazon} />
      <BarraAlBajar texto={item.name} desde={264} />

      <div className="des-hoja">
        {!ofertaSlug && negocio ? <FilaDeNegocio negocio={negocio} /> : null}
        <h1>{item.name}</h1>

        <div className="des-precios" aria-label="Precio">
          {comercial.modo === 'MEMBEGO_GIFT' && !viva ? (
            <span className="des-precio" data-testid="precio-gratis">Gratis</span>
          ) : precio != null ? (
            <>
              <span className="des-precio">
                {item.hasVariants && !viva && !suCupon ? <span className="ini-mut des-desde">Desde </span> : null}
                {precioCorto(String(precio), item.currency)}
              </span>
              {antes != null && Number(antes) > Number(precio) ? (
                <s className="ini-old">
                  <span className="sr-only">Antes </span>
                  {precioCorto(String(antes), item.currency)}
                </s>
              ) : null}
              {etiqueta ? (
                <span className="ini-tag" data-membego={etiqueta === 'Precio Membego' ? '' : undefined}>
                  {etiqueta}
                </span>
              ) : null}
            </>
          ) : null}
        </div>

        <p className="des-estado">
          {viva && viva.quedan !== null && viva.quedan < POCOS ? <b data-estado="AGOTADO">{viva.quedan === 1 ? 'Queda 1' : `Quedan ${viva.quedan}`}</b> : null}
          <b className="des-fin" data-estado={item.disponibilidad}>
            {ETIQUETA_DISPONIBILIDAD[item.disponibilidad]}
          </b>
        </p>

        {ofertaSlug ? (
          <dl className="des-c des-caja">
            <div data-testid="linea-vendedor">
              <dt>Vende</dt>
              <dd>{comercial.vendedor.nombre}</dd>
            </div>
            <div data-testid="linea-canje">
              <dt>Se usa en</dt>
              <dd>{comercial.canje.slug ? <Link href={rutaDeEmpresa('app', comercial.canje.slug)}>{comercial.canje.nombre}</Link> : comercial.canje.nombre}</dd>
            </div>
          </dl>
        ) : null}
        {comercial.lineaFinanciacion ? (
          <p className="ini-mut des-nota" data-testid="linea-financiacion">
            {comercial.lineaFinanciacion}
          </p>
        ) : null}

        {viva ? (
          <>
            <p className="ini-mut des-nota">
              {viva.endsAt ? `Este precio vale hasta el ${fecha(viva.endsAt)}, una vez por persona.` : 'Este precio vale una vez por persona.'}
              {porCarrito ? ' Se aplica solo en el carrito.' : ''}
            </p>
            <div className="des-aviso des-amarillo">
              {condiciones.map((c) => (
                <p key={c}>{c}</p>
              ))}
            </div>
          </>
        ) : null}
        {suCupon ? (
          <p className="des-aviso des-amarillo" data-testid="cupon-obtenido">
            Ya tienes esta oferta{item.hasVariants ? ` para «${suCupon.opcion}»` : ''}. Vale hasta el {fecha(suCupon.vence.toISOString())}, una sola vez.
          </p>
        ) : null}
        {ficha.notaOferta && !agotado ? (
          <p className="des-aviso" data-testid="nota-oferta">
            {ficha.notaOferta}
          </p>
        ) : null}

        {item.description && <p className="des-texto des-texto-ficha">{item.description}</p>}

        {/* Sin nada que comprar aquí, las opciones se leen con su precio. */}
        {item.hasVariants && !compra ? (
          <ul className="des-chips des-varias">
            {item.variants.map((v) => (
              <li key={v.id} className="des-chip">
                {v.name} · {precioCorto(v.price, item.currency)}
              </li>
            ))}
          </ul>
        ) : null}

        {compra}

        {ofertaSlug ? (
          <div className="des-abajo">
            <Link href={rutaDeOfertaMembego('app', ofertaSlug)} className="des-cta">
              Ver la oferta y comprar
            </Link>
          </div>
        ) : null}
      </div>

      {parecidos && parecidos.delNegocio.length > 1 ? (
        <section className="des-mas-de" aria-labelledby="des-mas-de">
          <h2 id="des-mas-de">Más de {item.company.name}</h2>
          <div className="ini-rail">
            {parecidos.delNegocio.slice(0, MAX_MAS_DE).map((p) => (
              <TarjetaProducto key={p.id} p={p} />
            ))}
          </div>
        </section>
      ) : null}
      {parecidos ? <Vitrina titulo="También te puede gustar" productos={parecidos.otros} /> : null}
    </div>
  )
}
