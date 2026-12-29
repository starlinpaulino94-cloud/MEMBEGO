'use client'

import { useMemo, useState } from 'react'
import { filtrarPortada, type TarjetaPortadaVista } from '@/modules/home/portada'
import type { ProductoDelInicio } from '@/modules/home/inicio-nuevo'
import { Portada } from './Portada'
import { TarjetaProducto } from './Tarjeta'

/** Cuántos productos se enseñan de entrada en «Elegido para ti»; el resto, con «Ver más». */
const DE_ENTRADA = 20

/**
 * La portada arriba y «Elegido para ti» al final comparten el filtro, como en la demo: elegir una categoría filtra las dos. Lo que va en
 * medio llega ya pintado del servidor (`children`).
 */
export function PortadaYElegido({
  portada,
  productos,
  categorias,
  filtroInicial,
  conPortada,
  conElegido,
  children,
}: {
  portada: readonly TarjetaPortadaVista[]
  productos: readonly ProductoDelInicio[]
  categorias: readonly { slug: string; name: string }[]
  filtroInicial: string
  conPortada: boolean
  conElegido: boolean
  children: React.ReactNode
}) {
  const [filtro, setFiltro] = useState(filtroInicial)
  const [visibles, setVisibles] = useState(DE_ENTRADA)
  const tarjetas = useMemo(() => filtrarPortada(portada, filtro), [portada, filtro])
  const lista = useMemo(
    () => productos.filter((p) => (filtro === 'todo' ? true : filtro === 'ofertas' ? p.etiqueta !== null : p.categorias.includes(filtro))),
    [productos, filtro]
  )
  const elegir = (f: string) => {
    setFiltro(f)
    setVisibles(DE_ENTRADA)
  }

  return (
    <>
      {conPortada && tarjetas.length > 0 ? (
        <section className="ini-cielo" data-inicio-cielo aria-label="Beneficios destacados">
          <Portada key={filtro} tarjetas={tarjetas} />
        </section>
      ) : null}

      {children}

      {conElegido && productos.length > 0 ? (
        <section className="ini-blk" aria-labelledby="inicio-elegido" data-testid="elegido">
          <div className="ini-fila">
            <h2 id="inicio-elegido" className="ini-g">
              Elegido para ti
            </h2>
          </div>
          <div className="ini-cats" role="group" aria-label="Filtrar">
            {[{ slug: 'todo', name: 'Todo' }, { slug: 'ofertas', name: 'Ofertas' }, ...categorias].map((c) => (
              <button key={c.slug} type="button" aria-pressed={filtro === c.slug} onClick={() => elegir(c.slug)}>
                {c.name}
              </button>
            ))}
          </div>
          {lista.length > 0 ? (
            <div className="ini-mas">
              {lista.slice(0, visibles).map((p) => (
                <TarjetaProducto key={p.id} p={p} />
              ))}
            </div>
          ) : (
            <div className="ini-vacio">
              <h3 className="ini-g">Aún no hay productos aquí</h3>
            </div>
          )}
          {lista.length > visibles ? (
            <div className="ini-vacio">
              <button type="button" className="ini-pill" onClick={() => setVisibles((n) => n + DE_ENTRADA)}>
                Ver más
              </button>
            </div>
          ) : null}
        </section>
      ) : null}
    </>
  )
}
