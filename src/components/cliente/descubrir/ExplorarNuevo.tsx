import Link from 'next/link'
import type { ReactNode } from 'react'
import { ChevronRight, Search } from 'lucide-react'
import { FotoProducto } from '@/components/cliente/inicio-nuevo/FotoProducto'
import { TarjetaProducto } from '@/components/cliente/inicio-nuevo/Tarjeta'
import { ORDENES, ordenesDeExplorar, type OrdenDeCategoria, type TarjetaDeDescuento } from '@/modules/descubrir/reglas'
import type { ProductoDelInicio } from '@/modules/home/inicio-nuevo'
import { OrdenarProductos } from './OrdenarProductos'
import { Titulo } from './Titulo'

export interface CategoriaDeExplorar {
  readonly id: string
  readonly slug: string
  readonly name: string
}

export interface NegocioDeExplorar {
  readonly id: string
  readonly slug: string
  readonly name: string
  readonly foto: string | null
}

function Circulo({ href, foto, nombre }: { href: string; foto: string | null; nombre: string }) {
  return (
    <Link href={href}>
      <FotoProducto src={foto} nombre={nombre} sizes="4.25rem" className="des-exr-foto" />
      <span>{nombre}</span>
    </Link>
  )
}

const MAX_DESTACADOS = 6
const MAX_EN_CATEGORIA = 9
const enExplorar = (slug?: string) => (slug ? `/cliente/explorar?en=${encodeURIComponent(slug)}` : '/cliente/explorar')

