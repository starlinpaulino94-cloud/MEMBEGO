import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { Avatar } from '@/components/cliente/inicio-nuevo/TarjetaPortada'
import { TarjetaProducto } from '@/components/cliente/inicio-nuevo/Tarjeta'
import type { FiltrosDeBusqueda as Filtros, NombreConFoto, TarjetaDeDescuento } from '@/modules/descubrir/reglas'
import { Vacio } from './ExplorarNuevo'
import { FiltrosDeBusqueda } from './FiltrosDeBusqueda'
import { FotoFila } from './FotoFila'
import { Populares } from './Populares'

/** LOS RESULTADOS, en el orden de la demo: filtros, negocios, productos (con las excursiones entre ellos) y promociones. */
export function ResultadosNuevos({
  q,
  corregido,
  filtros,
  categorias,
  negocios,
  productos,
  promociones,
  populares,
}: {
  q: string
  /** La búsqueda más parecida, cuando lo escrito no encontró nada. */
  corregido: string | null
  filtros: Filtros
  categorias: readonly { slug: string; name: string }[]
  negocios: readonly { id: string; slug: string; name: string; logoUrl: string | null; ciudad: string | null }[]
  productos: readonly (TarjetaDeDescuento | Omit<TarjetaDeDescuento, 'nota'>)[]
  promociones: readonly { id: string; titulo: string; imagenUrl: string | null; company: { name: string } | null }[]
  populares: readonly NombreConFoto[]
}) {
  const nada = negocios.length === 0 && productos.length === 0
  return (
    <>
      <div className="des-pad">
        <FiltrosDeBusqueda q={q} filtros={filtros} categorias={categorias} />
        {corregido ? (
          <p>
            No hay resultados de <b>{q}</b>. Te mostramos <b>{corregido}</b>.
          </p>
        ) : null}
        {negocios.map((n) => (
          <Link key={n.id} href={`/cliente/empresas/${n.slug}`} className="des-c des-plan">
            <Avatar nombre={n.name} logo={n.logoUrl} />
            <span className="des-x">
              <b>{n.name}</b>
              <span className="ini-mut">{n.ciudad ? `Tienda en ${n.ciudad}` : 'Tienda'}</span>
            </span>
            <ChevronRight className="des-flecha" aria-hidden />
          </Link>
        ))}
        {productos.length > 0 ? (
          <section aria-labelledby="des-productos">
            <h2 id="des-productos" className="des-sec">
              {productos.length} {productos.length === 1 ? 'producto' : 'productos'}
            </h2>
            <div className="ini-mas des-sin-borde">
              {productos.map((p) => (
                <TarjetaProducto key={p.id} p={p} nota={'nota' in p ? p.nota : null} />
              ))}
            </div>
          </section>
        ) : nada ? (
          <Vacio texto="No encontramos nada con ese nombre" href="/cliente/explorar" accion="Ver categorías" />
        ) : null}
        {promociones.length > 0 ? (
          <section aria-labelledby="des-promociones" className="des-filas">
            <h2 id="des-promociones" className="des-sec">
              Promociones
            </h2>
            {promociones.map((p) => (
              <FotoFila key={p.id} foto={p.imagenUrl} titulo={p.titulo} linea={p.company?.name ?? ''} href={`/cliente/promociones/${p.id}`} />
            ))}
          </section>
        ) : null}
      </div>
      {nada ? <Populares populares={populares} /> : null}
    </>
  )
}
