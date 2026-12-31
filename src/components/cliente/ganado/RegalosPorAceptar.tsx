'use client'

import { formulario, useAccion } from '@/components/cliente/membresias/usarAccion'
import { responderRegalo } from '@/modules/regalos/actions'

export interface RegaloPorAceptar {
  readonly id: string
  readonly de: string
  readonly cosa: string
  readonly negocio: string
  readonly vence: string
  readonly mensaje: string | null
  /** Quien lo regala todavía lo está pagando: no hay nada que decidir, llega solo. */
  readonly esperaPago: boolean
}

/** La tarjeta amarilla de la demo: «Rosa te regaló un lavado». */
export function RegalosPorAceptar({ regalos }: { regalos: readonly RegaloPorAceptar[] }) {
  return regalos.map((r) => <Uno key={r.id} r={r} />)
}

function Uno({ r }: { r: RegaloPorAceptar }) {
  const { ocupado, hacer, router } = useAccion()
  const responder = (decision: 'aceptar' | 'rechazar') =>
    hacer(
      () => responderRegalo({}, formulario({ regaloId: r.id, decision })),
      decision === 'aceptar' ? 'Regalo aceptado' : 'Regalo rechazado',
      decision === 'aceptar' ? () => router.push('/cliente/celebracion?origen=regalo') : undefined,
    )
  return (
    <article className="cue-ahorro" aria-label={`Regalo de ${r.de}`}>
      <b className="gan-fuerte">
        {r.de} te regaló {r.cosa}
      </b>
      {r.mensaje ? <span className="cue-chica">“{r.mensaje}”</span> : null}
      <span className="cue-chica">{r.esperaPago ? `${r.negocio}. Te llega solo cuando se confirme su pago.` : `${r.negocio}, vence el ${r.vence}`}</span>
      {r.esperaPago ? null : (
        <div className="gan-botones">
          <button type="button" className="ini-pill" disabled={ocupado} onClick={() => responder('aceptar')}>
            Aceptar
          </button>
          <button type="button" className="ini-pill ini-blanca" disabled={ocupado} onClick={() => responder('rechazar')}>
            Rechazar
          </button>
        </div>
      )}
    </article>
  )
}
