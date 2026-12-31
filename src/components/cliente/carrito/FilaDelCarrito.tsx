'use client'

import Link from 'next/link'
import { ChevronDown, ChevronRight, EllipsisVertical } from 'lucide-react'
import { cuentaDeFila, precioDeUna, sePuedePedir, topeDeCantidad, type Fila } from '@/modules/checkout/carrito-nuevo'
import { Casillero, dinero, FotoDelCarrito, Precio } from './piezas'

export type HojaDeFila = 'menu' | 'opcion' | 'descuento'

interface Props {
  f: Fila
  marcada: boolean
  /** Lo que costaba una unidad cuando entró al carrito. */
  precioAlEntrar?: number
  alMarcar: () => void
  alCambiarCantidad: (n: number) => void
  abrir: (hoja: HojaDeFila) => void
}

export function FilaDelCarrito({ f, marcada, precioAlEntrar, alMarcar, alCambiarCantidad, abrir }: Props) {
  const a = f.articulo
  const vivo = sePuedePedir(f)
  const nombre = a?.nombre ?? 'Producto no disponible'
  const cambio = a && vivo && precioAlEntrar !== undefined ? Math.round((precioAlEntrar - precioDeUna(a)) * 100) / 100 : 0
  const cuenta = a ? cuentaDeFila(a, f.cantidad) : null
  const faltan = a !== null && vivo && a.quedan !== null && f.cantidad > a.quedan
  return (
    <li className="car-fila" data-apagada={vivo ? undefined : ''} data-testid="carrito-renglon">
      <Casillero marcado={marcada && vivo} nombre={`Elegir ${nombre}`} alTocar={alMarcar} apagado={!vivo} />
      {a ? (
        <Link href={a.href} aria-label={`Ver ${nombre}`}>
          <FotoDelCarrito f={f} />
        </Link>
      ) : (
        <FotoDelCarrito f={f} />
      )}
      <div className="car-datos">
        <span className="car-nombre">
          <span>{nombre}</span>
          <button type="button" className="des-ico" onClick={() => abrir('menu')} aria-label={`Opciones de ${nombre}`}>
            <EllipsisVertical aria-hidden />
          </button>
        </span>
        {a?.opcion ? (
          <button type="button" className="car-opcion" onClick={() => abrir('opcion')} aria-label={`Cambiar opción, ahora ${a.opcion}`}>
            {a.opcion} <ChevronDown aria-hidden />
          </button>
        ) : null}
        {a ? (
          <div className="car-pie">
            <div>
              <Precio a={a} cantidad={f.cantidad} />
            </div>
            {vivo ? (
              <span className="car-cantidad">
                <select aria-label={`Cantidad de ${nombre}`} value={f.cantidad} onChange={(e) => alCambiarCantidad(Number(e.target.value))}>
                  {Array.from({ length: topeDeCantidad(a.quedan, f.cantidad) }, (_, i) => (
                    <option key={i + 1}>{i + 1}</option>
                  ))}
                </select>
                <ChevronDown aria-hidden />
              </span>
            ) : null}
          </div>
        ) : null}
        {a && cambio > 0 ? <span className="car-bajo">{dinero(cambio, a.moneda)} menos que antes</span> : null}
        {a && cambio < 0 ? <span className="ini-mut">{dinero(-cambio, a.moneda)} más que antes</span> : null}
        {vivo && cuenta && cuenta.normal > cuenta.paga ? (
          <button type="button" className="car-descuento" onClick={() => abrir('descuento')}>
            Ver tu descuento <ChevronRight aria-hidden />
          </button>
        ) : null}
        {vivo && a?.nota ? <span className="ini-mut">{a.nota}</span> : null}
        {faltan ? (
          <span className="car-falta">{a.quedan === 1 ? 'Solo queda 1.' : `Solo quedan ${a.quedan}.`} Baja la cantidad.</span>
        ) : !vivo ? (
          <span className="ini-mut">{f.problema}</span>
        ) : a?.servicio ? null : (
          <span className="ini-mut">Lo recoges</span>
        )}
      </div>
    </li>
  )
}
