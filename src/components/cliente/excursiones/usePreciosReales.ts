'use client'

import { useEffect, useMemo, useState } from 'react'
import type { CartItem } from '@/components/excursiones/ExcursionCarritoContext'
import { cuentaDeExcursion } from '@/modules/excursiones/pantalla-nueva'
import { preciosDeMisExcursiones } from '@/modules/excursiones/reservas/nuevo-actions'
import type { TotalesReserva } from '@/modules/excursiones/reservas/nucleo'
import type { PrecioReal } from '@/modules/excursiones/reservas/precio-real'

export interface ItemConPrecio {
  readonly it: CartItem
  /** `null` mientras se lee. */
  readonly precio: PrecioReal | null
  readonly cuenta: TotalesReserva | null
  /** Por qué no se puede reservar así. */
  readonly problema: string | null
}

const clave = (it: CartItem) => [it.excursionId, it.varianteId, it.fecha, it.hora].join('|')

/** Las excursiones del carrito con el precio de hoy y su impuesto. Al cambiar cuántas personas van no se vuelve a preguntar. */
export function usePreciosReales(items: readonly CartItem[]): { filas: readonly ItemConPrecio[]; volverALeer: () => void } {
  const [vuelta, setVuelta] = useState(0)
  const pedido = `${vuelta}#${items.map(clave).join('#')}`
  const [leido, setLeido] = useState<{ pedido: string; precios: ReadonlyMap<string, PrecioReal> }>({ pedido: '', precios: new Map() })

  useEffect(() => {
    if (items.length === 0) return
    let vivo = true
    preciosDeMisExcursiones(items.map((it) => ({ excursionId: it.excursionId, varianteId: it.varianteId, fecha: it.fecha, hora: it.hora })))
      .catch((): PrecioReal[] => [])
      .then((precios) => {
        if (vivo) setLeido({ pedido, precios: new Map(items.map((it, i) => [clave(it), precios[i] ?? { ok: false, error: 'No pudimos leer su precio' }])) })
      })
    return () => {
      vivo = false
    }
    // `pedido` resume lo que de `items` cambia el precio: con solo cambiar las personas no se pregunta otra vez.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pedido])

  const filas = useMemo(
    () =>
      items.map((it): ItemConPrecio => {
        const precio = leido.precios.get(clave(it)) ?? null
        if (!precio) return { it, precio, cuenta: null, problema: null }
        if (!precio.ok) return { it, precio, cuenta: null, problema: precio.error }
        const sobran = it.adultos + it.ninos > precio.cupo
        return { it, precio, cuenta: cuentaDeExcursion(precio, it.adultos, it.ninos), problema: sobran ? (precio.cupo === 1 ? 'Queda 1 cupo' : `Quedan ${precio.cupo} cupos`) : null }
      }),
    [items, leido]
  )
  return { filas, volverALeer: () => setVuelta((v) => v + 1) }
}
