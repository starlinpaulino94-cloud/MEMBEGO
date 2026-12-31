'use client'

import { useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { dinero } from '@/components/cliente/carrito/piezas'
import { useExcursionCart } from '@/components/excursiones/ExcursionCarritoContext'
import { Button } from '@/components/ui/button'
import { RUTA_CARRITO_EXCURSIONES } from '@/modules/comercio/rutas'
import { cuentaDeExcursion, diaDeSalida, diasDeSalida, horaDeSalida, POCOS_CUPOS, precioDeSalida, salidasDelDia, type Salida } from '@/modules/excursiones/pantalla-nueva'
import { Contador } from './Contador'

export interface ExcursionPorElegir {
  readonly id: string
  readonly companyId: string
  readonly nombre: string
  readonly foto: string | null
  readonly moneda: string
  readonly impuestoPct: number | null
  readonly variantes: readonly { readonly id: string; readonly nombre: string; readonly precioAdulto: number; readonly precioNino: number | null; readonly preciosDinamicos: unknown }[]
  readonly salidas: readonly Salida[]
}

/** Precio, día, hora y cuántos van, con los botones fijos de la demo. El total es el que se va a reservar: con el precio de ese día y su impuesto. */
export function ElegirSalida({ e, hoy, children, resto }: { e: ExcursionPorElegir; hoy: string; children: ReactNode; resto: ReactNode }) {
  const router = useRouter()
  const { items, addItem, updateItem } = useExcursionCart()
  const dias = diasDeSalida(e.salidas)
  const [diaElegido, setDia] = useState(dias[0] ?? '')
  const [horaElegida, setHora] = useState('')
  const [varianteId, setVariante] = useState(e.variantes[0]?.id ?? '')
  const [adultosPedidos, setAdultos] = useState(1)
  const [ninosPedidos, setNinos] = useState(0)

  const variante = e.variantes.find((v) => v.id === varianteId) ?? e.variantes[0]
  const horas = salidasDelDia(e.salidas, diaElegido)
  const salida = horas.find((h) => h.horaSalida === horaElegida) ?? horas[0]
  if (!variante) return <>{children}<p className="des-aviso">Esta excursión todavía no tiene precio.</p>{resto}</>
  const precio = precioDeSalida(variante, { fecha: salida?.fecha ?? hoy, hora: salida?.horaSalida ?? null }, e.impuestoPct)
  // Al cambiar de salida puede haber menos cupo que personas ya puestas.
  const cupo = salida?.cupoDisponible ?? 0
  const adultos = Math.max(1, Math.min(adultosPedidos, cupo))
  const ninos = Math.max(0, Math.min(ninosPedidos, cupo - adultos))
  const cuenta = cuentaDeExcursion(precio, adultos, ninos)

  /** Volver a elegir la misma excursión cambia la que ya está: sumar personas a escondidas cobraría de más. */
  const alCarrito = () => {
    if (!salida) return
    const datos = { fecha: salida.fecha, hora: salida.horaSalida, adultos, ninos, precioAdulto: precio.precioAdulto, precioNino: precio.precioNino }
    const ya = items.find((i) => i.excursionId === e.id && i.varianteId === variante.id && i.fecha === salida.fecha)
    if (ya) updateItem(ya.id, datos)
    else addItem({ ...datos, excursionId: e.id, companyId: e.companyId, nombreExcursion: e.nombre, portadaUrl: e.foto, varianteId: variante.id, varianteNombre: e.variantes.length > 1 ? variante.nombre : '', moneda: e.moneda })
  }

  return (
    <>
      <div className="des-precios" aria-label="Precio">
        <span className="des-precio">{dinero(precio.precioAdulto, e.moneda)}</span>
        <span className="ini-mut">por persona</span>
      </div>
      {salida && cupo <= POCOS_CUPOS ? (
        <p className="des-estado">
          <b className="des-fin">{cupo === 1 ? 'Queda 1 cupo' : `Quedan ${cupo} cupos`}</b>
        </p>
      ) : null}
      {children}

      {salida ? (
        <>
          {e.variantes.length > 1 ? (
            <>
              <h2 className="des-sec" id="exc-opcion">
                Opción
              </h2>
              <div className="des-opciones" role="radiogroup" aria-labelledby="exc-opcion">
                {e.variantes.map((v) => (
                  <label key={v.id} className="des-chip">
                    <input type="radio" name="opcion" className="sr-only" checked={v.id === variante.id} onChange={() => setVariante(v.id)} />
                    {v.nombre}
                  </label>
                ))}
              </div>
            </>
          ) : null}
          <h2 className="des-sec" id="seccion-reserva">
            ¿Cuándo vas?
          </h2>
          <div className="des-chips" role="radiogroup" aria-labelledby="seccion-reserva">
            {dias.map((d) => (
              <label key={d} className="des-chip">
                <input type="radio" name="dia" className="sr-only" checked={d === salida.fecha} onChange={() => setDia(d)} />
                {diaDeSalida(d, hoy)}
              </label>
            ))}
          </div>
          {horas.some((h) => h.horaSalida) ? (
            <div className="des-chips" role="radiogroup" aria-label="Hora de salida">
              {horas.map((h) => (
                <label key={h.horaSalida} className="des-chip">
                  <input type="radio" name="hora" className="sr-only" checked={h === salida} onChange={() => setHora(h.horaSalida)} />
                  {horaDeSalida(h.horaSalida)}
                </label>
              ))}
            </div>
          ) : null}
          <h2 className="des-sec">¿Quiénes van?</h2>
          <div className="des-c exc-quienes">
            <Contador de="Adultos" nota={dinero(precio.precioAdulto, e.moneda)} valor={adultos} minimo={1} maximo={cupo - ninos} alCambiar={setAdultos} />
            <Contador de="Niños" nota={dinero(precio.precioNino, e.moneda)} valor={ninos} minimo={0} maximo={cupo - adultos} alCambiar={setNinos} />
          </div>
          {cuenta.impuestos > 0 ? <p className="ini-mut des-nota">El total lleva {dinero(cuenta.impuestos, e.moneda)} de impuestos.</p> : null}
        </>
      ) : (
        <p className="des-aviso">No quedan salidas con cupo por ahora. Vuelve pronto.</p>
      )}
      {resto}
      {salida ? (
        <div className="des-abajo des-dos">
          <Button
            type="button"
            className="des-cta des-claro"
            onClick={() => {
              alCarrito()
              toast.success('Está en tu carrito')
            }}
          >
            Al carrito
          </Button>
          <Button
            type="button"
            className="des-cta"
            onClick={() => {
              alCarrito()
              router.push(RUTA_CARRITO_EXCURSIONES)
            }}
          >
            Reservar {dinero(cuenta.total, e.moneda)}
          </Button>
        </div>
      ) : null}
    </>
  )
}
