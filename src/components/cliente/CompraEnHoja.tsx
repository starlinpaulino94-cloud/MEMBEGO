'use client'

import { useEffect, useState } from 'react'
import { Gift, Loader2 } from 'lucide-react'
import { cargarPagoEnHoja, type PagoEnHojaDatos } from '@/modules/membresia/pagoEnHoja'
import { ComprobantePagoForm } from '@/components/cliente/ComprobantePagoForm'
import { OpcionesPago } from '@/components/membresia/OpcionesPago'
import { CancelarPagoBoton } from '@/components/membresia/CancelarPagoBoton'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'

/**
 * COMPRA EN UNA HOJA.
 *
 * Al tocar «Seleccionar este plan» el cliente ya no cambia de página: aquí
 * mismo ve el plan, lo que va a pagar y las formas de pagar. La membresía ya
 * existe (la creó `seleccionarPlan`, con todas sus reglas), así que cerrar la
 * hoja no pierde nada: la compra queda pendiente en «Mis membresías», como
 * antes, y se puede retomar o cancelar.
 *
 * Reutiliza `OpcionesPago` tal cual: tarjeta, transferencia y sucursal son las
 * de siempre; solo cambia dónde viven.
 */
export function CompraEnHoja({
  membershipId,
  onCerrar,
}: {
  /** null = hoja cerrada. */
  membershipId: string | null
  onCerrar: () => void
}) {
  // La respuesta lleva el id al que pertenece: así nunca se muestran los datos
  // de una compra anterior y no hace falta «reiniciar» estado en el efecto.
  const [respuesta, setRespuesta] = useState<{
    id: string
    datos: PagoEnHojaDatos | null
    error: string | null
  } | null>(null)

  useEffect(() => {
    if (!membershipId) return
    let vigente = true
    void cargarPagoEnHoja(membershipId)
      .then((r) => {
        if (!vigente) return
        setRespuesta(
          r.ok
            ? { id: membershipId, datos: r.datos, error: null }
            : { id: membershipId, datos: null, error: r.error }
        )
      })
      // Sin red la llamada al servidor RECHAZA en vez de responder: sin esto la
      // hoja se quedaba en «Preparando tu pago…» para siempre.
      .catch(() => {
        if (!vigente) return
        setRespuesta({
          id: membershipId,
          datos: null,
          error: 'No pudimos abrir el pago. Revisa tu conexión, cierra esta ventana e inténtalo de nuevo.',
        })
      })
    return () => {
      vigente = false
    }
  }, [membershipId])

  const abierta = membershipId != null
  const actual = respuesta && respuesta.id === membershipId ? respuesta : null
  const d = actual?.datos ?? null
  const error = actual?.error ?? null
  const cargando = abierta && !actual

  return (
    <Sheet open={abierta} onOpenChange={(v) => !v && onCerrar()}>
      <SheetContent
        side="bottom"
        className="mx-auto max-h-[92svh] w-full max-w-xl rounded-t-2xl p-0 sm:max-h-[90svh]"
      >
        <SheetHeader className="px-5 pt-5 text-left">
          <SheetTitle className="text-xl">Completa tu compra</SheetTitle>
          <SheetDescription>
            {d ? `Plan ${d.planNombre} · ${d.companyName}` : 'Un momento, preparando el pago…'}
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-5 px-5 pb-8">
          {cargando && !d && (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground" role="status">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Preparando tu pago…
            </div>
          )}

          {error && (
            <p role="alert" className="rounded-xl border border-destructive/20 bg-destructive/5 p-3 text-sm text-destructive">
              {error}
            </p>
          )}

          {d && (
            <>
              <div className="rounded-2xl border border-border/60 bg-muted/30 p-4">
                {d.descuentoTexto && (
                  <div className="mb-3 space-y-1.5 border-b border-border/60 pb-3 text-sm">
                    <div className="flex justify-between text-muted-foreground">
                      <span>Plan {d.planNombre}</span>
                      <span>{d.precioTexto}</span>
                    </div>
                    <div className="flex justify-between font-medium text-foreground">
                      <span className="inline-flex items-center gap-1.5">
                        <Gift className="h-4 w-4" aria-hidden /> Descuento de bienvenida
                      </span>
                      <span>-{d.descuentoTexto}</span>
                    </div>
                  </div>
                )}
                <div className="flex items-end justify-between gap-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                    Total a pagar
                  </p>
                  <p className="text-3xl font-bold tracking-tight text-foreground">{d.totalTexto}</p>
                </div>
              </div>

              <OpcionesPago
                objetivo={{ membershipId: d.membershipId }}
                comprobanteForm={
                  <ComprobantePagoForm
                    objetivo={{ membershipId: d.membershipId }}
                    metodosPago={d.transferencias}
                  />
                }
                companyName={d.companyName}
                transferencias={d.transferencias}
                presenciales={d.presenciales}
                sucursales={d.sucursales}
                avisoPresencialEnviado={d.avisoPresencialEnviado}
                referencia={d.referencia}
                transferenciaDisponible={d.transferenciaDisponible}
                tarjetaDisponible={d.tarjetaDisponible}
                montoTexto={d.montoTexto}
                tokensConfig={d.tokensConfig}
                logoUrl={d.logoUrl}
                urlExito={`/membresia/${d.membershipId}`}
              />

              <div className="border-t border-border/60 pt-4">
                <CancelarPagoBoton membershipId={d.membershipId} esCambioPlan={false} />
              </div>
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}
