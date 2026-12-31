import { AccionObtenerOferta } from '@/components/deals/AccionObtenerOferta'
import Link from 'next/link'
import { BadgePercent, Heart, Search, ShoppingBag, Store } from 'lucide-react'
import { requireRole } from '@/lib/auth/guards'
import { getCompaniesPublic, getCategoriesPublic, getCatalogoPublicoGlobal, getPromotionsPublic } from '@/modules/marketplace/cached'
import { ofertasPublicas } from '@/modules/deals/publico'
import { getGuardadasIds, getSeguidasIds } from '@/modules/social/queries'
import { PromotionCard } from '@/components/public/PromotionCard'
import { SavePromoButton } from '@/components/cliente/SavePromoButton'
import { normalizarBusqueda, normalizarPagina } from '@/modules/catalog/publico-nucleo'
import { claveDeItem, indiceDeOfertas } from '@/modules/comercio/vitrina'
import { ExplorarEmpresasList } from '@/components/cliente/ExplorarEmpresasList'
import { TarjetaCatalogoPublica } from '@/components/catalogo/TarjetaCatalogoPublica'
import { TarjetaOferta } from '@/components/deals/TarjetaOferta'
import { EmptyState } from '@/components/system/EmptyState'
import { PageHeader } from '@/components/ui/page-header'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { Explorar, ExplorarCategoria, ExplorarLista } from '@/components/cliente/descubrir/ExplorarNuevo'
import { Vacio } from '@/components/cliente/descubrir/Vacio'
import { NegociosLista } from '@/components/cliente/descubrir/NegociosLista'
import { CabeceraDeOfertas } from '@/components/cliente/descubrir/OfertasNuevo'
import { excursionesDeExplorar, pedidosPorProducto, tarjetasDeDescuento } from '@/modules/descubrir/datos'
import { TarjetaProducto } from '@/components/cliente/inicio-nuevo/Tarjeta'
import { conDescuento, hayMasPedidos, ordenarProductos, ordenDe } from '@/modules/descubrir/reglas'
import type { ProductoDelInicio } from '@/modules/home/inicio-nuevo'
import { cargarProductos, fotosDeCategorias } from '@/modules/home/inicio-nuevo-datos'
import { redisenoEncendido } from '@/modules/rediseno/interruptor'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Marketplace',
  description: 'Ofertas y negocios de Membego, para cualquiera',
}

/**
 * El Marketplace tiene dos pestañas. Productos y servicios viven en la página de cada negocio; sus listas
 * (`?ver=productos|servicios`) siguen respondiendo para «Ver todo» del inicio y del buscador, sin pestaña propia.
 */
type Vista = 'negocios' | 'productos' | 'servicios' | 'ofertas'
const VISTAS: readonly Vista[] = ['negocios', 'productos', 'servicios', 'ofertas']
const PESTANAS: readonly { id: Vista; label: string; icon: typeof Store }[] = [
  { id: 'ofertas', label: 'Ofertas', icon: BadgePercent },
  { id: 'negocios', label: 'Negocios', icon: Store },
]
const POR_PAGINA = 24

/**
 * MARKETPLACE — lo que cualquier cuenta puede obtener, sin ser cliente de nadie.
 *
 * Dos pestañas, OFERTAS (promociones y ofertas públicas) y NEGOCIOS, con UNA taxonomía transversal
 * (las categorías de negocio): elegir «Comida» filtra las pizzerías Y sus ofertas. Lo de cada negocio
 * (membresías, beneficios, promociones privadas, catálogo) está en su página. Los datos son las mismas
 * proyecciones públicas de la vitrina (sin stock exacto, sin costos), con las mismas tarjetas.
 */
