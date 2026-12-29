import Link from 'next/link'
import { ChevronRight, Clock, Gift, Store } from 'lucide-react'
import { Fragment } from 'react'
import { CelebracionBienvenida } from '@/components/cliente/CelebracionBienvenida'
import { Foto } from '@/components/cliente/inicio/Modulo'
import { RetailEmptyState } from '@/components/cliente/inicio/RetailEmptyState'
import { PieBanner, TarjetaBanner, llevaPie } from '@/components/cliente/inicio/TarjetaBanner'
import { PopupInteligente } from '@/components/engagement/PopupInteligente'
import { PromoBadge } from '@/components/ui/promo-badge'
import { cn } from '@/lib/utils'
import type { PanelPersonal } from '@/modules/cliente/panelPersonal'
import type { OfertaPublica } from '@/modules/deals/publico-nucleo'
import { etiquetaDeNegocio, ordenDeBloques, precioCorto, relampagoDelInicio, selloDeDescuento, tiempoRestante, type BloqueOrdenable } from '@/modules/home/inicio-nuevo'
import type { MiBloque } from '@/modules/home/inicio-nuevo-datos'
import { porcentajeDeDescuento, tarjetasCortas } from '@/modules/home/tarjetas-cortas'
import type { InicioVista } from '@/modules/home/vista'
import { CarruselBanners } from './CarruselBanners'
import { Categorias } from './Categorias'
import { MiBloqueDelInicio } from './MiBloqueDelInicio'
import { CARRIL, FOCO, RejillaDeOfertas, Seccion, type TarjetaDeOferta } from './Piezas'

