'use client'

import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { ReceiptTicket } from '@/components/scanner/ReceiptTicket'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { obtenerTicket, registrarImpresionTx, type TicketPayload } from '@/modules/transacciones/actions'
import type { TonoDelSello } from '@/modules/scanner/resultado-nuevo'

/** El marco de cualquier resultado: «Volver», su título y sus botones. */
export function Resultado({ titulo, alVolver, acciones, children }: { titulo: string; alVolver: () => void; acciones?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="emp-pantalla" data-testid="resultado-escaner">
      <Button type="button" variant="link" className="emp-lnk emp-volver" onClick={alVolver}>
        Volver
      </Button>
      <div className="emp-cab">
        <h1 role="status">{titulo}</h1>
        {acciones ? <div className="emp-acciones">{acciones}</div> : null}
      </div>
      {children}
    </div>
  )
}

export type Par = readonly [string, React.ReactNode]

/** Una tarjeta de datos. Lo que no tiene valor no sale. */
export function Datos({ titulo, sello, datos, children }: { titulo: string; sello?: { texto: string; tono: TonoDelSello }; datos: readonly Par[]; children?: React.ReactNode }) {
  return (
    <section className="emp-k">
      <div className="emp-cab">
        <h2>{titulo}</h2>
        {sello ? <Badge variant={sello.tono}>{sello.texto}</Badge> : null}
      </div>
      <dl className="emp-lineas">
        {datos.map(([nombre, valor]) =>
          valor === null || valor === undefined || valor === '' ? null : (
            <div key={nombre} className="emp-dato">
              <dt>{nombre}</dt>
              <dd>{valor}</dd>
            </div>
          )
        )}
      </dl>
      {children}
    </section>
  )
}

export function Aviso({ tono, children }: { tono: 'mal' | 'ojo' | 'bien'; children: React.ReactNode }) {
  return (
    <p className="emp-aviso" data-tono={tono} role={tono === 'mal' ? 'alert' : undefined}>
      {children}
    </p>
  )
}

/** Escanear otro o volver a empezar: lo que sigue a un resultado que no se puede usar. */
export function Seguir({ alSeguir, alVolver }: { alSeguir: () => void; alVolver: () => void }) {
  return (
    <>
      <Button onClick={alSeguir}>Escanear siguiente</Button>
      <Button variant="secondary" onClick={alVolver}>
        Volver al inicio
      </Button>
    </>
  )
}

/**
 * Imprimir el comprobante de una operación. El servidor numera cada impresión: la primera es el original y desde la segunda el papel
 * dice «COPIA #N». `ReceiptTicket` imprime cuando ya está pintado con esos datos.
 */
export function useImpresion(transaccionId: string | undefined, ticketListo?: TicketPayload) {
  const [ticket, setTicket] = useState(ticketListo)
  const [copia, setCopia] = useState<number>()
  const [solicitud, setSolicitud] = useState(0)
  const [imprimiendo, empezar] = useTransition()

  function imprimir(motivo: string) {
    if (!transaccionId) return
    empezar(async () => {
      try {
        const papel = ticket ?? (await obtenerTicket(transaccionId)).ticket
        if (!papel) {
          toast.error('No se pudo preparar el comprobante.')
          return
        }
        // Que no se pueda numerar no debe impedir entregar el papel.
        const { numero } = await registrarImpresionTx(transaccionId, solicitud > 0 || !ticketListo ? motivo : undefined).catch(() => ({}) as { numero?: number })
        setTicket(papel)
        setCopia(numero && numero > 1 ? numero : undefined)
        setSolicitud((n) => n + 1)
      } catch {
        toast.error('No se pudo imprimir el comprobante.')
      }
    })
  }

  return {
    imprimir,
    imprimiendo,
    yaImpreso: solicitud > 0,
    papel: ticket ? <ReceiptTicket ticket={ticket} esCopia={Boolean(copia)} copiaNumero={copia} logoUrl={ticket.empresa.logoUrl} solicitud={solicitud} /> : null,
  }
}

/** «Al terminar»: qué quedó hecho, su número y el ticket. */
export function Terminado({
  titulo,
  texto,
  datos,
  transaccionId,
  ticket,
  alSeguir,
  alVolver,
}: {
  titulo: string
  texto: string
  datos: readonly Par[]
  transaccionId?: string
  ticket?: TicketPayload
  alSeguir: () => void
  alVolver: () => void
}) {
  const { imprimir, imprimiendo, yaImpreso, papel } = useImpresion(transaccionId, ticket)
  return (
    <Resultado titulo={titulo} alVolver={alVolver}>
      <Datos titulo="Al terminar" datos={datos}>
        <p className="emp-mut">{texto}</p>
        <div className="emp-acciones">
          <Button onClick={alSeguir}>Escanear siguiente</Button>
          {transaccionId ? (
            <Button variant="secondary" disabled={imprimiendo} aria-busy={imprimiendo} onClick={() => imprimir('Reimpresión desde el escáner')}>
              {yaImpreso ? 'Reimprimir' : 'Imprimir'}
            </Button>
          ) : null}
          <Button variant="secondary" onClick={alVolver}>
            Finalizar
          </Button>
        </div>
      </Datos>
      {papel}
    </Resultado>
  )
}
