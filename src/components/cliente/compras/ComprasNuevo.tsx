import Link from 'next/link'
import { Vacio } from '@/components/cliente/descubrir/ExplorarNuevo'
import { Titulo } from '@/components/cliente/descubrir/Titulo'
import { FotoProducto } from '@/components/cliente/inicio-nuevo/FotoProducto'
import { precioCorto } from '@/modules/home/inicio-nuevo'
import type { CompraCliente } from '@/modules/supply-v2/commerce/queries'
import { filasDeCompras } from '@/modules/supply-v2/commerce/compras-nuevo'

/** «Compras Membego» de la demo: una fila por beneficio, con su estado. Tocarla abre la compra, donde se usa. */
export function ComprasNuevo({ compras }: { compras: readonly CompraCliente[] }) {
  const filas = filasDeCompras(compras)
  return (
    <div className="ini des com-lista" data-sin-encabezado="compras">
      <Titulo texto="Compras Membego" volver="/cliente/menu" />
      <div className="des-pad">
        {filas.length === 0 ? (
          <Vacio texto="Todavía no has comprado nada" />
        ) : (
          <ul className="des-lista-c" data-testid="mis-compras">
            {filas.map((f) => (
              <li key={f.llave}>
                <Link href={`/cliente/compras/${f.compraId}`} className="des-c des-plan" data-testid={f.esBeneficio ? 'beneficio' : 'compra'}>
                  <FotoProducto src={f.imagen} nombre={f.negocio} sizes="3.0625rem" className="des-mini" />
                  <span className="des-x">
                    <b>{f.titulo}</b>
                    <span className="ini-mut">
                      {f.negocio}, {precioCorto(f.precio, f.moneda)}
                    </span>
                  </span>
                  <span className="ped-estado com-sello" data-tono={f.sello.tono} data-testid="derecho-estado">
                    {f.sello.texto}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <Link href="/cliente/ofertas" className="des-cta des-claro">
          Ver ofertas
        </Link>
      </div>
    </div>
  )
}
