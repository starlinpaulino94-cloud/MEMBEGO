'use client'

/**
 * Vista previa + impresión/reimpresión de una factura.
 *
 * El usuario elige el formato (térmica 58 mm, térmica 80 mm, Carta o A4), ve
 * la factura EXACTAMENTE como saldrá y recién entonces imprime. Cada
 * impresión queda registrada (original / COPIA #N) y auditada. Reutiliza el
 * documento original: nunca genera una factura nueva.
 *
 * Lo que va al papel se renderiza en `AreaDeImpresion`, fuera de este diálogo:
 * dentro de un `DialogContent` (`position: fixed`) la factura salía repetida en
 * cada página y recortada por el `overflow` del diálogo. La vista previa en
 * pantalla enseña el rollo con sus márgenes; el contenido mide lo mismo que en
 * el papel (72 mm útiles en 80 mm, 48 en 58).
 */

import { useState } from 'react'
import { Loader2, Printer } from 'lucide-react'
import { toast } from 'sonner'
import {
  obtenerTicket,
  registrarImpresionTx,
  type TicketPayload,
} from '@/modules/transacciones/actions'
import { TicketPreview } from '@/components/facturas/TicketPreview'
import { FacturaSheet } from '@/components/facturas/FacturaSheet'
import { AreaDeImpresion, type PapelRollo } from '@/components/impresion/AreaDeImpresion'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { cn } from '@membego/ui/cn'

type Formato = '58' | '80' | 'carta' | 'a4'

const FORMATOS: { value: Formato; label: string }[] = [
  { value: '58', label: 'Térmica 58 mm' },
  { value: '80', label: 'Térmica 80 mm' },
  { value: 'carta', label: 'Carta' },
  { value: 'a4', label: 'A4' },
]

export function FacturaPrintDialog({
  transactionId,
  yaImpresa,
  triggerLabel = 'Ver / imprimir',
}: {
  transactionId: string
  /** true = ya tiene impresión original → la siguiente es COPIA. */
  yaImpresa: boolean
  triggerLabel?: string
}) {
  const [open, setOpen] = useState(false)
  const [ticket, setTicket] = useState<TicketPayload | null>(null)
  const [cargando, setCargando] = useState(false)
  const [formato, setFormato] = useState<Formato>('80')
  const [imprimiendo, setImprimiendo] = useState(false)
  const [solicitud, setSolicitud] = useState(0)

  function abrir(siguiente: boolean) {
    setOpen(siguiente)
    if (!siguiente || ticket || cargando) return
    setCargando(true)
    obtenerTicket(transactionId)
      .then((res) => {
        if (res.ticket) setTicket(res.ticket)
        else toast.error(res.error ?? 'No se pudo cargar la factura.')
      })
      .finally(() => setCargando(false))
  }

  async function imprimir() {
    if (!ticket || imprimiendo) return
    setImprimiendo(true)
    try {
      await registrarImpresionTx(transactionId, yaImpresa ? 'Reimpresión desde historial' : undefined)
    } catch {
      /* la auditoría no debe impedir entregar el papel */
    }
    // El área imprime cuando la factura ya está pintada; `onImpreso` libera el botón al cerrar el diálogo del sistema.
    setSolicitud((s) => s + 1)
  }

  const esHoja = formato === 'carta' || formato === 'a4'
  const rollo: PapelRollo = formato === '58' ? 58 : 80

  return (
    <Dialog open={open} onOpenChange={abrir}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="gap-1.5">
          <Printer className="h-3.5 w-3.5" /> {triggerLabel}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Vista previa de la factura</DialogTitle>
        </DialogHeader>

        {/* Selector de formato */}
        <div className="flex flex-wrap gap-2">
          {FORMATOS.map((f) => (
            <button
              key={f.value}
              type="button"
              onClick={() => setFormato(f.value)}
              aria-pressed={formato === f.value}
              className={cn(
                'rounded-full border px-3 py-1.5 text-xs font-semibold transition',
                formato === f.value
                  ? 'border-primary bg-primary/10 text-primary'
                  : 'border-border text-muted-foreground hover:border-primary/40'
              )}
            >
              {f.label}
            </button>
          ))}
        </div>

        {/* Vista previa (idéntica a la impresión) */}
        <div className="max-h-[52vh] overflow-auto rounded-xl border border-border bg-muted/40 p-4">
          {cargando || !ticket ? (
            <div className="flex items-center justify-center py-16 text-muted-foreground">
              <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Cargando factura…
            </div>
          ) : esHoja ? (
            <div className="mx-auto max-w-[210mm] shadow">
              <FacturaSheet ticket={ticket} esCopia={yaImpresa} />
            </div>
          ) : (
            <TicketPreview ticket={ticket} widthMm={rollo} esCopia={yaImpresa} />
          )}
        </div>

        <Button onClick={imprimir} disabled={!ticket || imprimiendo} className="w-full gap-2 py-5 font-semibold">
          {imprimiendo ? <Loader2 className="h-4 w-4 animate-spin" /> : <Printer className="h-4 w-4" />}
          Imprimir {yaImpresa ? '(copia)' : ''}
        </Button>

        {/* Lo que sale en el papel, con el formato elegido: fuera del diálogo y en una sola hoja. */}
        {ticket && (
          <AreaDeImpresion papel={esHoja ? formato : rollo} solicitud={solicitud} onImpreso={() => setImprimiendo(false)}>
            {esHoja ? (
              <FacturaSheet ticket={ticket} esCopia={yaImpresa} />
            ) : (
              <TicketPreview ticket={ticket} widthMm={rollo} esCopia={yaImpresa} papel={false} />
            )}
          </AreaDeImpresion>
        )}
      </DialogContent>
    </Dialog>
  )
}
