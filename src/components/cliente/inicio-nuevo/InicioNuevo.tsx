import Link from 'next/link'
import { Check, ChevronRight, Gift, LayoutGrid } from 'lucide-react'
import { CelebracionBienvenida } from '@/components/cliente/CelebracionBienvenida'
import { Foto } from '@/components/cliente/inicio/Modulo'
import { ICONOS } from '@/components/cliente/inicio/VibeCategorias'
import { PopupInteligente } from '@/components/engagement/PopupInteligente'
import type { PanelPersonal } from '@/modules/cliente/panelPersonal'
import type { OfertaPublica } from '@/modules/deals/publico-nucleo'
import { colorDeCategoria } from '@/modules/home/categorias-color'
import {
  MENOS_DE,
  menosDe,
  precioCorto,
  relampagoDelInicio,
  sellosDeMembresia,
  tiempoRestante,
  type PedidoDelInicio,
  type ProductoDelInicio,
} from '@/modules/home/inicio-nuevo'
import type { MiBloque } from '@/modules/home/inicio-nuevo-datos'
import { tarjetasDePortada } from '@/modules/home/portada'
import { porcentajeDeDescuento, tarjetasCortas } from '@/modules/home/tarjetas-cortas'
import type { EmpresaScrollItem, InicioVista } from '@/modules/home/vista'
import { PedidoEnCamino } from './PedidoEnCamino'
import { PortadaYElegido } from './PortadaYElegido'
import { Avatar } from './TarjetaPortada'

/** Un bloque con su título y, si tiene, el enlace de la derecha. */
function Bloque({ id, titulo, enlace, children }: { id: string; titulo: string; enlace?: { href: string; texto: string }; children: React.ReactNode }) {
  return (
    <section className="ini-blk" aria-labelledby={id}>
      <div className="ini-fila">
        <h2 id={id} className="ini-g">
          {titulo}
        </h2>
        {enlace ? (
          <Link href={enlace.href} className="ini-lnk">
            {enlace.texto}
          </Link>
        ) : null}
      </div>
      {children}
    </section>
  )
}

/** Portada de 113 con el logo asomando: negocios, membresías y experiencias. */
function Cover({ href, imagen, titulo, linea, logo }: { href: string; imagen: string | null; titulo: string; linea: string; logo?: { src: string | null; nombre: string; color?: string | null } }) {
  return (
    <Link href={href} className="ini-cov">
      <span className="ini-cov-arriba">
        <Foto src={imagen} nombre={titulo} sizes="12rem" className="ini-foto" />
        {logo ? <Avatar nombre={logo.nombre} logo={logo.src} color={logo.color} /> : null}
      </span>
      <b className={logo ? undefined : 'ini-sin-logo'}>{titulo}</b>
      <span className="ini-mut">{linea}</span>
    </Link>
  )
}

function Categorias({ categorias, fotos }: { categorias: InicioVista['categorias']; fotos: Readonly<Record<string, string>> }) {
  if (categorias.length === 0) return null
  return (
    <nav aria-label="Categorías" className="ini-rail" style={{ paddingTop: '0.6875rem' }}>
      {categorias.map((c) => {
        const Icono = ICONOS[c.slug.toLowerCase()] ?? LayoutGrid
        const foto = fotos[c.slug]
        return (
          <Link key={c.id} href={`/cliente/explorar?category=${encodeURIComponent(c.slug)}`} className="ini-red">
            {foto ? (
              <Foto src={foto} nombre={c.name} sizes="4rem" className="ini-foto" />
            ) : (
              <span className={`ini-foto flex items-center justify-center text-vibe-deep ${colorDeCategoria(c.slug)}`}>
                <Icono className="size-7" strokeWidth={1.6} aria-hidden />
              </span>
            )}
            {c.name}
          </Link>
        )
      })}
    </nav>
  )
}

