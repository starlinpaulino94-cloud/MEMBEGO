import type { ReactNode } from 'react'
import Link from 'next/link'
import { CalendarDays, Check, ChevronLeft, ChevronRight, Compass, Star } from 'lucide-react'
import { Foto } from '@/components/cliente/inicio/Modulo'
import { TarjetaProducto } from '@/components/cliente/inicio-nuevo/Tarjeta'
import { enlaceParaCompartir, enlacesDeEmpresa, TIPO_LABEL, type CompanyProfileProps } from '@/components/marketplace/CompanyProfile'
import { ResenasSection } from '@/components/marketplace/ResenasSection'
import { SucursalesSection } from '@/components/marketplace/SucursalesSection'
import { ShareButton } from '@/components/public/ShareButton'
import { formatPrice } from '@/lib/format'
import type { ItemPublicoResumen } from '@/modules/catalog/publico-nucleo'
import { rutaDeExcursion, rutaDeItem, rutaDeOfertaMembego } from '@/modules/comercio/rutas'
import { separarCatalogo } from '@/modules/comercio/vitrina'
import { tarjetasDeDescuento } from '@/modules/descubrir/datos'
import { aProductoDelInicio, type ProductoDelInicio } from '@/modules/home/inicio-nuevo'
import { cargarProductos } from '@/modules/home/inicio-nuevo-datos'
import { opcionesDePedidoPublico } from '@/modules/orders/publico'
import { PromocionGrande } from './OfertasNuevo'
import { PestanasDeTienda } from './PestanasDeTienda'
import { TarjetaDescuento } from './TarjetaDescuento'

interface EnTienda {
  readonly p: ProductoDelInicio
  readonly nota: string | null
  readonly sinBoton: boolean
}

/**
 * Lo que vende el negocio, como las tarjetas de la demo y con el precio de QUIEN MIRA (la misma cuenta que el carrito).
 * Conserva lo que la tarjeta de hoy dice y la demo no dibuja: agotado, pocas unidades, regalo y ofertas de Membego.
 */
async function productosDeLaTienda(catalogo: readonly ItemPublicoResumen[], slug: string): Promise<EnTienda[]> {
  if (catalogo.length === 0) return []
  const [conPrecio, pedido] = await Promise.all([cargarProductos({ ids: catalogo.map((i) => i.id) }), opcionesDePedidoPublico(slug)])
  const porId = new Map(conPrecio.map((p) => [p.id, p]))
  const { productos, servicios } = separarCatalogo([...catalogo])
  return [...servicios, ...productos].map((item) => {
    const base =
      porId.get(item.id) ??
      aProductoDelInicio({ ...item, varianteId: null, opciones: 2, categorias: [] }, rutaDeItem('app', item.company.slug, item.slug), null)
    const { comercial } = item
    const agotado = item.disponibilidad === 'AGOTADO'
    const deMembego = item.origen === 'SUPPLY' && !!item.ofertaSlug
    return {
      p: {
        ...base,
        href: deMembego ? rutaDeOfertaMembego('app', item.ofertaSlug!) : base.href,
        negocio: (deMembego && comercial.lineaCanje) || item.company.name,
        precio: comercial.modo === 'MEMBEGO_GIFT' ? 'Gratis' : base.precio,
        etiqueta: agotado ? 'Agotado' : (comercial.etiqueta ?? base.etiqueta),
        varianteId: agotado || !pedido.habilitado ? null : base.varianteId,
      },
      nota: comercial.lineaFinanciacion ?? (item.disponibilidad === 'POCAS_UNIDADES' ? 'Pocas unidades' : null),
      sinBoton: agotado,
    }
  })
}

const conRetorno = (href: string, retorno?: string) => (retorno ? `${href}?retorno=${encodeURIComponent(retorno)}` : href)

/**
 * LA TIENDA DE UN NEGOCIO, igual a la demo: portada, hoja con el logo y «Seguir», y pestañas Productos, Membresías,
 * Opiniones y Más. Recibe lo mismo que el perfil de hoy (`CompanyProfile` en la app) y no quita nada de él.
 */
