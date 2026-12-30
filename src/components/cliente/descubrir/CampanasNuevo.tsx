import Link from 'next/link'
import { Check } from 'lucide-react'
import { Foto } from '@/components/cliente/inicio/Modulo'
import { TarjetaProducto } from '@/components/cliente/inicio-nuevo/Tarjeta'
import { rutaDeCampana, rutaDeOfertaMembego } from '@/modules/comercio/rutas'
import { precioCorto, type ProductoDelInicio } from '@/modules/home/inicio-nuevo'
import { RUTA_CUPONES_CLIENTE } from '@/modules/supply-v2/core/catalogo'
import type { campanaPublicaPorCodigo, campanasPublicas } from '@/modules/supply-v2/campaigns/queries'
import { Vacio } from './ExplorarNuevo'
import { Titulo } from './Titulo'

type Campana = Awaited<ReturnType<typeof campanasPublicas>>[number]
type CampanaEntera = NonNullable<Awaited<ReturnType<typeof campanaPublicaPorCodigo>>>

const OTRO_PUBLICO = 'Para otro grupo de clientes'

/** La rebaja llega como «20 %» o como un monto pelado («400.00»): al monto se le pone su moneda. */
const rebajaDe = (rebaja: string, moneda: string) => `-${rebaja.endsWith('%') ? rebaja : precioCorto(rebaja, moneda)}`

/** Las campañas con las fotos grandes de la demo. La que no tiene ninguna foto que enseñar no sale aquí; su enlace directo sí abre. */
export function CampanasNuevo({ campanas }: { campanas: Campana[] }) {
  const conFoto = campanas.filter((c) => c.fotoUrl)
  return (
    <div className="ini des" data-sin-encabezado="campanas">
      <Titulo texto="Campañas" volver="/cliente/promociones" />
      <div className="des-pad" data-testid="campanas-publicas">
        {conFoto.length === 0 ? <Vacio texto="No hay campañas activas ahora mismo" href="/cliente/promociones" accion="Ver promociones" /> : null}
        {conFoto.map((c) => (
          <Link key={c.id} href={rutaDeCampana('app', c.code)} className="des-edi" data-testid="campana-publica">
            <Foto src={c.fotoUrl} nombre={c.name} sizes="(min-width: 64rem) 30rem, 100vw" className="des-edi-foto" />
            <h2 data-testid="campana-publica-nombre">{c.name}</h2>
            <span>{c.paraTi === false ? OTRO_PUBLICO : c.description || c.empresas.join(' · ')}</span>
          </Link>
        ))}
      </div>
    </div>
  )
}

type OfertaDeCampana = CampanaEntera['ofertas'][number]

/** Cada oferta de la campaña con la tarjeta de producto. Se compra en su propia ficha, así que el botón también la abre. */
const comoProducto = (o: OfertaDeCampana): ProductoDelInicio => ({
  id: o.slug,
  nombre: o.titulo,
  negocio: o.proveedor,
  empresaSlug: '',
  categorias: [],
  imagen: o.imagenUrl,
  href: rutaDeOfertaMembego('app', o.slug),
  precio: Number(o.salePrice) > 0 ? precioCorto(o.salePrice, o.currency) : 'Gratis',
  monto: null,
  antes: null,
  etiqueta: o.rebaja ? rebajaDe(o.rebaja, o.currency) : null,
  servicio: false,
  varianteId: null,
})

export function CampanaNueva({ c }: { c: CampanaEntera }) {
  // La fecha ya se dice arriba, con sus palabras.
  const condiciones = c.condiciones.filter((t) => !(c.endsAt && t.startsWith('Válida hasta el ')))
  return (
    <div className="ini des" data-sin-encabezado="campana">
      <Titulo texto="Campaña" volver="/cliente/campanas" />
      <div className="des-pad des-estrecho">
        {c.fotoUrl ? <Foto src={c.fotoUrl} nombre={c.name} sizes="(min-width: 64rem) 40rem, 100vw" className="des-foto" /> : null}
        <div className="des-datos">
          <h2 data-testid="campana-ficha-nombre">{c.name}</h2>
          {c.description && <p>{c.description}</p>}
          {c.endsAt && (
            <p className="ini-mut">Vence el {new Intl.DateTimeFormat('es-DO', { day: 'numeric', month: 'long', timeZone: 'America/Santo_Domingo' }).format(new Date(c.endsAt))}</p>
          )}
          {c.paraTi === false && <p className="des-aviso des-amarillo">Esta campaña es para otro grupo de clientes.</p>}
        </div>

        <h2 className="des-sec">Productos que participan</h2>
        <div className="ini-mas" data-testid="campana-ficha-ofertas">
          {c.ofertas.map((o) => (
            <TarjetaProducto key={o.slug} p={comoProducto(o)} />
          ))}
        </div>

        {condiciones.length > 0 && <h2 className="des-sec">Condiciones</h2>}
        <ul className="des-c des-condiciones" hidden={condiciones.length === 0} data-testid="campana-ficha-condiciones">
          {condiciones.map((t) => (
            <li key={t}>
              <Check aria-hidden />
              {t}
            </li>
          ))}
        </ul>
        <Link href={RUTA_CUPONES_CLIENTE} className="des-cta des-claro">
          Ver mis cupones
        </Link>
      </div>
    </div>
  )
}