function Relampago({ data, ofertas }: { data: InicioVista; ofertas: readonly OfertaPublica[] }) {
  const ahora = new Date()
  const lista = relampagoDelInicio({ promos: data.promocionesNovedades.relampago ?? data.promocionesNovedades.porVencer, ofertas, heroes: data.heroes, ahora })
  if (lista.length === 0) return null
  return (
    <section className="ini-ray" aria-labelledby="inicio-relampago" data-testid="relampago">
      <div className="ini-fila">
        <h2 id="inicio-relampago" className="ini-g">
          <Link href="/cliente/explorar?ver=ofertas" className="ini-ray-titulo">
            Relámpago
            <ChevronRight className="size-[1.125rem]" aria-hidden />
          </Link>
        </h2>
      </div>
      <div className="ini-rail">
        {lista.map((o) => (
          <Link key={`${o.tipo}-${o.id}`} href={o.href} className="ini-of">
            <Foto src={o.imagen} nombre={o.empresa} sizes="8rem" className="ini-foto" />
            <span className="ini-pr block">{o.precio ?? o.titulo}</span>
            {o.precioAntes ? (
              <s className="ini-old block">
                <span className="sr-only">Antes </span>
                {o.precioAntes}
              </s>
            ) : (
              <span className="ini-mut">{o.sello ?? o.titulo}</span>
            )}
            <span className="ini-resta">{tiempoRestante(o.hasta, ahora)}</span>
            <span className="sr-only">
              {o.titulo} · {o.empresa}
            </span>
          </Link>
        ))}
      </div>
    </section>
  )
}

function Membresia({ membresia }: { membresia: NonNullable<MiBloque['membresia']> }) {
  const { sellos, texto } = sellosDeMembresia(membresia)
  return (
    <Bloque id="inicio-membresia" titulo="Tu membresía" enlace={{ href: '/mis-membresias', texto: 'Ver todas' }}>
      <Link href="/cliente/qr" className="ini-carne" data-testid="carne">
        {membresia.imagen ? <Foto src={membresia.imagen} nombre={membresia.empresa} sizes="55vw" className="ini-foto" /> : null}
        <h3>{membresia.plan}</h3>
        <span className="ini-carne-negocio">{membresia.empresa}</span>
        {sellos.length > 0 ? (
          <span className="ini-huecos" aria-hidden>
            {sellos.map((usado, i) => (
              <i key={i} data-usado={usado ? '' : undefined}>
                {usado ? <Check className="size-[0.9375rem]" /> : null}
              </i>
            ))}
          </span>
        ) : null}
        <span className="ini-carne-queda">{texto}</span>
      </Link>
    </Bloque>
  )
}

function Destacada({ e }: { e: InicioVista['experiencias'][number] & { imagen: string } }) {
  return (
    <Link href={e.href} className="ini-edi" data-testid="destacada">
      <Foto src={e.imagen} nombre={e.nombre} sizes="(min-width: 1024px) 30rem, 95vw" className="ini-foto" />
      <h3>{e.nombre}</h3>
      <span className="ini-edi-texto">{e.descripcion ?? e.empresa}</span>
      <span className="ini-edi-pie">
        {e.precio ? <span className="ini-tag">{e.precio}</span> : <span />}
        <span className="ini-pill ini-blanca">Reservar</span>
      </span>
    </Link>
  )
}

function Bento({ productos }: { productos: readonly ProductoDelInicio[] }) {
  if (productos.length < 3) return null
  return (
    <Bloque id="inicio-menos" titulo={`Menos de RD$${MENOS_DE}`}>
      <div className="ini-bento">
        {productos.map((p) => (
          <Link key={p.id} href={p.href} aria-label={`${p.nombre} · ${p.precio}`}>
            <Foto src={p.imagen} nombre={p.nombre} sizes="(min-width: 1024px) 18rem, 55vw" className="ini-foto" />
            <span className="ini-pt" data-rebajado={p.antes ? '' : undefined}>
              {p.precio}
            </span>
          </Link>
        ))}
      </div>
    </Bloque>
  )
}

function Negocios({ negocios }: { negocios: readonly EmpresaScrollItem[] }) {
  if (negocios.length === 0) return null
  return (
    <Bloque id="inicio-negocios" titulo="Negocios cerca de ti" enlace={{ href: '/cliente/explorar', texto: 'Ver todos' }}>
      <div className="ini-rail" style={{ paddingTop: '0.625rem' }}>
        {negocios.map((n) => (
          <Cover
            key={n.id}
            href={n.href}
            imagen={n.bannerUrl ?? n.logoUrl}
            titulo={n.nombre}
            linea={[n.valoracion ? `${n.valoracion.toFixed(1)} de 5` : 'Tienda nueva', n.ciudad].filter(Boolean).join(' · ')}
            logo={{ src: n.logoUrl, nombre: n.nombre, color: n.colorPrimario }}
          />
        ))}
      </div>
    </Bloque>
  )
}

