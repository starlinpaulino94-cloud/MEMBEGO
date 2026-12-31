'use client'

import { useRouter } from 'next/navigation'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { cambiarEleccion } from '@/components/checkout/eleccion'
import { useCarrito } from '@/components/checkout/useCarrito'
import { elegir, pasarAlCarrito, ponerOfertas, sePuedePedir, totales, unidades } from '@/modules/checkout/carrito-nuevo'
import type { CarritoRecibido } from '@/modules/checkout/compartir'
import { RUTA_CARRITO } from '@/modules/comercio/rutas'
import { dineros, FilaSencilla } from './piezas'

/** Lo que ve quien abre el enlace: quita lo que no quiere y pasa el resto a su carrito. */
export function CarritoQueTeCompartieron({ de, filas: recibidas }: CarritoRecibido) {
  const router = useRouter()
  const { carrito, cambiar } = useCarrito()
  const [quitadas, setQuitadas] = useState<ReadonlySet<string>>(new Set())
  const filas = useMemo(() => ponerOfertas(recibidas, (f) => !quitadas.has(f.varianteId)), [recibidas, quitadas])
  const si = filas.filter((f) => sePuedePedir(f) && !quitadas.has(f.varianteId))

  const pasar = () => {
    const { faltan } = pasarAlCarrito(carrito, si)
    cambiar((c) => pasarAlCarrito(c, si).carrito)
    cambiarEleccion((e) => elegir(e, si.map((f) => f.varianteId), true))
    if (faltan > 0) toast.error(faltan === 1 ? 'Un producto no cupo en tu carrito.' : `${faltan} productos no cupieron en tu carrito.`)
    else toast.success('Ya está en tu carrito')
    router.push(RUTA_CARRITO)
  }

  return (
    <div className="des-estrecho car-recibido">
      <p>
        {de} eligió {filas.length === 1 ? 'esto' : `estos ${filas.length} productos`}. Quita lo que no quieras y pásalo a tu carrito.
      </p>
      <ul>
        {filas.map((f) => (
          <FilaSencilla
            key={f.varianteId}
            f={f}
            marcado={si.includes(f)}
            alTocar={() => {
              const q = new Set(quitadas)
              if (!q.delete(f.varianteId)) q.add(f.varianteId)
              setQuitadas(q)
            }}
          />
        ))}
      </ul>
      <div className="car-renglon">
        <b>Total</b>
        <b className="ini-pr" data-testid="recibido-total">
          {dineros(totales(si), 'paga')}
        </b>
      </div>
      <button type="button" className="des-cta" disabled={si.length === 0} onClick={pasar}>
        Agregar a mi carrito ({unidades(si)})
      </button>
    </div>
  )
}
