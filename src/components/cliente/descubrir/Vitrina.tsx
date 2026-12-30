import type { ReactNode } from 'react'
import { TarjetaProducto } from '@/components/cliente/inicio-nuevo/Tarjeta'
import type { ProductoDelInicio } from '@/modules/home/inicio-nuevo'

/** Las tarjetas de producto al final de una pantalla de la demo («Más de…», «También te puede gustar»). Una sola no hace vitrina. */
export function Vitrina({ titulo, productos }: { titulo: string; productos: readonly ProductoDelInicio[] }): ReactNode {
  if (productos.length < 2) return null
  return (
    <section className="des-vit" aria-label={titulo}>
      <h2>{titulo}</h2>
      <div className="ini-mas">
        {productos.map((p) => (
          <TarjetaProducto key={p.id} p={p} />
        ))}
      </div>
    </section>
  )
}
