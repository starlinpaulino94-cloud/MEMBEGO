import Link from 'next/link'
import { Flame, Search } from 'lucide-react'
import { FotoProducto } from '@/components/cliente/inicio-nuevo/FotoProducto'
import type { NombreConFoto } from '@/modules/descubrir/reglas'

/** «Popular ahora»: los productos con más pedidos. Sin pedidos suficientes la lista llega vacía y no se pinta. */
export function Populares({ populares }: { populares: readonly NombreConFoto[] }) {
  if (populares.length === 0) return null
  return (
    <section className="des-bs" aria-labelledby="des-populares">
      <div className="des-bs-cabeza">
        <h2 id="des-populares">Popular ahora</h2>
      </div>
      <ul className="ini-rail">
        {populares.map((p, i) => (
          <li key={p.nombre}>
            <Link href={`/cliente/buscar?q=${encodeURIComponent(p.nombre)}`} className="des-bt">
              {p.imagen ? (
                <FotoProducto src={p.imagen} nombre={p.nombre} sizes="4.25rem" className="des-bt-foto" />
              ) : (
                <span className="des-bt-foto des-sin-foto">
                  <Search aria-hidden />
                </span>
              )}
              <span className="des-bl1">
                {i < 2 ? <Flame className="des-fue" aria-hidden /> : null}
                <span>{p.nombre}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