export async function TiendaNueva({
  company,
  stats,
  planes,
  promotions,
  posts,
  prefs,
  resenas = null,
  resenaFormSlot,
  sucursales,
  sucursalActiva,
  planesCta,
  promoRetorno,
  backHref,
  backLabel,
  ctaSlot,
  accionDePlan,
  relacionSlot,
  candado,
  hrefCita,
  excursiones = [],
  catalogo = [],
  ofertas = [],
  ranuraSeguir = null,
}: CompanyProfileProps) {
  const [vitrina, descuentos] = await Promise.all([productosDeLaTienda(catalogo, company.slug), tarjetasDeDescuento(ofertas)])
  const actividades = excursiones.filter((e) => !e.todasFechasPasadas)
  const { contactLinks, socialLinks } = enlacesDeEmpresa(company)
  const enlaces = [...contactLinks, ...socialLinks]
  const lugar = [company.ciudad, company.provincia, company.pais].filter(Boolean).join(', ')
  const nota = stats?.averageRating != null && Number(stats.averageRating) > 0 ? Number(stats.averageRating).toFixed(1) : null
  const miembros = stats?.totalMembers ?? 0
  const cuantas = promotions.length + ofertas.length
  const hayOfertas = cuantas > 0 || !!candado
  const hayEnProductos = hayOfertas || posts.beneficios.length > 0 || vitrina.length > 0 || actividades.length > 0
  const hayResenas = !!resenas && (resenas.total > 0 || !!resenaFormSlot)
  const popular = planes.length > 1 ? Math.floor(planes.length / 2) : -1
  // Llegando desde el mapa, o si falta un paso (registrar el vehículo), el botón de planes se ve de entrada; si no, vive en
  // su pestaña, como el resto de las membresías.
  const ctaArriba = !!sucursalActiva || planesCta?.gating === true

  const productos = (
    <>
      {hayOfertas ? (
        <section id="ofertas" className="tie-seccion" aria-labelledby="tie-ofertas">
          <h2 id="tie-ofertas" className="des-sec">
            Ofertas
          </h2>
          {candado}
          {promotions.length > 0 ? (
            <div className="des-edis">
              {promotions.map((p) => (
                <PromocionGrande key={p.id} p={p} href={conRetorno(`/cliente/promociones/${p.id}`, promoRetorno)} />
              ))}
            </div>
          ) : null}
          {descuentos.length > 0 ? (
            <div className="ini-mas des-sin-borde">
              {descuentos.map((t) => (
                <TarjetaDescuento key={t.id} t={t} />
              ))}
            </div>
          ) : null}
        </section>
      ) : null}

      {posts.beneficios.length > 0 ? (
        <section id="beneficios" className="tie-seccion" aria-labelledby="tie-beneficios">
          <h2 id="tie-beneficios" className="des-sec">
            Beneficios para miembros
          </h2>
          {posts.beneficios.map((b) => (
            <div key={b.id} className="des-c">
              <h3>{b.titulo}</h3>
              <p className="ini-mut">{b.contenido}</p>
            </div>
          ))}
        </section>
      ) : null}

      {vitrina.length > 0 ? (
        <section id="catalogo" className="tie-seccion" aria-labelledby="tie-catalogo">
          <h2 id="tie-catalogo" className="des-sec">
            Productos y servicios
          </h2>
          <div className="ini-mas des-sin-borde">
            {vitrina.map((v) => (
              <TarjetaProducto key={v.p.id} p={v.p} nota={v.nota} sinBoton={v.sinBoton} />
            ))}
          </div>
        </section>
      ) : null}

      {actividades.length > 0 ? (
        <section id="excursiones" className="tie-seccion" aria-labelledby="tie-actividades">
          <h2 id="tie-actividades" className="des-sec">
            Actividades
          </h2>
          {actividades.map((e) => {
            const detalle = [e.categoria, e.duracionMin ? `${e.duracionMin} min` : null, e.ubicacion].filter(Boolean).join(' · ')
            const fila = (
              <>
                {e.portadaUrl ? (
                  <Foto src={e.portadaUrl} nombre={e.nombre} sizes="3.5rem" className="des-mini" />
                ) : (
                  <span className="des-mini des-sin-foto" aria-hidden>
                    <Compass />
                  </span>
                )}
                <span className="des-x">
                  <b>{e.nombre}</b>
                  {detalle ? <span className="ini-mut">{detalle}</span> : null}
                  {e.precioDesde != null ? <span className="ini-pr">Desde {formatPrice(e.precioDesde, { moneda: e.moneda })}</span> : null}
                </span>
              </>
            )
            return e.agotadaGlobal ? (
              <div key={e.id} className="des-c des-plan" data-agotada="">
                {fila}
                <span className="ini-tag">Agotada</span>
              </div>
            ) : (
              <Link key={e.id} href={rutaDeExcursion('app', company.slug, e.slug)} className="des-c des-plan tie-fila">
                {fila}
                <ChevronRight className="tie-flecha" aria-hidden />
              </Link>
            )
          })}
        </section>
      ) : null}

      {hayEnProductos ? null : (
        <div className="ini-vacio">
          <p className="ini-mut">Pronto verás sus productos</p>
        </div>
      )}
    </>
  )

  const membresias = (
    <section id="membresias" className="tie-seccion" aria-label="Membresías">
      {planes.length === 0 ? (
        <div className="ini-vacio">
          <p className="ini-mut">Esta tienda no tiene membresías</p>
        </div>
      ) : (
        <ul className="des-lista-c">
          {planes.map((plan, i) => (
            <li key={plan.id} className="des-c tie-plan">
              <span className="des-plan">
                <Foto src={company.bannerUrl ?? company.logoUrl} nombre={plan.nombre} sizes="3.5rem" className="des-mini" />
                <span className="des-x">
                  <h3>{plan.nombre}</h3>
                  <span className="ini-mut">
                    {plan.esIlimitado ? 'Usos ilimitados' : `${plan.lavadosIncluidos} usos incluidos`} · Vigencia: {plan.vigenciaDias} días
                  </span>
                </span>
                <span className="des-der">
                  <b className="ini-pr">{formatPrice(plan.precio, prefs)}</b>
                  <span className="ini-mut">{plan.vigenciaDias === 30 ? 'al mes' : `por ${plan.vigenciaDias} días`}</span>
                </span>
              </span>
              {i === popular ? <span className="ini-tag tie-popular">Más popular</span> : null}
              {plan.descripcion ? <p>{plan.descripcion}</p> : null}
              {plan.beneficios.length > 0 ? (
                <ul className="tie-incluye">
                  {plan.beneficios.map((b) => (
                    <li key={b}>
                      <Check aria-hidden />
                      {b}
                    </li>
                  ))}
                </ul>
              ) : null}
              {accionDePlan?.(plan.id, i === popular)}
              <Link href={`/cliente/planes/${plan.id}`} className="ini-lnk tie-ver-plan">
                Ver y compartir plan
              </Link>
            </li>
          ))}
        </ul>
      )}
      {ctaArriba ? null : <div className="tie-cta">{ctaSlot}</div>}
    </section>
  )

  const opiniones = (
    <section id="resenas" className="tie-seccion" aria-label="Opiniones">
      {hayResenas && resenas ? <ResenasSection resenas={resenas} formSlot={resenaFormSlot} /> : null}
      {!resenas || resenas.items.length === 0 ? (
        <div className="ini-vacio">
          <p className="ini-mut">Aún no hay opiniones escritas</p>
        </div>
      ) : null}
    </section>
  )

  const mas = (
    <>
      {!sucursalActiva && sucursales && sucursales.length > 0 ? (
        <div className="tie-sucursales">
          <SucursalesSection sucursales={sucursales} sucursalActiva={null} />
        </div>
      ) : null}

      {company.galleryImages.length > 0 ? (
        <section id="galeria" className="tie-seccion" aria-labelledby="tie-galeria">
          <h2 id="tie-galeria" className="des-sec">
            Galería
          </h2>
          <div className="tie-fotos">
            {company.galleryImages.map((src, i) => (
              <Foto key={src} src={src} nombre={`${company.name} - ${i + 1}`} sizes="(min-width: 64rem) 16rem, 33vw" className="tie-foto" />
            ))}
          </div>
        </section>
      ) : null}

      {posts.eventos.length > 0 ? (
        <section id="eventos" className="tie-seccion" aria-labelledby="tie-eventos">
          <h2 id="tie-eventos" className="des-sec">
            Próximos eventos
          </h2>
          {posts.eventos.map((e) => (
            <div key={e.id} className="des-c">
              <h3>{e.titulo}</h3>
              {e.fechaEvento || e.lugar ? (
                <p className="ini-mut">
                  {[e.fechaEvento ? fechaYHora(e.fechaEvento) : null, e.lugar].filter(Boolean).join(' · ')}
                </p>
              ) : null}
              <p>{e.contenido}</p>
            </div>
          ))}
        </section>
      ) : null}

      {posts.noticias.length > 0 ? (
        <section id="noticias" className="tie-seccion" aria-labelledby="tie-noticias">
          <h2 id="tie-noticias" className="des-sec">
            Noticias
          </h2>
          {posts.noticias.map((n) => (
            <article key={n.id} className="des-c">
              <p className="ini-mut">{fechaLarga(n.publicadaEn)}</p>
              <h3>{n.titulo}</h3>
              <p>{n.contenido}</p>
            </article>
          ))}
        </section>
      ) : null}

      <section id="informacion" className="tie-seccion" aria-labelledby="tie-informacion">
        <h2 id="tie-informacion" className="des-sec">
          Información
        </h2>
        {company.horario || lugar ? (
          <div className="des-c">
            {company.horario ? (
              <>
                <h3>Horario de atención</h3>
                <p className="ini-mut">{company.horario}</p>
              </>
            ) : null}
            {lugar ? (
              <>
                <h3>Ubicación</h3>
                <p className="ini-mut">{lugar}</p>
                {company.googleMapsUrl ? (
                  <a href={company.googleMapsUrl} target="_blank" rel="noopener noreferrer" className="ini-lnk">
                    Ver en Google Maps
                  </a>
                ) : null}
              </>
            ) : null}
          </div>
        ) : null}
        {enlaces.length > 0 ? (
          <ul className="des-c des-lista-enlaces">
            {enlaces.map((c) => (
              <li key={c.label}>
                <a href={c.href} target={c.href.startsWith('http') ? '_blank' : undefined} rel="noopener noreferrer" className="des-enlace">
                  <c.icon aria-hidden />
                  <span className="des-x">{c.label}</span>
                  <ChevronRight aria-hidden />
                </a>
              </li>
            ))}
          </ul>
        ) : null}
        <div className="des-compartir">
          <ShareButton
            title={company.name}
            text={`Descubre ${company.name} en MembeGo: membresías, promociones y beneficios.`}
            path={enlaceParaCompartir(company.slug)}
          />
        </div>
        <Link href="/cliente/explorar" className="des-cta des-claro">
          Descubrir empresas
        </Link>
      </section>
    </>
  )

  return (
    <div className="ini des tie" data-sin-encabezado="tienda" data-con-cita={hrefCita ? '' : undefined}>
      <div className="tie-portada">
        {company.bannerUrl ? <Foto src={company.bannerUrl} nombre={company.name} sizes="(min-width: 64rem) 64rem, 100vw" className="tie-banner" /> : null}
        <Link href={backHref ?? '/cliente/empresas'} className="des-ico des-bola tie-volver" aria-label={`Volver a ${backLabel ?? 'Mis negocios'}`}>
          <ChevronLeft aria-hidden />
        </Link>
      </div>

      <div className="des-hoja tie-hoja">
        <div className="tie-cabeza">
          <span className="tie-logo">
            {company.logoUrl ? <Foto src={company.logoUrl} nombre={company.name} sizes="4rem" className="tie-logo-foto" /> : <span aria-hidden>{company.name.slice(0, 2).toUpperCase()}</span>}
          </span>
          <div className="tie-seguir">{ranuraSeguir}</div>
        </div>

        <h1>{company.name}</h1>
        <p className="des-etiquetas">
          <span>{TIPO_LABEL[company.type] ?? company.type}</span>
          {company.isFeatured ? <span>Destacada</span> : null}
        </p>
        {company.description ? <p>{company.description}</p> : null}
        <p className="tie-nota">
          <Star aria-hidden />
          <b>{nota ?? 'Tienda nueva'}</b>
          <span className="ini-mut">
            {[
              nota && stats!.totalRatings > 0 ? `${stats!.totalRatings} ${stats!.totalRatings === 1 ? 'opinión' : 'opiniones'}` : null,
              miembros > 0 ? `${miembros} ${miembros === 1 ? 'miembro' : 'miembros'}` : null,
              cuantas > 0 ? `${cuantas} ${cuantas === 1 ? 'oferta' : 'ofertas'}` : null,
              company.ciudad,
            ]
              .filter(Boolean)
              .map((t) => `· ${t}`)
              .join(' ')}
          </span>
        </p>
        {company.horario ? <p className="ini-mut">{company.horario}</p> : null}
        {relacionSlot}
        {sucursalActiva ? (
          <p className="des-aviso des-bien">
            <Check aria-hidden /> Canjeable en {sucursalActiva.nombre}
          </p>
        ) : null}
        {ctaArriba ? <div className="tie-cta">{ctaSlot}</div> : null}
        {sucursalActiva && sucursales ? (
          <div className="tie-sucursales">
            <SucursalesSection sucursales={sucursales} sucursalActiva={sucursalActiva} />
          </div>
        ) : null}
        {hrefCita ? (
          <section id="citas" aria-label="Reservar cita" className="tie-cita">
            <Link href={hrefCita} className="des-cta">
              <CalendarDays aria-hidden /> Reservar cita
            </Link>
          </section>
        ) : null}
      </div>

      <PestanasDeTienda
        inicial={!hayEnProductos && planes.length > 0 ? 'membresias' : 'productos'}
        pestanas={[
          { id: 'productos', nombre: 'Productos', anclas: ['ofertas', 'beneficios', 'catalogo', 'excursiones'], panel: productos },
          { id: 'membresias', nombre: 'Membresías', anclas: ['membresias'], panel: membresias },
          { id: 'opiniones', nombre: 'Opiniones', anclas: ['resenas'], panel: opiniones },
          { id: 'mas', nombre: 'Más', anclas: ['sucursales', 'galeria', 'eventos', 'noticias', 'informacion'], panel: mas },
        ] satisfies { id: string; nombre: string; anclas: string[]; panel: ReactNode }[]}
      />
    </div>
  )
}

const fechaYHora = (d: Date | string) =>
  new Intl.DateTimeFormat('es-DO', { timeZone: 'America/Santo_Domingo', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(d))

const fechaLarga = (d: Date | string) => new Intl.DateTimeFormat('es-DO', { timeZone: 'America/Santo_Domingo', dateStyle: 'long' }).format(new Date(d))