/** Lo que el Inicio de hoy enseña y la demo no dibuja: va con las mismas piezas, debajo de «Negocios cerca de ti». */
function LoDeHoy({
  data,
  ofertas,
  miBloque,
  experiencias,
}: {
  data: InicioVista
  ofertas: readonly OfertaPublica[]
  miBloque: MiBloque
  experiencias: InicioVista['experiencias']
}) {
  const paraTi: ProductoDelInicio[] = data.promocionesNovedades.paraTi.slice(0, 8).map((p) => ({
    id: p.id, nombre: p.titulo, negocio: p.empresa.nombre, empresaSlug: p.empresa.slug, categorias: [], imagen: p.imagenUrl, href: p.href,
    precio: p.precioTexto, monto: null, antes: null, etiqueta: p.esPrivadaMiembros ? 'Exclusiva' : p.descuentoTexto, servicio: false, varianteId: null,
  }))
  const conDescuento: ProductoDelInicio[] = ofertas.slice(0, 8).map((o) => {
    const porcentaje = porcentajeDeDescuento(o.precioAntes, o.precioAhora)
    return {
      id: o.id, nombre: o.title, negocio: o.empresa.name, empresaSlug: o.empresa.slug, categorias: [], imagen: o.imageUrl, href: `/cliente/ofertas/${o.id}`,
      precio: precioCorto(o.precioAhora, o.currency), monto: null, antes: porcentaje > 0 ? precioCorto(o.precioAntes, o.currency) : null,
      etiqueta: porcentaje > 0 ? `-${porcentaje} %` : null, servicio: false, varianteId: null,
    }
  })
  const atajos = tarjetasCortas(data.empresasScroll, ofertas)

  return (
    <>
      {miBloque.negocios.length > 0 ? (
        <Bloque id="inicio-mis-negocios" titulo="Mis negocios" enlace={{ href: '/cliente/empresas', texto: 'Ver todos' }}>
          <ul className="ini-lista">
            {miBloque.negocios.map((n) => (
              <li key={n.id}>
                <Link href={n.href} className="ini-li">
                  <Avatar nombre={n.nombre} logo={n.logo} />
                  <span className="ini-li-texto">
                    <b>{n.nombre}</b>
                    <span className="ini-mut">
                      {/* «Sigues · La sigues» diría lo mismo dos veces. */}
                      {n.linea.startsWith('La sigues') || n.linea.startsWith('Eres cliente') ? n.linea : `${n.etiqueta} · ${n.linea}`}
                    </span>
                  </span>
                  <ChevronRight className="size-[0.9375rem] shrink-0" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </Bloque>
      ) : null}

      {atajos.length > 0 ? (
        <Bloque id="inicio-atajos" titulo="Atajos">
          <div className="ini-rail" style={{ paddingTop: '0.625rem' }}>
            {atajos.map((a) => (
              <Cover key={a.id} href={a.href} imagen={a.imagen} titulo={a.titulo} linea="" />
            ))}
          </div>
        </Bloque>
      ) : null}

      {data.bloques.includes('MEMBRESIAS') && data.planes.length > 0 ? (
        <Bloque
          id="inicio-membresias"
          titulo="Membresías para ti"
          enlace={{ href: '/cliente/planes?todos=1', texto: data.planesTotal > 3 ? `Ver las ${data.planesTotal}` : 'Ver todas' }}
        >
          <div className="ini-rail" style={{ paddingTop: '0.625rem' }}>
            {data.planes.map((p) => (
              <Cover key={p.id} href={p.href} imagen={p.imagen} titulo={p.nombre} linea={`${p.precio} ${p.periodo} · ${p.empresa}`} />
            ))}
          </div>
        </Bloque>
      ) : null}

      {paraTi.length > 0 ? (
        <Bloque id="inicio-ofertas" titulo="Ofertas para ti" enlace={{ href: '/cliente/novedades', texto: 'Ver todas' }}>
          <div className="ini-rail" style={{ paddingTop: '0.625rem' }}>
            {paraTi.map((p) => (
              <ProductoSinBoton key={p.id} p={p} />
            ))}
          </div>
        </Bloque>
      ) : null}

      {conDescuento.length > 0 ? (
        <Bloque id="inicio-descuentos" titulo="Con descuento hoy" enlace={{ href: '/cliente/explorar?ver=ofertas', texto: 'Ver todas' }}>
          <div className="ini-rail" style={{ paddingTop: '0.625rem' }}>
            {conDescuento.map((p) => (
              <ProductoSinBoton key={p.id} p={p} />
            ))}
          </div>
        </Bloque>
      ) : null}

      {experiencias.length > 0 ? (
        <Bloque id="inicio-experiencias" titulo="Experiencias y excursiones" enlace={{ href: '/cliente/excursiones', texto: 'Ver todas' }}>
          <div className="ini-rail" style={{ paddingTop: '0.625rem' }}>
            {experiencias.map((e) => (
              <Cover key={e.id} href={e.href} imagen={e.imagen} titulo={e.nombre} linea={[e.precio, e.duracion ?? e.empresa].filter(Boolean).join(' · ')} />
            ))}
          </div>
        </Bloque>
      ) : null}

      <Link href="/cliente/invita-y-gana" className="ini-aviso">
        <Gift className="size-5 shrink-0" aria-hidden />
        <span className="flex-1">
          <b className="block">Invita y gana</b>
          Tus amigos reciben un regalo de bienvenida y tú sumas puntos.
        </span>
        <ChevronRight className="size-4 shrink-0" aria-hidden />
      </Link>
    </>
  )
}

/** Una oferta en la tarjeta de producto de la demo, sin botón de agregar: se obtiene en su ficha. */
function ProductoSinBoton({ p }: { p: ProductoDelInicio }) {
  return (
    <article className="ini-p">
      <Link href={p.href}>
        <Foto src={p.imagen} nombre={p.nombre} sizes="8rem" className="ini-foto" />
        <span className="ini-n">{p.nombre}</span>
        {p.precio ? <span className="ini-pr">{p.precio}</span> : null}{' '}
        {p.antes ? <s className="ini-old">{p.antes}</s> : null}
        <span className="ini-mut">{p.negocio}</span>
      </Link>
      {p.etiqueta ? (
        <span className="ini-tag" data-membego={p.etiqueta.startsWith('-') ? undefined : ''}>
          {p.etiqueta}
        </span>
      ) : null}
    </article>
  )
}

/**
 * EL INICIO DEL CLIENTE CON EL DISEÑO NUEVO, igual a la demo aprobada (docs/rediseno/INICIO-IGUAL-A-LA-DEMO.md): portada, categorías,
 * Relámpago, «Tu membresía», la foto destacada, «Menos de RD$600», negocios cerca, «Elegido para ti» y el pedido en camino.
 */
export function InicioNuevo({
  data,
  personal,
  ofertas,
  miBloque,
  productos,
  fotos,
  negocios,
  pedido,
  filtroInicial,
}: {
  data: InicioVista
  personal: PanelPersonal
  /** Todas las ofertas públicas vivas: de aquí salen «Con descuento hoy» y parte de Relámpago. */
  ofertas: readonly OfertaPublica[]
  miBloque: MiBloque
  productos: readonly ProductoDelInicio[]
  fotos: Readonly<Record<string, string>>
  /** Ya ordenados por cercanía. */
  negocios: readonly EmpresaScrollItem[]
  pedido: PedidoDelInicio | null
  filtroInicial: string
}) {
  const hay = (tipo: InicioVista['bloques'][number]) => data.bloques.includes(tipo)
  const destacada = hay('EXPERIENCIAS') ? data.experiencias.find((e): e is typeof e & { imagen: string } => Boolean(e.imagen)) : undefined

  return (
    <div className="ini">
      <CelebracionBienvenida />
      {!personal.walletError && personal.engagement.popups ? <PopupInteligente candidato={personal.popup} /> : null}
      <h1 className="sr-only">Inicio</h1>

      <PortadaYElegido
        portada={tarjetasDePortada(data.heroes)}
        productos={productos}
        categorias={data.categorias}
        filtroInicial={filtroInicial}
        conPortada={hay('HERO')}
        conElegido
      >
        {hay('CATEGORIAS') ? <Categorias categorias={data.categorias} fotos={fotos} /> : null}
        <Relampago data={data} ofertas={ofertas} />
        <div className="ini-duo">
          {miBloque.membresia ? <Membresia membresia={miBloque.membresia} /> : null}
          {destacada ? <Destacada e={destacada} /> : null}
          <Bento productos={menosDe(productos)} />
        </div>
        {hay('DESTACADAS') ? <Negocios negocios={negocios} /> : null}
        <LoDeHoy data={data} ofertas={ofertas} miBloque={miBloque} experiencias={data.experiencias.filter((e) => e.id !== destacada?.id)} />
      </PortadaYElegido>

      {pedido ? <PedidoEnCamino pedido={pedido} /> : null}
    </div>
  )
}
