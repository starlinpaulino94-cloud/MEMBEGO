'use client'

import { useState } from 'react'
import { FacturaSheet } from '@/components/facturas/FacturaSheet'
import { AreaDeImpresion } from '@/components/impresion/AreaDeImpresion'
import { Button } from '@/components/ui/button'
import type { TicketPayload } from '@/modules/transacciones/ticket'

/** Por el mismo canal que el mostrador: una sola hoja, sin el resto de la pantalla. */
export function ImprimirFactura({ ticket }: { ticket: TicketPayload }) {
  const [solicitud, setSolicitud] = useState(0)
  const [imprimiendo, setImprimiendo] = useState(false)
  return (
    <>
      <Button
        className="des-cta"
        loading={imprimiendo}
        disabled={imprimiendo}
        onClick={() => {
          setImprimiendo(true)
          setSolicitud((n) => n + 1)
        }}
      >
        Imprimir o guardar PDF
      </Button>
      <AreaDeImpresion papel="carta" solicitud={solicitud} onImpreso={() => setImprimiendo(false)}>
        <FacturaSheet ticket={ticket} />
      </AreaDeImpresion>
    </>
  )
}
