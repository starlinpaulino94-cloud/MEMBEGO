'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { FacturaSheet } from '@/components/facturas/FacturaSheet'
import { TicketPreview } from '@/components/facturas/TicketPreview'
import { AreaDeImpresion, type Papel } from '@/components/impresion/AreaDeImpresion'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { registrarImpresionTx } from '@/modules/transacciones/actions'
import type { TicketPayload } from '@/modules/transacciones/ticket'
import { Tamano } from '../Tamano'

/** Elegir el papel, decir por qué se reimprime e imprimir el comprobante de siempre. La impresión queda anotada. */
export function ImprimirComprobante({ ticket, yaImpreso }: { ticket: TicketPayload; yaImpreso: boolean }) {
  const router = useRouter()
  const [papel, setPapel] = useState<Papel>(80)
  const [motivo, setMotivo] = useState('')
  const [solicitud, setSolicitud] = useState(0)
  const [imprimiendo, setImprimiendo] = useState(false)
  // El papel que está saliendo no cambia a «copia» a mitad de la impresión, cuando la página se pone al día.
  const [copia, setCopia] = useState(yaImpreso)

  async function imprimir() {
    setImprimiendo(true)
    setCopia(yaImpreso)
    // Que no se pueda anotar no debe impedir entregar el papel.
    await registrarImpresionTx(ticket.transactionId, motivo.trim() || (yaImpreso ? 'Reimpresión desde historial' : undefined)).catch(() => undefined)
    setSolicitud((n) => n + 1)
  }

  return (
    <>
      <div className="emp-k emp-form">
        <h2>Tamaño</h2>
        <Tamano papel={papel} alElegir={setPapel} />
        {yaImpreso ? (
          <label className="emp-fl">
            Motivo de la reimpresión
            <Input value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={200} placeholder="Opcional" autoComplete="off" />
          </label>
        ) : null}
      </div>
      <Button className="emp-cta" disabled={imprimiendo} aria-busy={imprimiendo} onClick={imprimir}>
        Imprimir comprobante
      </Button>
      <AreaDeImpresion
        papel={papel}
        solicitud={solicitud}
        onImpreso={() => {
          setImprimiendo(false)
          router.refresh()
        }}
      >
        {papel === 58 || papel === 80 ? <TicketPreview ticket={ticket} widthMm={papel} esCopia={copia} papel={false} /> : <FacturaSheet ticket={ticket} esCopia={copia} />}
      </AreaDeImpresion>
    </>
  )
}