/** Explorar: las categorías a la izquierda y, a la derecha, sus negocios, lo que está en oferta y sus productos. */
export function Explorar({
  categorias,
  activa,
  fotos,
  negocios,
  descuentos,
  productos,
  orden,
  hayPedidos,
}: {
  categorias: readonly CategoriaDeExplorar[]
  /** `null` = «Destacado». */
  activa: CategoriaDeExplorar | null
  fotos: Readonly<Record<string, string>>
  negocios: readonly NegocioDeExplorar[]
  descuentos: readonly TarjetaDeDescuento[]
  productos: readonly ProductoDelInicio[]
  orden: OrdenDeCategoria
  hayPedidos: boolean
}) {
  const visibles = activa ? MAX_EN_CATEGORIA : MAX_DESTACADOS
  const todosLosNegocios = `/cliente/explorar?ver=negocios${activa ? `&category=${encodeURIComponent(activa.slug)}` : ''}`
  return (
    <div className="ini des" data-sin-encabezado="explorar">
      <h1 className="sr-only">Explorar</h1>
      <div className="des-tit des-ext">
        <Link href="/cliente/buscar" className="des-busca">
          <Search className="size-[1.125rem] shrink-0" aria-hidden />
          Buscar productos o negocios
        </Link>
      </div>
      <div className="des-expl">
        <nav aria-label="Categorías" className="des-exn">
          {[null, ...categorias].map((c) => (
            <Link key={c?.id ?? 'destacado'} href={enExplorar(c?.slug)} replace aria-current={(activa?.slug ?? null) === (c?.slug ?? null) ? 'page' : undefined}>
              {c?.name ?? 'Destacado'}
            </Link>
          ))}
        </nav>
        <div className="des-exc">
          {activa || categorias.length === 0 ? null : (
            <div className="des-exr">
              {categorias.map((c) => (
                <Circulo key={c.id} href={enExplorar(c.slug)} foto={fotos[c.slug] ?? null} nombre={c.name} />
              ))}
            </div>
          )}
          {negocios.length > 0 ? (
            <section aria-labelledby="des-negocios">
              {/* Con más negocios de los que caben, el título lleva a la lista completa, igual que «Con descuento». */}
              {negocios.length > visibles ? (
                <Link href={todosLosNegocios} className="des-exh">
                  <h2 id="des-negocios">Negocios</h2>
                  <ChevronRight aria-hidden />
                </Link>
              ) : (
                <h2 id="des-negocios">Negocios</h2>
              )}
              <div className="des-exr">
                {negocios.slice(0, visibles).map((n) => (
                  <Circulo key={n.id} href={`/cliente/empresas/${n.slug}`} foto={n.foto} nombre={n.name} />
                ))}
              </div>
            </section>
          ) : null}
          <section aria-labelledby="des-descuento">
            {/* Se queda aunque hoy no haya descuentos: por aquí se entra también a Promociones y a Membresías. */}
            <Link href="/cliente/explorar?ver=ofertas" className="des-exh">
              <h2 id="des-descuento">Con descuento</h2>
              <ChevronRight aria-hidden />
            </Link>
            {descuentos.length > 0 ? (
              <div className="ini-rail des-exo-fila">
                {descuentos.map((t) => (
                  <Link key={t.id} href={t.href} className="des-exo">
                    <FotoProducto src={t.imagen} nombre={t.nombre} sizes="6rem" className="des-exo-foto" />
                    <b className="ini-pr">
                      <span className="sr-only">{t.nombre}, </span>
                      {t.precio}
                    </b>
                    {t.etiqueta ? (
                      <span className="ini-tag" data-membego={t.etiqueta.startsWith('-') ? undefined : ''}>
                        {t.etiqueta}
                      </span>
                    ) : null}
                  </Link>
                ))}
              </div>
            ) : null}
          </section>
          <section aria-labelledby="des-productos">
            <div className="des-exh des-entre">
              <h2 id="des-productos">{activa?.name ?? (hayPedidos ? 'Lo más pedido' : 'Destacado')}</h2>
              {productos.length > 1 ? <OrdenarProductos base={enExplorar(activa?.slug)} orden={orden} opciones={ordenesDeExplorar(hayPedidos)} /> : null}
            </div>
            {productos.length > 0 ? (
              <div className="ini-mas des-sin-borde">
                {productos.map((p) => (
                  <TarjetaProducto key={p.id} p={p} />
                ))}
              </div>
            ) : (
              <p className="ini-mut des-nota">Aún no hay productos aquí.</p>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}

/** Una categoría, a la que se llega desde el Inicio: sus productos, ordenables como en la demo. */
export function ExplorarCategoria({ categoria, orden, productos }: { categoria: CategoriaDeExplorar; orden: OrdenDeCategoria; productos: readonly ProductoDelInicio[] }) {
  const aqui = `/cliente/explorar?category=${encodeURIComponent(categoria.slug)}`
  return (
    <div className="ini des" data-sin-encabezado="explorar">
      <Titulo texto={categoria.name} volver="/cliente/inicio" />
      <div className="des-pad">
        <nav aria-label="Ordenar" className="des-chips des-varias">
          {ORDENES.map((o) => (
            <Link key={o.id} href={o.id === 'rec' ? aqui : `${aqui}&orden=${o.id}`} replace scroll={false} className="des-chip" aria-current={orden === o.id ? 'page' : undefined}>
              {o.nombre}
            </Link>
          ))}
        </nav>
        {productos.length > 0 ? (
          <div className="ini-mas des-sin-borde">
            {productos.map((p) => (
              <TarjetaProducto key={p.id} p={p} />
            ))}
          </div>
        ) : (
          <Vacio texto="Aún no hay productos aquí" href="/cliente/inicio" accion="Ver inicio" />
        )}
      </div>
    </div>
  )
}

/** Una pantalla sin nada que mostrar: el título y una salida. */
export function Vacio({ texto, href, accion }: { texto: string; href?: string; accion?: string }) {
  return (
    <div className="ini-vacio">
      <h2 className="des-sec">{texto}</h2>
      {href ? (
        <Link href={href} className="ini-pill">
          {accion}
        </Link>
      ) : null}
    </div>
  )
}

/** Las listas a las que llevan enlaces de siempre (todos los negocios, todos los productos): título y resultados. */
export function ExplorarLista({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="ini des" data-sin-encabezado="explorar">
      <Titulo texto={titulo} volver="/cliente/explorar" />
      <div className="des-pad">{children}</div>
    </div>
  )
}
