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
import { horaDeSalida } from '@/modules/excursiones/pantalla-nueva'
import { reservarCarritoAction } from '@/modules/excursiones/reservas/cliente-actions'
import { usePreciosReales } from './usePreciosReales'

const MAX_EN_LISTA = 30

const SIN_CONEXION = 'No se pudo reservar. Revisa tu conexión e intenta de nuevo.'

const fechaCorta = (fecha: string) => {
  const d = new Date(`${fecha.slice(0, 10)}T12:00:00Z`)
  return Number.isNaN(d.getTime()) ? fecha : d.toLocaleDateString('es-DO', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
}

/** Cuántas personas van: la lista de números del carrito, dentro del renglón que dice cuánto suman. */
function Personas({ it, campo, minimo, uno, varios, precio, tope, alCambiar }: { it: CartItem; campo: 'adultos' | 'ninos'; minimo: number; uno: string; varios: string; precio: number | null; tope: number; alCambiar: (n: number) => void }) {
  const n = it[campo]
  const hasta = Math.max(minimo, n, Math.min(MAX_EN_LISTA, tope))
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
      <dd>{precio === null ? '…' : dinero(n * precio, it.moneda)}</dd>
    </div>
  )
}

/**
 * «Reservar» de la demo. Hay una sola forma de pago, en el punto de salida; si van varias excursiones, se confirman juntas. El total lleva
 * el impuesto y es el que se reserva: el servidor lo compara con el suyo. Se manda un pedido por negocio, porque cada reserva
 * se guarda con la ficha de la persona en ESE negocio; lo que no se pudo reservar se queda aquí con su motivo.
 */
export function ReservarNuevo() {
  const { items, removeItem, updateItem } = useExcursionCart()
  const { filas, volverALeer } = usePreciosReales(items)
  const router = useRouter()
  const [ocupado, empezar] = useTransition()

  if (items.length === 0) return <Vacio texto="No tienes excursiones por reservar" href="/cliente/excursiones" accion="Ver excursiones" />

  const varias = items.length > 1
  const listo = filas.every((f) => f.cuenta && !f.problema)
  const totales = [...filas.reduce((m, f) => m.set(f.it.moneda, (m.get(f.it.moneda) ?? 0) + (f.cuenta?.total ?? 0)), new Map<string, number>())]

  const reservar = () =>
    empezar(async () => {
      const negocios = [...new Set(items.map((it) => it.companyId))]
      let hechas = 0
      for (const negocio of negocios) {
        const suyas = filas.filter((f) => f.it.companyId === negocio)
        const r = await reservarCarritoAction(
          suyas.map(({ it, cuenta }) => ({ excursionId: it.excursionId, varianteId: it.varianteId, fecha: it.fecha, horaSalida: it.hora, adultos: it.adultos, ninos: it.ninos, notas: it.notas || '', totalVisto: cuenta?.total ?? 0 }))
        ).catch(() => ({ error: SIN_CONEXION, success: undefined }))
        if (!r.success) {
          const error = r.error ?? SIN_CONEXION
          toast.error(hechas > 0 ? `Reservamos ${hechas === 1 ? 'una excursión' : `${hechas} excursiones`}. La otra no: ${error}` : error)
          if (error.includes('iniciar sesión')) router.push(rutaDeLogin(RUTA_CARRITO_EXCURSIONES))
          volverALeer()
          return
        }
        hechas += suyas.length
        suyas.forEach((f) => removeItem(f.it.id))
      }
      // Nace por confirmar: la confirma el negocio, y así sale en «Mis boletos».
      toast.success(hechas === 1 ? 'Tu reserva está hecha' : 'Tus reservas están hechas')
      router.push('/cliente/mis-excursiones')
    })

  return (
    <form
      className="exc"
      onSubmit={(e) => {
        e.preventDefault()
        reservar()
      }}
    >
      {filas.map(({ it, precio, cuenta, problema }) => {
        const p = precio?.ok ? precio : null
        const cupo = p?.cupo ?? MAX_EN_LISTA
        return (
          <Fragment key={it.id}>
            <div className="des-c des-plan" data-testid="excursion-por-reservar">
              <FotoProducto src={it.portadaUrl} nombre={it.nombreExcursion} sizes="3.0625rem" className="des-mini" />
              <span className="des-x">
                <b>{it.nombreExcursion}</b>
                <span className="ini-mut">{[fechaCorta(it.fecha), horaDeSalida(it.hora), it.varianteNombre].filter(Boolean).join(', ')}</span>
              </span>
              <button type="button" className="ini-lnk" onClick={() => removeItem(it.id)} aria-label={`Quitar ${it.nombreExcursion}`}>
                Quitar
              </button>
            </div>
            <dl className="des-c des-caja exc-cuenta" aria-busy={!precio}>
              <Personas it={it} campo="adultos" minimo={1} uno="adulto" varios="adultos" precio={p?.precioAdulto ?? null} tope={cupo - it.ninos} alCambiar={(adultos) => updateItem(it.id, { adultos })} />
              <Personas it={it} campo="ninos" minimo={0} uno="niño" varios="niños" precio={p?.precioNino ?? null} tope={cupo - it.adultos} alCambiar={(ninos) => updateItem(it.id, { ninos })} />
              {cuenta && cuenta.impuestos > 0 ? (
                <div>
                  <dt>Impuestos</dt>
                  <dd>{dinero(cuenta.impuestos, it.moneda)}</dd>
                </div>
              ) : null}
              <div>
                <dt>Total</dt>
                <dd className="ini-pr" data-testid="total-de-la-excursion">
                  {cuenta ? dinero(cuenta.total, it.moneda) : '…'}
                </dd>
              </div>
            </dl>
            {problema ? (
              <p className="des-aviso cue-mal" role="alert">
                {problema}. {p ? 'Cambia cuántas personas van.' : 'Quítala o elige otra salida.'}
              </p>
            ) : null}
          </Fragment>
        )
      })}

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
          <b className="ini-pr">{!filas.every((f) => f.cuenta) ? '…' : totales.map(([moneda, monto]) => dinero(monto, moneda)).join(' + ')}</b>
        </p>
      ) : null}
      <Button type="submit" className="des-cta" loading={ocupado} disabled={ocupado || !listo}>
        {varias ? 'Confirmar reservas' : 'Confirmar reserva'}
      </Button>
    </form>
  )
}