export default async function ExplorarPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const user = await requireRole('CLIENTE')
  const params = await searchParams
  const ver: Vista = VISTAS.includes(params.ver as Vista) ? (params.ver as Vista) : 'negocios'

  const search = typeof params.q === 'string' ? params.q.trim().slice(0, 80) : ''
  const category = typeof params.category === 'string' ? params.category.slice(0, 80) : ''
  const pagina = normalizarPagina(typeof params.pagina === 'string' ? params.pagina : undefined)

  const categorias = await getCategoriesPublic().catch(() => [])
  const categoriaActiva = categorias.find((c) => c.slug === category)
  // Una categoría desconocida en la URL no filtra nada (texto libre).
  const categoriaNegocio = categoriaActiva?.slug

  /** Enlaces que conservan búsqueda y categoría al cambiar de pestaña, y viceversa. */
  const href = (cambios: { ver?: Vista; category?: string | null; q?: string | null; pagina?: number }) => {
    const qs = new URLSearchParams()
    const q = cambios.q === undefined ? search : cambios.q
    const cat = cambios.category === undefined ? category : cambios.category
    const v = cambios.ver ?? ver
    if (q) qs.set('q', q)
    if (cat) qs.set('category', cat)
    if (v !== 'negocios') qs.set('ver', v)
    if (cambios.pagina && cambios.pagina > 0) qs.set('pagina', String(cambios.pagina))
    const s = qs.toString()
    return `/cliente/explorar${s ? `?${s}` : ''}`
  }

  const filtrando = Boolean(search || category)

  // ── Datos de la pestaña activa (solo lo que se va a pintar) ──────────────
  let companies: Awaited<ReturnType<typeof getCompaniesPublic>> = []
  let seguidas = new Set<string>()
  let items: Awaited<ReturnType<typeof getCatalogoPublicoGlobal>> = { items: [], hayMas: false }
  let ofertas: Awaited<ReturnType<typeof ofertasPublicas>> = []
  let promociones: Awaited<ReturnType<typeof getPromotionsPublic>> = []
  let guardadas = new Set<string>()
  if (ver === 'negocios') {
    ;[companies, seguidas] = await Promise.all([
      getCompaniesPublic({ search: search || undefined, category: category || undefined, limit: 100 }),
      getSeguidasIds(user.metadata.dbUserId),
    ])
  } else if (ver === 'ofertas') {
    ;[promociones, ofertas, guardadas] = await Promise.all([
      getPromotionsPublic({ search: search || undefined, category: categoriaNegocio, limit: 48 }),
      ofertasPublicas({ q: search || undefined, categoriaNegocio, limite: 48 }),
      getGuardadasIds(user.metadata.dbUserId).catch(() => new Set<string>()),
    ])
  } else {
    ;[items, ofertas] = await Promise.all([
      getCatalogoPublicoGlobal({
        q: normalizarBusqueda(search),
        categoriaNegocio,
        pagina,
        limite: POR_PAGINA,
        origen: 'EMPRESAS',
        ...(ver === 'servicios' ? { tipo: 'SERVICE' as const } : {}),
      }),
      // Para pintar «antes / ahora» en las tarjetas de los productos que tienen oferta.
      ofertasPublicas({ categoriaNegocio, limite: 60 }).catch(() => []),
    ])
    if (ver === 'productos') items = { ...items, items: items.items.filter((i) => i.type !== 'SERVICE') }
  }
  const ofertaPorItem = indiceDeOfertas(ofertas)

  // ── Las ofertas: las mismas tarjetas en los dos diseños ──────────────────
  const rejillaDeOfertas = (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
      {promociones.map((p) => (
        <div key={p.id} className="relative">
          <PromotionCard promotion={p} hrefBase="/cliente/promociones" esquinaLibre />
          <SavePromoButton promocionId={p.id} guardada={guardadas.has(p.id)} />
        </div>
      ))}
      {ofertas.map((o) => (
        <TarjetaOferta key={o.id} oferta={o} espacio="app" accion={<AccionObtenerOferta oferta={o} retorno={href({})} />} />
      ))}
    </div>
  )
  const paginacion =
    pagina > 0 || items.hayMas ? (
      <nav className="flex justify-between text-small" aria-label="Paginación">
        {pagina > 0 ? (
          <Link href={href({ pagina: pagina - 1 })} className="text-primary hover:underline">
            ← Anteriores
          </Link>
        ) : (
          <span />
        )}
        {items.hayMas ? (
          <Link href={href({ pagina: pagina + 1 })} className="text-primary hover:underline">
            Siguientes →
          </Link>
        ) : (
          <span />
        )}
      </nav>
    ) : null

  // ── Diseño nuevo: las pantallas de la demo, con estos mismos datos ───────
  if (await redisenoEncendido(user.email)) {
    const para = { supabaseId: user.supabaseId }
    if (ver === 'ofertas') {
      const [ofertasParaMi, productos] = await Promise.all([ofertasPublicas({ limite: 48, para }), cargarProductos()])
      const tarjetas = conDescuento(await tarjetasDeDescuento(ofertasParaMi), productos)
      return (
        <div className="ini des" data-sin-encabezado="explorar">
          <CabeceraDeOfertas activa="descuento" />
          <div className="des-pad">
            {tarjetas.length > 0 ? (
              <div className="ini-mas des-sin-borde">
                {tarjetas.map((t) => (
                  <TarjetaProducto key={t.id} p={t} nota={t.nota} />
                ))}
              </div>
            ) : (
              <Vacio texto="Por ahora no hay ofertas con descuento" />
            )}
          </div>
        </div>
      )
    }

    const ordenar = (lista: readonly ProductoDelInicio[], negocios: readonly { slug: string; averageRating?: unknown }[], pedidos: Readonly<Record<string, number>>) =>
      ordenarProductos(lista, ordenDe(params.orden), new Map(negocios.map((c) => [c.slug, Number(c.averageRating ?? 0)])), pedidos)

    // Una categoría abierta desde el Inicio.
    if (ver === 'negocios' && params.ver === undefined && !search && categoriaActiva) {
      const [productos, excursiones] = await Promise.all([cargarProductos({ categoriaNegocio }), excursionesDeExplorar()])
      const todo = [...excursiones.filter((e) => e.categorias.includes(categoriaActiva.slug)), ...productos]
      return <ExplorarCategoria categoria={categoriaActiva} orden={ordenDe(params.orden)} productos={ordenar(todo, companies, {})} />
    }

    // Explorar: categorías a la izquierda y productos a la derecha.
    if (ver === 'negocios' && params.ver === undefined && !search) {
      const activa = categorias.find((c) => c.slug === params.en) ?? null
      const suya = activa ? { categoriaNegocio: activa.slug } : {}
      const [negocios, productos, excursiones, pedidos, ofertasParaMi, fotos] = await Promise.all([
        activa ? getCompaniesPublic({ category: activa.slug, limit: 100 }) : companies,
        cargarProductos(suya),
        excursionesDeExplorar(),
        pedidosPorProducto(),
        ofertasPublicas({ ...suya, limite: 48, para }),
        activa ? {} : fotosDeCategorias(categorias.map((c) => c.slug)),
      ])
      const todo = [...productos, ...excursiones.filter((e) => !activa || e.categorias.includes(activa.slug))]
      return (
        <Explorar
          categorias={categorias}
          activa={activa}
          fotos={fotos}
          negocios={negocios.map((n) => ({ id: n.id, slug: n.slug, name: n.name, foto: n.bannerUrl ?? n.logoUrl }))}
          descuentos={conDescuento(await tarjetasDeDescuento(ofertasParaMi), productos)}
          productos={ordenar(todo, negocios, pedidos)}
          orden={ordenDe(params.orden)}
          hayPedidos={hayMasPedidos(pedidos)}
        />
      )
    }

    // Listas completas: enlaces que la app ya reparte (todos los negocios, todo el catálogo, una búsqueda).
    if (ver === 'negocios') {
      return (
        <ExplorarLista titulo={categoriaActiva && !search ? `Negocios de ${categoriaActiva.name}` : 'Negocios'}>
          {companies.length > 0 ? (
            <NegociosLista negocios={companies} seguidasIds={[...seguidas]} />
          ) : (
            <Vacio texto={search ? `Sin negocios para «${search}»` : 'Todavía no hay negocios aquí'} href="/cliente/explorar" accion="Ver categorías" />
          )}
        </ExplorarLista>
      )
    }
    // Las mismas tarjetas del Inicio, en el orden de la lista y con el precio de esta persona.
    const porId = new Map((await cargarProductos({ ids: items.items.map((i) => i.id) })).map((p) => [p.id, p]))
    const productos = items.items.flatMap((i) => porId.get(i.id) ?? [])
    return (
      <ExplorarLista titulo={ver === 'servicios' ? 'Servicios' : 'Productos'}>
        {productos.length > 0 ? (
          <div className="ini-mas des-sin-borde">
            {productos.map((p) => (
              <TarjetaProducto key={p.id} p={p} />
            ))}
          </div>
        ) : (
          <Vacio texto="Aún no hay productos aquí" href="/cliente/inicio" accion="Ver inicio" />
        )}
        {paginacion}
      </ExplorarLista>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={ver === 'productos' || ver === 'servicios' ? 'Productos y servicios' : 'Marketplace'}
        description="Ofertas y negocios para cualquiera. Obtén una oferta o sigue un negocio."
      />

      {/* Buscador — método GET a propósito: la búsqueda queda en la URL, se
          puede compartir y el botón "atrás" funciona. */}
      <search>
        <form action="/cliente/explorar" role="search">
          {category && <input type="hidden" name="category" value={category} />}
          {ver !== 'negocios' && <input type="hidden" name="ver" value={ver} />}
          <div className="relative">
            <Search aria-hidden className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
            <input
              name="q"
              type="search"
              defaultValue={search}
              maxLength={80}
              aria-label="Buscar negocios, productos, servicios y ofertas"
              placeholder="Buscar pizza, lavado, barbería, AirPods…"
              className="h-12 w-full rounded-xl border border-border bg-card pl-12 pr-4 text-base text-foreground outline-none transition placeholder:text-muted-foreground focus:border-ring focus:ring-2 focus:ring-ring/20"
            />
          </div>
        </form>
      </search>

      {/* Pestañas: qué estás explorando */}
      <nav aria-label="Qué explorar">
        <ul className="relative no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {PESTANAS.map((v) => {
            const activa = v.id === ver
            const Icon = v.icon
            return (
              <li key={v.id} className="shrink-0">
                <Link
                  href={href({ ver: v.id })}
                  aria-current={activa ? 'page' : undefined}
                  className={cn(
                    'inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-small font-semibold transition-colors',
                    activa ? 'bg-primary text-primary-foreground' : 'border border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground'
                  )}
                >
                  <Icon className="h-4 w-4" aria-hidden />
                  {v.label}
                </Link>
              </li>
            )
          })}
        </ul>
      </nav>

      {/* Chips de categoría: UNA taxonomía para negocios, productos, servicios y ofertas */}
      {categorias.length > 0 && (
        <nav aria-label="Categorías">
          <ul className="relative no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
            {[{ slug: null, name: 'Todas' }, ...categorias].map((cat) => {
              const activa = cat.slug === (category || null)
              return (
                <li key={cat.slug ?? 'todas'} className="shrink-0">
                  <Link
                    href={href({ category: cat.slug })}
                    aria-current={activa ? 'page' : undefined}
                    className={cn(
                      'inline-flex min-h-10 items-center rounded-full px-4 text-small font-semibold transition-colors',
                      activa ? 'bg-retail-deep text-white' : 'border border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground'
                    )}
                  >
                    {cat.name}
                  </Link>
                </li>
              )
            })}
          </ul>
        </nav>
      )}

      {/* ── Negocios ─────────────────────────────────────────────────────── */}
      {ver === 'negocios' &&
        (companies.length === 0 ? (
          <EmptyState
            icon={Store}
            title={search ? `Sin negocios para «${search}»` : 'Todavía no hay negocios aquí'}
            description={filtrando ? 'Prueba con otra palabra, otra categoría, o mira los productos y las ofertas.' : 'Vuelve pronto: se van sumando negocios nuevos.'}
            action={
              filtrando ? (
                <Button asChild variant="outline">
                  <Link href="/cliente/explorar">Ver todos</Link>
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            <p className="text-small text-muted-foreground" role="status">
              {companies.length} {companies.length === 1 ? 'negocio' : 'negocios'}
              {categoriaActiva ? ` en ${categoriaActiva.name}` : ''}
              {search ? ` para «${search}»` : ''}
            </p>
            <ExplorarEmpresasList
              empresas={companies.map((c) => ({
                id: c.id,
                name: c.name,
                slug: c.slug,
                type: c.type,
                logoUrl: c.logoUrl,
                bannerUrl: c.bannerUrl,
                ciudad: c.ciudad,
                descripcion: c.description,
                totalMembersCount: c.totalMembersCount,
                activePromotionsCount: c.activePromotionsCount,
                averageRating: c.averageRating,
                isFeatured: c.isFeatured,
                desdePlan: c.desdePlan ?? null,
              }))}
              seguidasIds={[...seguidas]}
            />
          </>
        ))}

      {/* ── Productos / Servicios ────────────────────────────────────────── */}
      {(ver === 'productos' || ver === 'servicios') &&
        (items.items.length === 0 ? (
          <EmptyState
            icon={ShoppingBag}
            title={search ? `Sin ${ver} para «${search}»` : ver === 'servicios' ? 'Todavía no hay servicios publicados' : 'Todavía no hay productos publicados'}
            description={filtrando ? 'Prueba con otra palabra o quita los filtros.' : 'Los negocios van publicando su catálogo; vuelve pronto.'}
            action={
              filtrando ? (
                <Button asChild variant="outline">
                  <Link href={href({ q: null, category: null })}>Quitar filtros</Link>
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            <p className="text-small text-muted-foreground" role="status">
              {items.items.length} {ver === 'servicios' ? (items.items.length === 1 ? 'servicio' : 'servicios') : items.items.length === 1 ? 'producto' : 'productos'}
              {categoriaActiva ? ` en ${categoriaActiva.name}` : ''}
              {search ? ` para «${search}»` : ''}
            </p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
              {items.items.map((item) => (
                <TarjetaCatalogoPublica key={item.id} item={item} espacio="app" mostrarEmpresa oferta={ofertaPorItem.get(claveDeItem(item)) ?? null} />
              ))}
            </div>
            {(pagina > 0 || items.hayMas) && (
              <nav className="flex justify-between text-sm" aria-label="Paginación">
                {pagina > 0 ? (
                  <Link href={href({ pagina: pagina - 1 })} className="text-primary hover:underline">
                    ← Anteriores
                  </Link>
                ) : (
                  <span />
                )}
                {items.hayMas ? (
                  <Link href={href({ pagina: pagina + 1 })} className="text-primary hover:underline">
                    Siguientes →
                  </Link>
                ) : (
                  <span />
                )}
              </nav>
            )}
          </>
        ))}

      {/* ── Ofertas ──────────────────────────────────────────────────────── */}
      {ver === 'ofertas' && (
        <>
          {/* Lo guardado y lo privado de sus negocios no es del Marketplace: tiene su propia lista. */}
          <Button asChild variant="outline">
            <Link href="/cliente/promociones">
              <Heart aria-hidden /> Guardadas y de tus negocios
            </Link>
          </Button>
          {promociones.length + ofertas.length === 0 ? (
            <EmptyState
              icon={BadgePercent}
              title={search ? `Sin ofertas para «${search}»` : 'Por ahora no hay ofertas disponibles'}
              description={filtrando ? 'Prueba con otra palabra o quita los filtros.' : 'Los negocios van publicando sus ofertas; vuelve pronto.'}
              action={
                filtrando ? (
                  <Button asChild variant="outline">
                    <Link href={href({ q: null, category: null })}>Quitar filtros</Link>
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <>
              <p className="text-small text-muted-foreground" role="status">
                {promociones.length + ofertas.length} {promociones.length + ofertas.length === 1 ? 'oferta' : 'ofertas'}
                {categoriaActiva ? ` en ${categoriaActiva.name}` : ''}
                {search ? ` para «${search}»` : ''}
              </p>
              {rejillaDeOfertas}
            </>
          )}
        </>
      )}
    </div>
  )
}
