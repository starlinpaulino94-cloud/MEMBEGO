'use client'

import Link from 'next/link'
import { FotoProducto } from '@/components/cliente/inicio-nuevo/FotoProducto'
import { useExcursionCart } from '@/components/excursiones/ExcursionCarritoContext'
import { usePreciosReales } from '@/components/cliente/excursiones/usePreciosReales'
import { RUTA_CARRITO_EXCURSIONES } from '@/modules/comercio/rutas'
import { horaDeSalida, personasDichas } from '@/modules/excursiones/pantalla-nueva'
import { dinero } from './piezas'

const cuando = (fecha: string) => {
  const d = new Date(`${fecha.slice(0, 10)}T12:00:00Z`)
  return Number.isNaN(d.getTime()) ? fecha : d.toLocaleDateString('es-DO', { day: 'numeric', month: 'short', timeZone: 'UTC' })
}

/** Las excursiones van en el mismo carrito y se reservan en su propia pantalla, como en la demo. El total lleva el impuesto. */
export function ExcursionesDelCarrito() {
  const { items, removeItem } = useExcursionCart()
  const { filas } = usePreciosReales(items)
  if (items.length === 0) return null
  return (
    <section className="car-tienda" aria-label="Excursiones del carrito" data-testid="carrito-excursiones">
      <h2 className="des-sec car-titulo">Excursiones</h2>
      <ul className="car-excursiones">
        {filas.map(({ it, cuenta, problema }) => {
          const personas = it.adultos + it.ninos
          return (
            <li key={it.id} className="des-c des-plan">
              <FotoProducto src={it.portadaUrl} nombre="" sizes="3.0625rem" className="des-mini" />
              <span className="des-x">
                <b>{it.nombreExcursion}</b>
                <span className="ini-mut">
                  {[it.varianteNombre, cuando(it.fecha), horaDeSalida(it.hora), personasDichas(personas)].filter(Boolean).join(', ')}
                </span>
                <b className="ini-pr">{cuenta ? dinero(cuenta.total, it.moneda) : problema ? '' : '…'}</b>
                {problema ? <span className="ini-mut">{problema}</span> : null}
              </span>
              <span className="des-der">
                <Link href={RUTA_CARRITO_EXCURSIONES} className="ini-pill" aria-label={`Reservar ${it.nombreExcursion}`}>
                  Reservar
                </Link>
                <button type="button" className="ini-lnk" onClick={() => removeItem(it.id)} aria-label={`Quitar ${it.nombreExcursion}`}>
                  Quitar
                </button>
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
