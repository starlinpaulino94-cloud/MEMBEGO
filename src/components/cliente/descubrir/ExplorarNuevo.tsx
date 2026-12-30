import Link from 'next/link'
import type { ReactNode } from 'react'
import { ChevronLeft, LayoutGrid, Search } from 'lucide-react'
import { Foto } from '@/components/cliente/inicio/Modulo'
import { ICONOS } from '@/components/cliente/inicio/VibeCategorias'
import { TarjetaProducto } from '@/components/cliente/inicio-nuevo/Tarjeta'
import { colorDeCategoria } from '@/modules/home/categorias-color'
import { ORDENES, type OrdenDeCategoria } from '@/modules/descubrir/reglas'
import type { ProductoDelInicio } from '@/modules/home/inicio-nuevo'

export interface CategoriaDeExplorar {
  readonly id: string
  readonly slug: string
  readonly name: string
}

/** El título de cada pantalla de Explorar, con el botón de volver cuando se llegó desde otra. */
function Titulo({ texto, volver }: { texto: string; volver?: string }) {
  return (
    <div className="des-tit">
      {volver ? (
        <Link href={volver} className="des-ico" aria-label="Volver">
          <ChevronLeft aria-hidden />
        </Link>
      ) : null}
      <h1>{texto}</h1>
    </div>
  )
}

/** El buscador gris de la demo: no escribe aquí, abre la pantalla de buscar. */
function AbrirBuscador() {
  return (
    <Link href="/cliente/buscar" className="des-busca">
      <Search className="size-4 shrink-0" aria-hidden />
      Buscar productos o negocios
    </Link>
  )
}

/** La portada de Explorar: buscador, categorías con foto y los negocios. */
export function ExplorarPortada({
  categorias,
  fotos,
  negocios,
}: {
  categorias: readonly CategoriaDeExplorar[]
  fotos: Readonly<Record<string, string>>
  negocios: ReactNode
}) {
  return (
    <div className="ini des" data-sin-encabezado="explorar">
      <Titulo texto="Explorar" />
      <div className="des-pad">
        <AbrirBuscador />
        {/* Lo guardado y las ofertas ya tenían su entrada aquí: la demo no las dibuja y se conservan. */}
        <nav aria-label="Qué explorar" className="des-chips">
          <Link href="/cliente/explorar?ver=ofertas" className="des-chip">
            Ofertas
          </Link>
          <Link href="/cliente/promociones" className="des-chip">
            Guardadas y de tus negocios
          </Link>
        </nav>
        {categorias.length > 0 ? (
          <ul className="des-g2">
            {categorias.map((c) => {
              const Icono = ICONOS[c.slug.toLowerCase()] ?? LayoutGrid
              const foto = fotos[c.slug]
              return (
                <li key={c.id}>
                  <Link href={`/cliente/explorar?category=${encodeURIComponent(c.slug)}`} className="des-cx" data-sin-foto={foto ? undefined : ''}>
                    {foto ? (
                      <Foto src={foto} nombre={c.name} sizes="(min-width: 64rem) 17rem, 50vw" className="des-cx-foto" />
                    ) : (
                      <span className={`des-cx-foto flex items-center justify-center text-vibe-deep ${colorDeCategoria(c.slug)}`}>
                        <Icono className="size-10" strokeWidth={1.4} aria-hidden />
                      </span>
                    )}
                    <b>{c.name}</b>
                  </Link>
                </li>
              )
            })}
          </ul>
        ) : null}
        {negocios}
      </div>
    </div>
  )
}

/** Una categoría: sus productos, ordenables como en la demo, y sus negocios. */
export function ExplorarCategoria({
  categoria,
  orden,
  productos,
  negocios,
}: {
  categoria: CategoriaDeExplorar
  orden: OrdenDeCategoria
  productos: readonly ProductoDelInicio[]
  negocios: ReactNode
}) {
  const aqui = `/cliente/explorar?category=${encodeURIComponent(categoria.slug)}`
  return (
    <div className="ini des" data-sin-encabezado="explorar">
      <Titulo texto={categoria.name} volver="/cliente/explorar" />
      <div className="des-pad">
        <nav aria-label="Ordenar" className="des-chips">
          {ORDENES.map((o) => (
            <Link key={o.id} href={o.id === 'rec' ? aqui : `${aqui}&orden=${o.id}`} replace scroll={false} className="des-chip" aria-current={orden === o.id ? 'page' : undefined}>
              {o.nombre}
            </Link>
          ))}
          <Link href={`${aqui}&ver=ofertas`} className="des-chip">
            Ofertas
          </Link>
        </nav>
        {productos.length > 0 ? (
          <div className="ini-mas des-sin-borde">
            {productos.map((p) => (
              <TarjetaProducto key={p.id} p={p} />
            ))}
          </div>
        ) : (
          <div className="ini-vacio">
            <h2 className="des-sec">Aún no hay productos aquí</h2>
          </div>
        )}
        {negocios}
      </div>
    </div>
  )
}

/** Las listas completas («Ver todas»): negocios encontrados, productos, servicios u ofertas. */
export function ExplorarLista({
  titulo,
  categorias,
  categoriaActiva,
  hrefDeCategoria,
  quitarBusqueda,
  busqueda,
  children,
}: {
  titulo: string
  categorias: readonly CategoriaDeExplorar[]
  categoriaActiva: string
  hrefDeCategoria: (slug: string | null) => string
  quitarBusqueda: string
  busqueda: string
  children: ReactNode
}) {
  return (
    <div className="ini des" data-sin-encabezado="explorar">
      <Titulo texto={titulo} volver="/cliente/explorar" />
      <div className="des-pad">
        <AbrirBuscador />
        {busqueda ? (
          <p className="des-filtro">
            <span>
              Para «<b>{busqueda}</b>»
            </span>
            <Link href={quitarBusqueda} className="ini-lnk">
              Quitar
            </Link>
          </p>
        ) : null}
        {categorias.length > 0 ? (
          <nav aria-label="Categorías" className="des-chips">
            {[{ id: 'todas', slug: null, name: 'Todas' }, ...categorias].map((c) => (
              <Link key={c.id} href={hrefDeCategoria(c.slug)} className="des-chip" aria-current={(c.slug ?? '') === categoriaActiva ? 'page' : undefined}>
                {c.name}
              </Link>
            ))}
          </nav>
        ) : null}
        {children}
      </div>
    </div>
  )
}
