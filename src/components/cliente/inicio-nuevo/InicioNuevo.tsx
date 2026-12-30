import Link from 'next/link'
import { Check, ChevronRight, LayoutGrid } from 'lucide-react'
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
  relampagoDelInicio,
  sellosDeMembresia,
  type MembresiaDelInicio,
  type PedidoDelInicio,
  type ProductoDelInicio,
} from '@/modules/home/inicio-nuevo'
import { tarjetasDePortada } from '@/modules/home/portada'
import type { EmpresaScrollItem, InicioVista } from '@/modules/home/vista'
import { FotoProducto } from './FotoProducto'
import { PedidoEnCamino } from './PedidoEnCamino'
import { PortadaYElegido } from './PortadaYElegido'
import { Reloj } from './Reloj'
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
              <FotoProducto src={foto} nombre={c.name} sizes="4rem" className="ini-foto" />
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
        {/* La primera que vence es la primera tarjeta: el reloj cuenta hasta una fecha real. */}
        <Reloj hasta={lista[0]!.hasta} ahora={ahora.toISOString()} />
      </div>
      <div className="ini-rail">
        {lista.map((o) => (
          <Link key={`${o.tipo}-${o.id}`} href={o.href} className="ini-of">
            <FotoProducto src={o.imagen} nombre={o.empresa} sizes="8rem" className="ini-foto" />
            <span className="ini-pr block">{o.precio ?? o.titulo}</span>
            {o.precioAntes ? (
              <s className="ini-old block">
                <span className="sr-only">Antes </span>
                {o.precioAntes}
              </s>
            ) : (
              <span className="ini-mut">{o.sello ?? o.titulo}</span>
            )}
            {o.vendido ? (
              <>
                <span className="ini-barra" aria-hidden>
                  <i style={{ width: `${o.vendido}%` }} />
                </span>
                <span className="ini-resta">{o.vendido} % vendido</span>
              </>
            ) : null}
            <span className="sr-only">
              {o.titulo} · {o.empresa}
            </span>
          </Link>
        ))}
      </div>
    </section>
  )
}

function Membresia({ membresia }: { membresia: MembresiaDelInicio }) {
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
            <FotoProducto src={p.imagen} nombre={p.nombre} sizes="(min-width: 1024px) 18rem, 55vw" className="ini-foto" />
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
    <Bloque id="inicio-negocios" titulo="Negocios cerca de ti">
      <div className="ini-rail" style={{ paddingTop: '0.625rem' }}>
        {negocios.map((n) => (
          <Link key={n.id} href={n.href} className="ini-cov">
            <span className="ini-cov-arriba">
              <Foto src={n.bannerUrl ?? n.logoUrl} nombre={n.nombre} sizes="12rem" className="ini-foto" />
              <Avatar nombre={n.nombre} logo={n.logoUrl} color={n.colorPrimario} />
            </span>
            <b>{n.nombre}</b>
            <span className="ini-mut">{[n.valoracion ? `${n.valoracion.toFixed(1)} de 5` : 'Tienda nueva', n.ciudad].filter(Boolean).join(' · ')}</span>
          </Link>
        ))}
      </div>
    </Bloque>
  )
}

/**
 * EL INICIO DEL CLIENTE CON EL DISEÑO NUEVO, igual a la demo aprobada (docs/rediseno/INICIO-IGUAL-A-LA-DEMO.md): portada, categorías,
 * Relámpago, «Tu membresía», la foto destacada, «Menos de RD$600», negocios cerca, «Elegido para ti» y el pedido en camino.
 * NADA más (REGLA-NO-INVENTAR.md): lo que el Inicio de hoy enseña de más vive en su pantalla y se entra por Cuenta o Explorar.
 */
export function InicioNuevo({
  data,
  personal,
  ofertas,
  membresia,
  productos,
  fotos,
  negocios,
  pedido,
  filtroInicial,
}: {
  data: InicioVista
  personal: PanelPersonal
  /** Todas las ofertas públicas vivas: de aquí sale parte de Relámpago. */
  ofertas: readonly OfertaPublica[]
  membresia: MembresiaDelInicio | null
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
          {membresia ? <Membresia membresia={membresia} /> : null}
          {destacada ? <Destacada e={destacada} /> : null}
          <Bento productos={menosDe(productos)} />
        </div>
        {hay('DESTACADAS') ? <Negocios negocios={negocios} /> : null}
      </PortadaYElegido>

      {pedido ? <PedidoEnCamino pedido={pedido} /> : null}
    </div>
  )
}
