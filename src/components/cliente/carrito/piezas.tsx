'use client'

import { Check } from 'lucide-react'
import { FotoProducto } from '@/components/cliente/inicio-nuevo/FotoProducto'
import { cuentaDeFila, sePuedePedir, textoDeExistencias, type ArticuloConPrecio, type Fila, type TotalPorMoneda } from '@/modules/checkout/carrito-nuevo'
import { precioCorto } from '@/modules/home/inicio-nuevo'

export const dinero = (monto: number, moneda: string) => precioCorto(monto.toFixed(2), moneda)
/** «RD$1,200», o «RD$1,200 + US$45» si lo elegido está en dos monedas: no se suman. */
export const dineros = (ts: readonly TotalPorMoneda[], cual: 'normal' | 'paga') => ts.map((t) => dinero(t[cual], t.moneda)).join(' + ') || dinero(0, 'DOP')

/** El círculo de la demo: marca lo que se pide, se administra o se comparte. */
export function Casillero({ marcado, nombre, alTocar, apagado }: { marcado: boolean; nombre: string; alTocar: () => void; apagado?: boolean }) {
  return (
    <button type="button" className="car-chk" role="checkbox" aria-checked={marcado} aria-label={nombre} onClick={alTocar} disabled={apagado}>
      <i>{marcado ? <Check aria-hidden /> : null}</i>
    </button>
  )
}

export function FotoDelCarrito({ f }: { f: Fila }) {
  const texto = !f.articulo ? null : f.problema ? 'Agotado' : textoDeExistencias(f.articulo.quedan)
  return (
    <span className="car-foto">
      <FotoProducto src={f.articulo?.imagen ?? null} nombre={f.articulo?.nombre ?? ''} sizes="5.125rem" className="car-foto-img" />
      {texto ? <b>{texto}</b> : null}
    </span>
  )
}

export function Precio({ a, cantidad }: { a: ArticuloConPrecio; cantidad: number }) {
  const c = cuentaDeFila(a, cantidad)
  return (
    <>
      {c.normal > c.paga ? (
        <s className="car-antes">
          <span className="sr-only">Antes </span>
          {dinero(c.normal, a.moneda)}
        </s>
      ) : null}
      <span className="car-precio">
        <b className="ini-pr">{dinero(c.paga, a.moneda)}</b>
        {c.porcentaje > 0 ? <span className="ini-tag">-{c.porcentaje} %</span> : null}
      </span>
    </>
  )
}

/** La fila sencilla de las hojas y del carrito compartido: círculo, foto, nombre, «opción, cantidad N» y precio. */
export function FilaSencilla({ f, marcado, alTocar }: { f: Fila; marcado: boolean; alTocar: () => void }) {
  const nombre = f.articulo?.nombre ?? 'Producto no disponible'
  return (
    <li className="car-fila car-corta" data-apagada={sePuedePedir(f) ? undefined : ''}>
      <Casillero marcado={marcado} nombre={`Marcar ${nombre}`} alTocar={alTocar} />
      <FotoDelCarrito f={f} />
      <div className="car-datos">
        <span className="car-nombre">
          <span>{nombre}</span>
        </span>
        <span className="ini-mut">
          {f.articulo?.opcion ? `${f.articulo.opcion}, ` : ''}cantidad {f.cantidad}
        </span>
        {f.articulo ? <Precio a={f.articulo} cantidad={f.cantidad} /> : null}
        {f.problema ? <span className="ini-mut">{f.problema}</span> : null}
      </div>
    </li>
  )
}
