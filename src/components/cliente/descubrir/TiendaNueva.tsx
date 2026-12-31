import Link from 'next/link'
import { ChevronLeft, Star } from 'lucide-react'
import { Foto } from '@/components/cliente/inicio/Modulo'
import { TarjetaProducto } from '@/components/cliente/inicio-nuevo/Tarjeta'
import { enlaceParaCompartir, type CompanyProfileProps } from '@/components/marketplace/CompanyProfile'
import { BarraAlBajar } from '@/components/cliente/pedidos/BarraAlBajar'
import { ShareButton } from '@/components/public/ShareButton'
import type { ItemPublicoResumen } from '@/modules/catalog/publico-nucleo'
import { rutaDeItem, rutaDeOfertaMembego } from '@/modules/comercio/rutas'
import { separarCatalogo } from '@/modules/comercio/vitrina'
import { tarjetasDeDescuento } from '@/modules/descubrir/datos'
import { excursionComoProducto } from '@/modules/descubrir/reglas'
import { estaAbierto, textoHorarioHoy, type HorarioDetallado } from '@/modules/geo/cercanos/horario'
import { aProductoDelInicio, precioCorto, type ProductoDelInicio } from '@/modules/home/inicio-nuevo'
import { cargarProductos } from '@/modules/home/inicio-nuevo-datos'
import { COLOR_SEGURO, iniciales } from '@/modules/home/portada'
import type { SucursalPublic } from '@/modules/marketplace/queries'
import { opcionesDePedidoPublico } from '@/modules/orders/publico'
import { Vacio } from './ExplorarNuevo'
import { FotoFila } from './FotoFila'
import { PestanasDeTienda } from './PestanasDeTienda'

/** Lo que vende el negocio, con el precio de QUIEN MIRA (la misma cuenta que el carrito). Lo agotado se abre, no se agrega. */
async function productosDeLaTienda(catalogo: readonly ItemPublicoResumen[], slug: string): Promise<ProductoDelInicio[]> {
  if (catalogo.length === 0) return []
  const [conPrecio, pedido] = await Promise.all([cargarProductos({ ids: catalogo.map((i) => i.id) }), opcionesDePedidoPublico(slug)])
  const porId = new Map(conPrecio.map((p) => [p.id, p]))
  const { productos, servicios } = separarCatalogo([...catalogo])
  return [...servicios, ...productos].map((item) => {
    const base =
      porId.get(item.id) ??
      aProductoDelInicio({ ...item, varianteId: null, opciones: 2, categorias: [] }, rutaDeItem('app', item.company.slug, item.slug), null)
    const agotado = item.disponibilidad === 'AGOTADO'
    const deMembego = item.origen === 'SUPPLY' && !!item.ofertaSlug
    const regalo = item.comercial.modo === 'MEMBEGO_GIFT'
    return {
      ...base,
      href: deMembego ? rutaDeOfertaMembego('app', item.ofertaSlug!) : base.href,
      precio: regalo ? 'Gratis' : base.precio,
      etiqueta: agotado ? 'Agotado' : deMembego && !regalo ? 'Precio Membego' : base.etiqueta,
      varianteId: agotado || !pedido.habilitado ? null : base.varianteId,
    }
  })
}

const conRetorno = (href: string, retorno?: string) => (retorno ? `${href}?retorno=${encodeURIComponent(retorno)}` : href)
const DIA = { timeZone: 'America/Santo_Domingo', day: 'numeric', month: 'long' } as const
const dia = (d: Date | string) => new Intl.DateTimeFormat('es-DO', DIA).format(new Date(d))
const diaYHora = (d: Date | string) => new Intl.DateTimeFormat('es-DO', { ...DIA, hour: 'numeric', minute: '2-digit' }).format(new Date(d))

/** «08:00–18:00» como lo escribe la demo: «8:00 a. m. a 6:00 p. m.». */
const horaDeDoce = (texto: string | null) =>
  texto?.replace(/\b([01]?\d|2[0-3]):([0-5]\d)\b/g, (_, h: string, m: string) => `${Number(h) % 12 || 12}:${m} ${Number(h) < 12 ? 'a. m.' : 'p. m.'}`).replaceAll('–', ' a ') ?? null
