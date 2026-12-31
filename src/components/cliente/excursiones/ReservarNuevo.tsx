'use client'

import { Fragment, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronDown } from 'lucide-react'
import { toast } from 'sonner'
import { dinero } from '@/components/cliente/carrito/piezas'
import { Vacio } from '@/components/cliente/descubrir/ExplorarNuevo'
import { FotoProducto } from '@/components/cliente/inicio-nuevo/FotoProducto'
import { useExcursionCart, type CartItem } from '@/components/excursiones/ExcursionCarritoContext'
import { Button } from '@/components/ui/button'
import { RUTA_CARRITO_EXCURSIONES, rutaDeLogin } from '@/modules/comercio/rutas'
import { reservarCarritoAction } from '@/modules/excursiones/reservas/cliente-actions'

const MAX_EN_LISTA = 30

const totalDe = (it: CartItem) => it.adultos * it.precioAdulto + it.ninos * it.precioNino

const fechaCorta = (fecha: string) => {
  const d = new Date(`${fecha.slice(0, 10)}T12:00:00Z`)
  return Number.isNaN(d.getTime()) ? fecha : d.toLocaleDateString('es-DO', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
}
/** «09:00» como lo escribe la demo: «9:00 a. m.». */
const horaCorta = (hora: string) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(hora)
  return m ? `${Number(m[1]) % 12 || 12}:${m[2]} ${Number(m[1]) < 12 ? 'a. m.' : 'p. m.'}` : hora
}

/** Cuántas personas van: la lista de números del carrito, dentro del renglón que dice cuánto suman. */
function Personas({ it, campo, minimo, uno, varios, precio, alCambiar }: { it: CartItem; campo: 'adultos' | 'ninos'; minimo: number; uno: string; varios: string; precio: number; alCambiar: (n: number) => void }) {
  const n = it[campo]
  const hasta = Math.max(MAX_EN_LISTA, n)
  return (
    <div>
      <dt>
        <span className="car-cantidad">
          <select aria-label={`Cantidad de ${varios} en ${it.nombreExcursion}`} value={n} onChange={(e) => alCambiar(Number(e.target.value))}>
            {Array.from({ length: hasta - minimo + 1 }, (_, i) => (
              <option key={i}>{i + minimo}</option>
            ))}
          </select>
          <ChevronDown aria-hidden />
        </span>
        {n === 1 ? uno : varios}
      </dt>
      <dd>{dinero(n * precio, it.moneda)}</dd>
    </div>
  )
}

/** «Reservar» de la demo. Hay una sola forma de pago, en el punto de salida; si van varias excursiones, se reservan juntas. */
export function ReservarNuevo() {
  const { items, removeItem, updateItem, clearCart } = useExcursionCart()
  const router = useRouter()
  const [ocupado, empezar] = useTransition()

  if (items.length === 0) return <Vacio texto="No tienes excursiones por reservar" href="/cliente/excursiones" accion="Ver excursiones" />

  const varias = items.length > 1
  const totales = [...items.reduce((m, it) => m.set(it.moneda, (m.get(it.moneda) ?? 0) + totalDe(it)), new Map<string, number>())]

  const reservar = () =>
    empezar(async () => {
      const r = await reservarCarritoAction(
        items.map((it) => ({ excursionId: it.excursionId, varianteId: it.varianteId, fecha: it.fecha, horaSalida: it.hora, adultos: it.adultos, ninos: it.ninos, notas: it.notas || '' }))
      ).catch(() => ({ error: 'No se pudo reservar. Revisa tu conexión e intenta de nuevo.', success: undefined, redirectUrl: undefined }))
      if (r.error) {
        toast.error(r.error)
        if (r.error === 'unauthenticated' || r.error.includes('iniciar sesión')) router.push(rutaDeLogin(RUTA_CARRITO_EXCURSIONES))
        return
      }
      if (!r.success) return
      clearCart()
      toast.success(r.success)
      router.push(r.redirectUrl ?? '/cliente/mis-excursiones')
    })

  return (
    <form
      className="exc"
      onSubmit={(e) => {
        e.preventDefault()
        reservar()
      }}
    >
      {items.map((it) => (
        <Fragment key={it.id}>
          <div className="des-c des-plan" data-testid="excursion-por-reservar">
            <FotoProducto src={it.portadaUrl} nombre={it.nombreExcursion} sizes="3.0625rem" className="des-mini" />
            <span className="des-x">
              <b>{it.nombreExcursion}</b>
              <span className="ini-mut">{[fechaCorta(it.fecha), horaCorta(it.hora), it.varianteNombre].filter(Boolean).join(', ')}</span>
            </span>
            <button type="button" className="ini-lnk" onClick={() => removeItem(it.id)} aria-label={`Quitar ${it.nombreExcursion}`}>
              Quitar
            </button>
          </div>
          <dl className="des-c des-caja exc-cuenta">
            <Personas it={it} campo="adultos" minimo={1} uno="adulto" varios="adultos" precio={it.precioAdulto} alCambiar={(adultos) => updateItem(it.id, { adultos })} />
            <Personas it={it} campo="ninos" minimo={0} uno="niño" varios="niños" precio={it.precioNino} alCambiar={(ninos) => updateItem(it.id, { ninos })} />
            <div>
              <dt>Total</dt>
              <dd className="ini-pr">{dinero(totalDe(it), it.moneda)}</dd>
            </div>
          </dl>
        </Fragment>
      ))}

      <h2 className="des-sec">¿Cómo quieres pagar?</h2>
      <p className="des-op exc-pago">
        <b>En el punto de salida</b>
        <span>Pagas el día de la excursión</span>
      </p>

      {items.map((it) => (
        <label key={it.id} className="pag-campo">
          <span>
            Algo que deban saber
            {varias ? <span className="ini-mut"> {it.nombreExcursion}</span> : null}
          </span>
          <input value={it.notas ?? ''} maxLength={300} placeholder="Opcional" onChange={(e) => updateItem(it.id, { notas: e.target.value })} />
        </label>
      ))}

      {varias ? (
        <p className="ped-total">
          <span className="ini-mut">Total de {items.length} excursiones</span>
          <b className="ini-pr">{totales.map(([moneda, monto]) => dinero(monto, moneda)).join(' + ')}</b>
        </p>
      ) : null}
      <Button type="submit" className="des-cta" loading={ocupado} disabled={ocupado}>
        {varias ? 'Confirmar reservas' : 'Confirmar reserva'}
      </Button>
    </form>
  )
}