/** Solo colores de verdad: van dentro de una etiqueta `<style>`. */
const COLOR_SEGURO = /^(#[0-9a-f]{6}|hsl\([\d.\s,%]+\))$/i

function colorDelCielo(heroes: InicioVista['heroes']): string {
  const color = [heroes[0]?.colorFondo, heroes[0]?.color].find((c) => c && COLOR_SEGURO.test(c))
  return `color-mix(in oklab, ${color ?? 'var(--primary)'} 62%, black)`
}

function Banners({ data }: { data: InicioVista }) {
  const { heroes, categoriaActiva } = data
  if (heroes.length === 0) {
    return categoriaActiva ? null : <RetailEmptyState title="Novedades" description="Cuando haya beneficios destacados, aparecerán aquí." />
  }
  return (
    <section aria-label="Beneficios destacados" data-inicio-cielo className="relative isolate">
      {/* La franja toma el color del primer banner. En el teléfono, la fila de ubicación la continúa (`rediseno.css`). */}
      <style>{`:root{--rd-cielo:${colorDelCielo(heroes)}}`}</style>
      <div aria-hidden className="absolute -top-4 left-[calc(50%-50vw)] -z-10 h-56 w-screen rounded-b-(--rd-radio-hoja) bg-(--rd-cielo) lg:h-52" />
      <CarruselBanners total={heroes.length}>
        {heroes.map((hero, i) => (
          <Link
            key={`${hero.href}-${i}`}
            href={hero.href}
            aria-label={`${hero.titulo || hero.cta} · ${hero.empresa}`}
            className={cn('block w-[83vw] max-w-[20rem] shrink-0 snap-start rounded-2xl lg:w-[16.9rem]', FOCO)}
          >
            <TarjetaBanner hero={hero} compacta className="aspect-[4/5] w-full" prioridad={i < 2} />
            {llevaPie(hero) ? <PieBanner hero={hero} compacta /> : null}
          </Link>
        ))}
      </CarruselBanners>
    </section>
  )
}

function Relampago({ data, ofertas }: { data: InicioVista; ofertas: readonly OfertaPublica[] }) {
  const ahora = new Date()
  const lista = relampagoDelInicio({ promos: data.promocionesNovedades.relampago ?? data.promocionesNovedades.porVencer, ofertas, heroes: data.heroes, ahora })
  if (lista.length === 0) return null
  return (
    <section aria-labelledby="inicio-relampago" data-testid="relampago" className="-mx-4 mt-6 bg-(--rd-amarillo) px-4 py-4 text-(--rd-amarillo-tinta) lg:mx-0 lg:mt-7 lg:rounded-(--rd-radio-tarjeta) lg:p-5">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 id="inicio-relampago" className="text-h2">
          Relámpago
        </h2>
        <p className="text-small font-semibold">Terminan en 7 días o menos</p>
      </div>
      <ul className={cn(CARRIL, 'gap-2.5 lg:grid lg:grid-cols-5 lg:overflow-visible')}>
        {lista.map((o) => (
          <li key={`${o.tipo}-${o.id}`} className="flex w-[8.5rem] shrink-0 lg:w-auto">
            <Link href={o.href} className={cn('flex w-full flex-col rounded-(--rd-radio-tarjeta) bg-background p-1.5 pb-2.5 text-foreground', FOCO)}>
              <span className="relative block">
                <Foto src={o.imagen} nombre={o.empresa} sizes="(min-width: 1024px) 13rem, 8rem" className="aspect-[1.15] w-full rounded-2xl" />
                {o.sello ? (
                  <PromoBadge tono="hot" className="absolute left-1.5 top-1.5">
                    {o.sello}
                  </PromoBadge>
                ) : null}
              </span>
              <span className="flex flex-1 flex-col px-1.5 pt-2">
                {o.precio ? (
                  <span className="flex flex-wrap items-baseline gap-x-1.5 tabular-nums">
                    <span className="text-h3">{o.precio}</span>
                    {o.precioAntes ? (
                      <s className="text-caption text-muted-foreground">
                        <span className="sr-only">Antes </span>
                        {o.precioAntes}
                      </s>
                    ) : null}
                  </span>
                ) : null}
                <span className="line-clamp-2 text-small">{o.titulo}</span>
                <span className="sr-only">{o.empresa}</span>
                <span className="mt-auto flex items-center gap-1 pt-1.5 text-caption font-bold text-destructive">
                  <Clock className="size-3.5 shrink-0" aria-hidden />
                  {tiempoRestante(o.hasta, ahora)}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Membresias({ data }: { data: InicioVista }) {
  const { planes, planesTotal: total, categoriaActiva } = data
  if (planes.length === 0) {
    return categoriaActiva ? null : <RetailEmptyState title="Membresías" description="Cuando haya membresías publicadas, aparecerán aquí." />
  }
  const verTodas = categoriaActiva ? `/cliente/planes?todos=1&categoria=${encodeURIComponent(categoriaActiva)}` : '/cliente/planes?todos=1'
  return (
    <Seccion id="inicio-membresias" titulo="Membresías para ti" enlace={{ href: verTodas, texto: total > 3 ? `Ver las ${total}` : 'Ver todas' }}>
      <ul className={cn(CARRIL, 'lg:grid lg:grid-cols-3')}>
        {planes.slice(0, 3).map((p) => (
          <li key={p.id} className="flex w-[17rem] shrink-0 lg:w-auto">
            <Link href={p.href} className={cn('flex w-full items-center gap-3 rounded-(--rd-radio-tarjeta) bg-card p-2.5', FOCO)}>
              <Foto src={p.imagen} nombre={p.empresa} sizes="5rem" className="size-20 shrink-0 rounded-2xl" />
              <span className="min-w-0 flex-1">
                <span className="line-clamp-1 text-body font-bold">{p.nombre}</span>
                <span className="line-clamp-1 text-caption text-muted-foreground">{p.empresa}</span>
                <span className="mt-1 flex flex-wrap items-baseline gap-x-1">
                  <span className="text-h3 tabular-nums">{p.precio}</span>
                  <span className="text-caption text-muted-foreground">{p.periodo}</span>
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Seccion>
  )
}

function Negocios({ data, miembroDe }: { data: InicioVista; miembroDe: readonly string[] }) {
  const { empresasScroll: empresas, categoriaActiva } = data
  if (empresas.length === 0) return null
  const verTodos = categoriaActiva ? `/cliente/explorar?category=${encodeURIComponent(categoriaActiva)}` : '/cliente/explorar'
  return (
    <Seccion id="inicio-negocios" titulo="Negocios para ti" enlace={{ href: verTodos, texto: 'Descubrir' }}>
      <ul className={cn(CARRIL, 'lg:grid lg:grid-cols-5 lg:overflow-visible')}>
        {empresas.map((e) => (
          <li key={e.id} className="w-48 shrink-0 lg:w-auto lg:nth-[n+6]:hidden">
            <Link href={e.href} className={cn('block rounded-(--rd-radio-tarjeta)', FOCO)}>
              <span className="relative mb-5 block">
                <Foto src={e.bannerUrl ?? e.logoUrl} nombre={e.nombre} sizes="(min-width: 1024px) 14rem, 12rem" className="aspect-[1.9] w-full rounded-(--rd-radio-tarjeta)" />
                <Foto src={e.logoUrl} nombre={e.nombre} sizes="3rem" className="absolute -bottom-3 left-3 size-11 rounded-xl ring-3 ring-background" />
              </span>
              <span className="line-clamp-1 text-body font-bold">{e.nombre}</span>
              <span className="block text-caption text-muted-foreground">{etiquetaDeNegocio(e.etiquetaRelacion, miembroDe.includes(e.slug))}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Seccion>
  )
}

function Experiencias({ data }: { data: InicioVista }) {
  if (data.experiencias.length === 0) return null
  return (
    <Seccion id="inicio-experiencias" titulo="Experiencias y excursiones" enlace={{ href: '/cliente/excursiones', texto: 'Ver todas' }}>
      <ul className={cn(CARRIL, 'lg:grid lg:grid-cols-3')}>
        {data.experiencias.map((e) => (
          <li key={e.id} className="flex w-60 shrink-0 lg:w-auto">
            <Link href={e.href} className={cn('flex w-full items-center gap-3 rounded-(--rd-radio-tarjeta) bg-card p-2.5', FOCO)}>
              <Foto src={e.imagen} nombre={e.nombre} sizes="4rem" className="size-16 shrink-0 rounded-2xl" />
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-body font-bold">{e.nombre}</span>
                <span className="line-clamp-1 text-caption text-muted-foreground">{e.duracion ?? e.empresa}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Seccion>
  )
}

/**
 * EL INICIO DEL CLIENTE CON EL DISEÑO NUEVO (aprobado 2026-12-29). Tiene los mismos bloques que el de siempre
 * (`InicioRetail`) en el orden aprobado; las reglas están en `@/modules/home/inicio-nuevo`.
 *
 * Los tamaños de letra salen de las clases de la guía: lo vigila `tests/rediseno.test.ts`.
 */
export function InicioNuevo({
  data,
  personal,
  ofertas,
  miBloque,
  fotos,
}: {
  data: InicioVista
  personal: PanelPersonal
  /** Todas las ofertas públicas vivas: de aquí salen «Con descuento hoy» y parte de Relámpago. */
  ofertas: readonly OfertaPublica[]
  /** Con un filtro de categoría no se pinta: ahí se enseña solo lo de la categoría. */
  miBloque: MiBloque | null
  fotos: Readonly<Record<string, string>>
}) {
  const activa = data.categoriaActiva
  const hay = (tipo: InicioVista['bloques'][number]) => data.bloques.includes(tipo)

  const paraTi: TarjetaDeOferta[] = data.promocionesNovedades.paraTi.map((p) => ({
    id: p.id,
    href: p.href,
    titulo: p.titulo,
    empresa: p.empresa.nombre,
    imagen: p.imagenUrl,
    sello: selloDeDescuento(p.descuentoTexto),
    precio: p.precioTexto,
    exclusiva: p.esPrivadaMiembros,
  }))
  const conDescuento: TarjetaDeOferta[] = ofertas.map((o) => {
    const porcentaje = porcentajeDeDescuento(o.precioAntes, o.precioAhora)
    return {
      id: o.id,
      href: `/cliente/ofertas/${o.id}`,
      titulo: o.title,
      empresa: o.empresa.name,
      imagen: o.imageUrl,
      sello: porcentaje > 0 ? `−${porcentaje}%` : null,
      precio: precioCorto(o.precioAhora, o.currency),
      precioAntes: porcentaje > 0 ? precioCorto(o.precioAntes, o.currency) : null,
      nota: o.comercial.lineaFinanciacion,
    }
  })

  const bloques: Record<BloqueOrdenable, React.ReactNode> = {
    MEMBRESIAS: <Membresias data={data} />,
    DESTACADAS: <Negocios data={data} miembroDe={miBloque?.miembroDe ?? []} />,
    EXPERIENCIAS: <Experiencias data={data} />,
  }

  const sinContenidoEnCategoria =
    Boolean(activa) && data.empresasScroll.length === 0 && data.planes.length === 0 && data.heroes.length === 0 && data.promocionesNovedades.total === 0

  return (
    <div className="min-w-0">
      <CelebracionBienvenida />
      {!personal.walletError && personal.engagement.popups ? <PopupInteligente candidato={personal.popup} /> : null}
      <h1 className="sr-only">Inicio</h1>

      {hay('HERO') ? <Banners data={data} /> : null}

      {hay('CATEGORIAS') ? (
        <Categorias categorias={data.categorias} activa={activa} fotos={fotos} atajos={activa ? [] : tarjetasCortas(data.empresasScroll, ofertas)} />
      ) : null}

      {miBloque && !activa ? <MiBloqueDelInicio {...miBloque} /> : null}

      <Relampago data={data} ofertas={ofertas} />

      {hay('HERO') && paraTi.length > 0 ? (
        <Seccion id="inicio-ofertas" titulo="Ofertas para ti" enlace={activa ? undefined : { href: '/cliente/novedades', texto: 'Ver todas' }}>
          <RejillaDeOfertas ofertas={paraTi} />
        </Seccion>
      ) : null}

      {conDescuento.length > 0 ? (
        <Seccion id="inicio-descuentos" titulo="Con descuento hoy" enlace={{ href: '/cliente/explorar?ver=ofertas', texto: 'Ver todas' }}>
          <RejillaDeOfertas ofertas={conDescuento} />
        </Seccion>
      ) : null}

      {ordenDeBloques(data.bloques, data.revisionId !== null).map((t) => (
        <Fragment key={t}>{bloques[t]}</Fragment>
      ))}

      {sinContenidoEnCategoria ? (
        <div className="my-8 rounded-(--rd-radio-tarjeta) bg-card p-8 text-center">
          <Store className="mx-auto size-10 text-muted-foreground" aria-hidden />
          <h2 className="mt-3 text-h3">No hay negocios en «{data.categorias.find((c) => c.slug === activa)?.name ?? activa}» todavía</h2>
          <p className="mt-1 text-small text-muted-foreground">
            Pronto se sumarán más opciones y membresías en esta categoría. Mientras tanto, puedes explorar todo el catálogo.
          </p>
          <Link href="/cliente/inicio" scroll={false} className={cn('mt-4 inline-flex min-h-11 items-center rounded-full bg-primary px-5 text-small font-bold text-primary-foreground', FOCO)}>
            Ver todas las categorías
          </Link>
        </div>
      ) : null}

      <Link href="/cliente/invita-y-gana" className={cn('mt-7 flex items-center gap-3 rounded-(--rd-radio-tarjeta) bg-primary/10 p-4', FOCO)}>
        <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
          <Gift className="size-5" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-h3">Invita y gana</span>
          <span className="block text-caption text-muted-foreground">Tus amigos reciben un regalo de bienvenida y tú sumas puntos.</span>
        </span>
        <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
      </Link>
    </div>
  )
}