const abiertoAhora = (s: SucursalPublic) => estaAbierto(s.horarioDetallado as HorarioDetallado | null)

function Sucursal({ s }: { s: SucursalPublic }) {
  const abierto = abiertoAhora(s)
  const direccion = [s.direccion, s.sectorTexto, s.ciudadTexto].filter(Boolean).join(', ')
  return (
    <div className="des-c tie-sucursal">
      <div className="des-entre-filas">
        <h3>{s.nombre}</h3>
        {abierto === null ? null : (
          <span className="tie-estado" data-abierto={abierto ? '' : undefined}>
            {abierto ? 'Abierto' : 'Cerrado'}
          </span>
        )}
      </div>
      {direccion ? <p className="ini-mut">{direccion}</p> : null}
      <div className="tie-acciones">
        {s.latitud != null && s.longitud != null ? (
          <a href={`https://www.google.com/maps/dir/?api=1&destination=${s.latitud},${s.longitud}`} target="_blank" rel="noopener noreferrer" className="ini-pill des-claro">
            Cómo llegar<span className="sr-only"> a {s.nombre} (se abre en otra pestaña)</span>
          </a>
        ) : null}
        {s.telefono ? (
          <a href={`tel:${s.telefono.replace(/[^\d+]/g, '')}`} className="ini-pill des-claro">
            Llamar<span className="sr-only"> a {s.nombre}</span>
          </a>
        ) : null}
      </div>
    </div>
  )
}

/** La tarjeta de «Noticias y eventos» de la demo. */
function Novedad({ cuando, titulo, texto }: { cuando?: string; titulo: string; texto: string }) {
  return (
    <article className="des-c">
      {cuando ? <p className="ini-mut">{cuando}</p> : null}
      <h3>{titulo}</h3>
      <p>{texto}</p>
    </article>
  )
}

