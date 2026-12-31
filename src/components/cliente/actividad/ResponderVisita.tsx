'use client'

import { useState } from 'react'
import { Hoja } from '@/components/cliente/carrito/Hojas'
import { Campo } from '@/components/cliente/cuenta/piezas'
import { formulario, useAccion } from '@/components/cliente/membresias/usarAccion'
import { Button } from '@/components/ui/button'
import type { EstadoAccion } from '@/modules/supply-v2/actions-util'
import { confirmarVisitaAction, disputarVisitaAction } from '@/modules/visitas-membego/actions'

/** La acción de siempre contesta con el texto que hay que enseñar. */
const responder = async (accion: Promise<EstadoAccion>) => {
  const r = await accion
  return { success: Boolean(r.success), mensaje: r.success, error: r.error }
}

/** «Sí, es correcta» manda el total que la persona VIO: si cambió, el servidor no lo acepta. «No, reportar» pregunta qué pasó: sin eso no hay nada que revisar. */
export function ResponderVisita({ visitId, total }: { visitId: string; total: string }) {
  const { ocupado, hacer } = useAccion()
  const [reportar, setReportar] = useState(false)
  const [claim, setClaim] = useState('')
  const [claimedTotal, setClaimedTotal] = useState('')
  const listo = claim.trim().length >= 3
  return (
    <>
      <p>El negocio registró esa compra. ¿Es correcta?</p>
      <Button
        className="des-cta"
        loading={ocupado && !reportar}
        disabled={ocupado}
        data-testid="btn-confirmar-visita"
        onClick={() => hacer(() => responder(confirmarVisitaAction({}, formulario({ visitId, total }))), (r) => r.mensaje ?? 'Gracias')}
      >
        Sí, es correcta
      </Button>
      <Button className="des-cta car-rojo" disabled={ocupado} data-testid="btn-reportar-visita" onClick={() => setReportar(true)}>
        No, reportar
      </Button>
      {reportar ? (
        <Hoja titulo="¿Qué pasó?" cerrar={() => setReportar(false)}>
          <Campo etiqueta="Cuéntanos qué pasó">
            <textarea rows={3} maxLength={1000} value={claim} onChange={(e) => setClaim(e.target.value)} data-testid="reporte-claim" />
          </Campo>
          <Campo etiqueta="¿Cuánto compraste de verdad? (opcional)">
            <input inputMode="decimal" value={claimedTotal} onChange={(e) => setClaimedTotal(e.target.value)} data-testid="reporte-monto" />
          </Campo>
          <Button
            className="des-cta"
            loading={ocupado}
            disabled={ocupado || !listo}
            data-testid="btn-reportar-enviar"
            onClick={() => hacer(() => responder(disputarVisitaAction({}, formulario({ visitId, claim, claimedTotal }))), (r) => r.mensaje ?? 'Reporte enviado', () => setReportar(false))}
          >
            Enviar reporte
          </Button>
        </Hoja>
      ) : null}
    </>
  )
}
