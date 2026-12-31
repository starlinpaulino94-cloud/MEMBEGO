'use client'

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { cambiarEleccion, useEleccion } from '@/components/checkout/eleccion'
import { useCarrito } from '@/components/checkout/useCarrito'
import { verMiCarrito } from '@/modules/checkout/carrito-actions'
import { anotarPrecios, armarFilas, type TiendaAlDetalle } from '@/modules/checkout/carrito-nuevo'

interface Respuesta {
  readonly preguntados: ReadonlySet<string>
  readonly tiendas: readonly TiendaAlDetalle[]
  /** Cuándo respondió: las fechas de «termina el…» se cuentan desde aquí. */
  readonly en: number
}
const NADA: Respuesta = { preguntados: new Set(), tiendas: [], en: 0 }
const sinCambios = () => () => {}

/** El carrito guardado con lo que el servidor dice hoy de cada cosa. Solo se vuelve a preguntar cuando entra algo que no se conocía. */
export function useCarritoAlDetalle() {
  const { carrito, cambiar } = useCarrito()
  const eleccion = useEleccion()
  // Hasta que el navegador toma el control no se sabe si hay carrito: decir «vacío» sería mentira por un instante.
  const listo = useSyncExternalStore(sinCambios, () => true, () => false)
  const [respuesta, setRespuesta] = useState<Respuesta>(NADA)
  const [error, setError] = useState<string | null>(null)
  const pedido = useRef(0)

  const ids = useMemo(() => Object.values(carrito.negocios).flatMap((ls) => ls.map((l) => l.varianteId)), [carrito])

  /** Pregunta por estas opciones. `true` si se pudo y sigue siendo lo último que se pidió. */
  const preguntar = useCallback(async (que: readonly string[]): Promise<boolean> => {
    const turno = ++pedido.current
    const r = await verMiCarrito([...que]).catch(() => ({ ok: false as const, error: 'No se pudo cargar tu carrito. Revisa tu conexión.' }))
    if (turno !== pedido.current) return false
    if (!r.ok) {
      setError(r.error)
      return false
    }
    setError(null)
    setRespuesta({ preguntados: new Set(que), tiendas: r.tiendas, en: Date.now() })
    return true
  }, [])

  const faltan = ids.some((id) => !respuesta.preguntados.has(id))
  const clave = faltan ? ids.join(' ') : ''
  useEffect(() => {
    // La lectura es asíncrona: el estado se escribe cuando responde el servidor.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (clave) void preguntar(clave.split(' '))
  }, [clave, preguntar])

  const filas = useMemo(() => armarFilas(carrito, respuesta.tiendas, respuesta.preguntados, eleccion.fuera), [carrito, respuesta, eleccion.fuera])
  const nombres = useMemo(() => new Map(respuesta.tiendas.map((t) => [t.slug, t.nombre])), [respuesta])

  useEffect(() => {
    // Mientras la página despierta, el carrito se lee vacío: limpiar ahí borraría lo que la persona desmarcó.
    if (listo && !faltan) cambiarEleccion((e) => anotarPrecios(e, filas, carrito))
  }, [listo, faltan, filas, carrito])

  return {
    listo,
    carrito,
    cambiar,
    eleccion,
    ids,
    filas,
    nombres,
    en: respuesta.en,
    /** Hay algo en el carrito que todavía no se sabe qué es. */
    cargando: faltan && error === null,
    error: faltan ? error : null,
    preguntar,
  }
}