/**
 * LA TIENDA DE UN NEGOCIO, igual a la demo: portada, hoja con el logo y «Seguir», y pestañas Productos, Membresías, Opiniones y
 * Más. Recibe lo mismo que el perfil de hoy (`CompanyProfile` en la app); lo que la demo no dibuja no se pinta, y está anotado en
 * `docs/rediseno/`.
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
  promoRetorno,
  backHref,
  backLabel,
  hrefCita,
  excursiones = [],
  catalogo = [],
  ofertas = [],
  ranuraSeguir = null,
}: CompanyProfileProps) {
  const [vitrina, descuentos] = await Promise.all([productosDeLaTienda(catalogo, company.slug), tarjetasDeDescuento(ofertas)])
  // Cada oferta sale como la tarjeta de su producto. Si alguien ya la usó, se queda el producto a su precio de siempre.
  const conOferta = descuentos.filter((t) => !t.nota)
  const cubiertos = new Set(conOferta.map((t) => t.href.split('?')[0]))
  const productos = [
    ...conOferta,
    ...vitrina.filter((p) => !cubiertos.has(p.href)),
    ...excursiones.flatMap((e) => (e.todasFechasPasadas || e.agotadaGlobal ? [] : (excursionComoProducto({ ...e, empresa: { slug: company.slug, name: company.name } }) ?? []))),
  ]
  const nota = stats?.averageRating != null && Number(stats.averageRating) > 0 ? Number(stats.averageRating).toFixed(1) : null
  const lugar = [company.ciudad, company.provincia].filter(Boolean).join(', ')
  const conHorario = sucursales?.find((s) => abiertoAhora(s) !== null) ?? null
  const abierto = conHorario ? abiertoAhora(conHorario) : null
  const horario = company.horario || (conHorario ? horaDeDoce(textoHorarioHoy(conHorario.horarioDetallado as HorarioDetallado | null)) : null)
  const novedades = [
    ...posts.eventos.map((e) => ({ id: e.id, cuando: [e.fechaEvento ? diaYHora(e.fechaEvento) : null, e.lugar].filter(Boolean).join(' · '), titulo: e.titulo, texto: e.contenido })),
    ...posts.noticias.map((n) => ({ id: n.id, cuando: dia(n.publicadaEn), titulo: n.titulo, texto: n.contenido })),
  ]
  const datos: { nombre: string; valor: string; href?: string }[] = [
    ...(horario ? [{ nombre: 'Horario', valor: horario }] : []),
    ...(lugar ? [{ nombre: 'Ciudad', valor: lugar }] : []),
    ...(company.telefono ? [{ nombre: 'Teléfono', valor: company.telefono, href: `tel:${company.telefono}` }] : []),
    // La demo solo dibuja el teléfono; estas tres no tienen otra entrada en la app, así que siguen en la misma lista.
    ...(company.whatsapp ? [{ nombre: 'WhatsApp', valor: company.whatsapp, href: `https://wa.me/${company.whatsapp.replace(/\D/g, '')}` }] : []),
    ...(company.email ? [{ nombre: 'Correo', valor: company.email, href: `mailto:${company.email}` }] : []),
    ...(company.website ? [{ nombre: 'Página web', valor: company.website.replace(/^https?:\/\/(www\.)?|\/$/g, ''), href: company.website }] : []),
  ]

  return (
    <div className="ini des tie" data-sin-encabezado="tienda">
      <div className="tie-portada">
        {company.bannerUrl ? <Foto src={company.bannerUrl} nombre={company.name} sizes="(min-width: 64rem) 64rem, 100vw" className="tie-banner" /> : null}
        <Link href={backHref ?? '/cliente/empresas'} className="des-ico des-bola tie-volver" aria-label={`Volver a ${backLabel ?? 'Mis negocios'}`}>
          <ChevronLeft aria-hidden />
        </Link>
      </div>
      <BarraAlBajar texto={company.name} desde={105} />

      <div className="des-hoja tie-hoja">
        <div className="tie-cabeza">
          <span className="tie-logo" style={company.colorPrimario && COLOR_SEGURO.test(company.colorPrimario) ? { background: company.colorPrimario } : undefined}>
            {company.logoUrl ? <Foto src={company.logoUrl} nombre={company.name} sizes="4rem" className="tie-logo-foto" /> : <span aria-hidden>{iniciales(company.name)}</span>}
          </span>
          {ranuraSeguir}
        </div>
        <h1>{company.name}</h1>
        {company.description ? <p className="des-texto-ficha">{company.description}</p> : null}
        <p className="tie-nota">
          <Star aria-hidden />
          <b>{nota ?? 'Tienda nueva'}</b>
          {company.ciudad ? <span className="ini-mut">· {company.ciudad}</span> : null}
        </p>
        {abierto !== null || horario ? (
          <p className="ini-mut">
            {abierto === null ? null : <b data-estado={abierto ? undefined : 'AGOTADO'}>{abierto ? 'Abierto' : 'Cerrado'}</b>}
            {[abierto === null ? null : '', horario].filter((t) => t !== null).join(' · ')}
          </p>
        ) : null}
        {hrefCita ? (
          <Link href={hrefCita} className="des-cta">
            Reservar cita
          </Link>
        ) : null}
      </div>

      <PestanasDeTienda
        inicial="productos"
        pestanas={[
          {
            id: 'productos',
            nombre: 'Productos',
            anclas: ['ofertas', 'catalogo', 'excursiones'],
            panel: (
              <>
                {promotions.map((p) => (
                  <FotoFila
                    key={p.id}
                    foto={p.imagenUrl}
                    titulo={p.titulo}
                    linea={p.vigenciaHasta ? `Vence el ${dia(p.vigenciaHasta)}` : 'Sin fecha de vencimiento'}
                    href={conRetorno(`/cliente/promociones/${p.id}`, promoRetorno)}
                  />
                ))}
                {productos.length > 0 ? (
                  <div className="ini-mas">
                    {productos.map((p) => (
                      <TarjetaProducto key={p.id} p={p} />
                    ))}
                  </div>
                ) : (
                  <Vacio texto="Pronto verás sus productos" />
                )}
              </>
            ),
          },
          {
            id: 'membresias',
            nombre: 'Membresías',
            anclas: ['membresias', 'beneficios'],
            panel: (
              <>
                {planes.length === 0 ? (
                  <Vacio texto="Esta tienda no tiene membresías" />
                ) : (
                  planes.map((plan) => (
                    <Link key={plan.id} href={`/cliente/planes/${plan.id}`} className="des-c">
                      <span className="des-plan">
                        <Foto src={plan.imagenUrl ?? company.bannerUrl ?? company.logoUrl} nombre={plan.nombre} sizes="3.125rem" className="des-mini" />
                        <span className="des-x">
                          <b>{plan.nombre}</b>
                          <span className="ini-mut">{company.name}</span>
                        </span>
                        <span className="des-der">
                          <b className="ini-pr">{precioCorto(plan.precio.toFixed(2), prefs?.moneda ?? 'DOP')}</b>
                          <span className="ini-mut">{plan.vigenciaDias === 30 ? 'al mes' : `por ${plan.vigenciaDias} días`}</span>
                        </span>
                      </span>
                      {plan.beneficios.length > 0 || plan.descripcion ? <span className="des-desc">{plan.beneficios.length > 0 ? `${plan.beneficios.join('. ')}.` : plan.descripcion}</span> : null}
                    </Link>
                  ))
                )}
                {posts.beneficios.length > 0 ? (
                  <section id="beneficios" className="tie-seccion">
                    <h2 className="des-sec">Beneficios para miembros</h2>
                    {posts.beneficios.map((b) => (
                      <Novedad key={b.id} titulo={b.titulo} texto={b.contenido} />
                    ))}
                  </section>
                ) : null}
              </>
            ),
          },
          {
            id: 'opiniones',
            nombre: 'Opiniones',
            anclas: ['resenas'],
            panel: (
              <>
                {resenas && resenas.items.length > 0 ? (
                  resenas.items.map((r) => (
                    <div key={r.id} className="des-c">
                      <b>{r.clienteNombre}</b> <span className="ini-mut des-desde">{r.rating} de 5</span>
                      {r.comment ? <p>{r.comment}</p> : null}
                    </div>
                  ))
                ) : (
                  <Vacio texto="Aún no hay opiniones escritas" />
                )}
                {/* Hasta que se pueda opinar desde el pedido, se escribe aquí, como hoy. */}
                {resenaFormSlot}
              </>
            ),
          },
          {
            id: 'mas',
            nombre: 'Más',
            anclas: ['sucursales', 'galeria', 'eventos', 'noticias', 'informacion'],
            panel: (
              <>
                {sucursales && sucursales.length > 0 ? (
                  <section id="sucursales" className="tie-seccion">
                    <h2 className="des-sec">Sucursales</h2>
                    {sucursales.map((s) => (
                      <Sucursal key={s.id} s={s} />
                    ))}
                  </section>
                ) : null}
                {company.galleryImages.length > 0 ? (
                  <section id="galeria" className="tie-seccion">
                    <h2 className="des-sec">Fotos</h2>
                    <div className="tie-fotos">
                      {company.galleryImages.map((src, i) => (
                        <Foto key={src} src={src} nombre={`${company.name} - ${i + 1}`} sizes="(min-width: 64rem) 10rem, 25vw" className="tie-foto" />
                      ))}
                    </div>
                  </section>
                ) : null}
                {novedades.length > 0 ? (
                  <section id="noticias" className="tie-seccion">
                    <h2 className="des-sec">Noticias y eventos</h2>
                    {novedades.map((n) => (
                      <Novedad key={n.id} cuando={n.cuando} titulo={n.titulo} texto={n.texto} />
                    ))}
                  </section>
                ) : null}
                <section id="informacion" className="tie-seccion">
                  <h2 className="des-sec">Información</h2>
                  {datos.length > 0 ? (
                    <dl className="des-c des-caja">
                      {datos.map((d) => (
                        <div key={d.nombre}>
                          <dt>{d.nombre}</dt>
                          <dd>
                            {d.href ? (
                              <a href={d.href} target={d.href.startsWith('http') ? '_blank' : undefined} rel="noopener noreferrer">
                                {d.valor}
                              </a>
                            ) : (
                              d.valor
                            )}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  ) : null}
                  <div className="des-compartir">
                    <ShareButton
                      title={company.name}
                      text={`Descubre ${company.name} en MembeGo: membresías, promociones y beneficios.`}
                      path={enlaceParaCompartir(company.slug)}
                      label="Compartir tienda"
                    />
                  </div>
                </section>
              </>
            ),
          },
        ]}
      />
    </div>
  )
}
