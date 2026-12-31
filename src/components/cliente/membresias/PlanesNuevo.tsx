import Link from 'next/link'
import { Pantalla } from '@/components/cliente/cuenta/piezas'
import { Vacio } from '@/components/cliente/descubrir/ExplorarNuevo'
import type { PlanDelCatalogo } from '@/modules/membresia/planes-nuevo'
import { TarjetaDePlan } from './piezas'

/** «Planes» de la demo: las categorías que tienen planes y todos sus planes, con el precio de quien mira. */
export function PlanesNuevo({ planes, categorias, actual, volver }: { planes: readonly PlanDelCatalogo[] | null; categorias: readonly { slug: string; nombre: string }[]; actual: string | null; volver: string }) {
  const visibles = (planes ?? []).filter((p) => !actual || p.categorias.includes(actual))
  const pestana = (slug: string | null, nombre: string) => (
    <Link key={slug ?? 'todos'} href={`/cliente/planes?${slug ? `categoria=${encodeURIComponent(slug)}` : 'todos=1'}`} replace scroll={false} aria-current={actual === slug ? 'page' : undefined}>
      {nombre}
    </Link>
  )
  return (
    <Pantalla clave="planes" titulo="Planes" volver={volver}>
      {categorias.length > 0 ? (
        <nav className="des-tabs mem-pestanas" aria-label="Categorías">
          {pestana(null, 'Todos')}
          {categorias.map((c) => pestana(c.slug, c.nombre))}
        </nav>
      ) : null}
      {planes === null ? <p className="des-aviso des-amarillo">No pudimos cargar los planes. Vuelve a abrir esta pantalla en un momento.</p> : null}
      {visibles.map((p) => (
        <TarjetaDePlan key={p.id} p={p} />
      ))}
      {planes && visibles.length === 0 ? <Vacio texto="No hay planes aquí todavía" href={actual ? '/cliente/planes?todos=1' : '/cliente/explorar'} accion={actual ? 'Ver todos' : 'Explorar'} /> : null}
    </Pantalla>
  )
}
