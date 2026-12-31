'use client'

import { useState } from 'react'
import { FacturaSheet } from '@/components/facturas/FacturaSheet'
import { AreaDeImpresion } from '@/components/impresion/AreaDeImpresion'
import { Button } from '@/components/ui/button'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { DIAS_DEL_ENLACE_COMPARTIDO } from '@/modules/cliente/actividad-nucleo'
import type { TicketPayload } from '@/modules/transacciones/ticket'

/** El enlace abre sin cuenta: se dice cuánto dura y quién puede verlo. */
export function CopiarEnlace({ enlace, texto, claro }: { enlace: string | null; texto: string; claro?: boolean }) {
  const { copied, copy } = useCopyToClipboard()
  if (!enlace) return null
  return (
    <>
      <Button className={claro ? 'des-cta des-claro' : 'des-cta'} onClick={() => copy(enlace, { successMessage: 'Enlace copiado', errorMessage: 'No se pudo copiar' })}>
        {copied ? 'Copiado' : texto}
      </Button>
      <p className="ini-mut">Quien tenga el enlace puede verlo durante {DIAS_DEL_ENLACE_COMPARTIDO} días.</p>
    </>
  )
}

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
