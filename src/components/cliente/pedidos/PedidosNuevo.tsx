import { Suspense } from 'react'
import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { Vacio } from '@/components/cliente/descubrir/ExplorarNuevo'
import { Titulo } from '@/components/cliente/descubrir/Titulo'
import { Vitrina } from '@/components/cliente/descubrir/Vitrina'
import { FotoProducto } from '@/components/cliente/inicio-nuevo/FotoProducto'
import { pideOtraVez } from '@/modules/descubrir/datos'
import { precioCorto } from '@/modules/home/inicio-nuevo'
import type { FilaMiPedido } from '@/modules/orders/cliente-queries'
import { cuandoCorto, ESTADO_PARA_EL_CLIENTE } from '@/modules/orders/formato'

/** «Pide otra vez»: primero lo que ya compró y después lo más nuevo, como en la demo. */
async function PideOtraVez({ comprados }: { comprados: readonly string[] }) {
  return <Vitrina titulo="Pide otra vez" productos={await pideOtraVez(comprados)} />
}

/** «Mis pedidos» de la demo: una fila por pedido, del más nuevo al más viejo. */
export function PedidosNuevo({ pedidos }: { pedidos: readonly FilaMiPedido[] }) {
  const ahora = new Date()
  return (
    <div className="ini des ped" data-sin-encabezado="pedidos">
      <Titulo texto="Mis pedidos" volver="/cliente/menu" />
      {pedidos.length === 0 ? (
        <div className="des-pad">
          <Vacio texto="Aún no has pedido nada" href="/cliente/ofertas" accion="Ver ofertas" />
        </div>
      ) : (
        <ul className="des-pad" aria-label="Mis pedidos">
          {pedidos.map((p) => {
            // Que la tienda cambió el total es lo único que la persona tiene que resolver: gana al estado.
            const estado = p.montoCambiado ? ({ texto: 'Confirma el monto', tono: 'espera' } as const) : ESTADO_PARA_EL_CLIENTE[p.status]
            return (
              <li key={p.id}>
                <Link href={`/cliente/pedidos/${p.id}`} className="des-c des-plan" data-testid="mi-pedido">
                  <FotoProducto src={p.imagen} nombre={p.empresaNombre} sizes="3.0625rem" className="des-mini" />
                  <span className="des-x">
                    <b>{p.empresaNombre}</b>
                    <span className="ini-mut">
                      {cuandoCorto(p.createdAt, ahora)}, {precioCorto(p.total, p.currency)}
                    </span>
                    <span className="ped-estado" data-tono={estado.tono}>
                      {estado.texto}
                    </span>
                  </span>
                  <ChevronRight className="des-flecha" aria-hidden />
                </Link>
              </li>
            )
          })}
        </ul>
      )}
      <Suspense fallback={null}>
        <PideOtraVez comprados={[...new Set(pedidos.flatMap((p) => p.itemIds))]} />
      </Suspense>
    </div>
  )
}
