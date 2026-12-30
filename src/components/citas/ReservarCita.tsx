'use client'

import { useActionState, useEffect, useState } from 'react'
import { CalendarCheck2, Car, Loader2, MapPin } from 'lucide-react'
import { toast } from 'sonner'
import { reservarCita, type CitaActionState } from '@/modules/citas/actions'
import type { SlotDisponible } from '@/modules/citas/queries'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

interface VehiculoOption {
  id: string
  marca: string
  modelo: string
}

interface SucursalOption {
  id: string
  nombre: string
}

const init: CitaActionState = {}

/**
 * Grid de turnos del día + diálogo de confirmación de la reserva.
 * La disponibilidad viene calculada del servidor; el servidor la revalida
 * de todos modos al reservar.
 */
export function ReservarCita({
  fecha,
  etiquetaFecha,
  slots,
  vehiculos,
  sucursales,
  limiteDiaAlcanzado,
  notas,
  compraId,
  compraTitulo,
  empresaId,
  servicioInicial,
  sucursalInicial,
  cupon = null,
}: {
  fecha: string
  etiquetaFecha: string
  slots: SlotDisponible[]
  vehiculos: VehiculoOption[]
  /**
   * Sucursales activas del negocio. Con una sola NO se pregunta —el servidor
   * la asigna—; el selector solo aparece cuando de verdad hay que elegir.
   */
  sucursales: SucursalOption[]
  limiteDiaAlcanzado: boolean
  notas: string | null
  /** Recompensa gratis a canjear: al reservar se habilita su QR. */
  compraId?: string | null
  compraTitulo?: string | null
  /** Negocio elegido desde su página; sin él se reserva en el activo de la sesión. */
  empresaId?: string
  /** Lo que se trae puesto desde la ficha de un servicio. */
  servicioInicial?: string
  sucursalInicial?: string
  /** La oferta con la que reserva. `fuera`: los turnos de este día que empiezan cuando el cupón ya venció. */
  cupon?: { id: string; code: string; precio: string; precioNormal: string; vence: string; fuera: string[] } | null
}) {
  const [horaSeleccionada, setHoraSeleccionada] = useState<string | null>(null)
  const [state, formAction, pending] = useActionState(reservarCita, init)

  useEffect(() => {
    if (state.success) {
      toast.success(state.mensaje ?? 'Cita reservada.')
      // Cerrar fuera del cuerpo del efecto (regla set-state-in-effect).
      const t = setTimeout(() => setHoraSeleccionada(null), 0)
      return () => clearTimeout(t)
    }
    if (state.error) toast.error(state.error)
  }, [state])

  if (limiteDiaAlcanzado) {
    return (
      <p className="rounded-2xl border border-dashed border-border/80 bg-muted/20 p-6 text-center text-sm text-muted-foreground">
        Este día ya alcanzó el máximo de citas. Prueba con otro día.
      </p>
    )
  }

  const sinCupon = cupon !== null && horaSeleccionada !== null && cupon.fuera.includes(horaSeleccionada)

  const hayDisponibles = slots.some((s) => s.libres > 0 && !s.vencido)

  return (
    <div>
      {!hayDisponibles ? (
        <p className="rounded-2xl border border-dashed border-border/80 bg-muted/20 p-6 text-center text-sm text-muted-foreground">
          No quedan turnos disponibles para este día.
        </p>
      ) : (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
          {slots.map((s) => {
            const agotado = s.libres <= 0 || s.vencido
            return (
              <button
                key={s.hm}
                type="button"
                disabled={agotado}
                onClick={() => setHoraSeleccionada(s.hm)}
                aria-label={`Reservar a las ${s.hm}`}
                className={cn(
                  'rounded-xl border px-3 py-2.5 text-sm font-semibold transition',
                  agotado
                    ? 'cursor-not-allowed border-border/50 bg-muted/40 text-muted-foreground/50 line-through'
                    : 'border-border/70 bg-card text-foreground hover:border-foreground/40 hover:-translate-y-0.5'
                )}
              >
                {s.hm}
                {!agotado && s.libres > 1 && (
                  <span className="mt-0.5 block text-xs font-medium text-muted-foreground">
                    {s.libres} cupos
                  </span>
                )}
              </button>
            )
          })}
        </div>
      )}

      <Dialog open={horaSeleccionada != null} onOpenChange={(o) => !o && setHoraSeleccionada(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CalendarCheck2 className="h-5 w-5 text-primary" />
              Confirmar cita
            </DialogTitle>
            <DialogDescription>
              {etiquetaFecha} a las{' '}
              <span className="font-semibold text-foreground">{horaSeleccionada}</span>
            </DialogDescription>
          </DialogHeader>

          {cupon ? (
            sinCupon ? (
              <p role="alert" className="rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-sm text-foreground">
                <b>Tu cupón vence antes de esta cita.</b> Vale hasta el {cupon.vence} Si reservas este turno pagas {cupon.precioNormal}, no {cupon.precio}. Elige uno anterior para usar la oferta.
              </p>
            ) : (
              <p className="rounded-xl bg-muted/40 p-3 text-sm text-foreground">
                Pagas <b>{cupon.precio}</b> con tu cupón {cupon.code}.
              </p>
            )
          ) : null}

          {notas && (
            <p className="rounded-xl bg-muted/40 p-3 text-xs leading-relaxed text-muted-foreground">
              {notas}
            </p>
          )}

          <form action={formAction} className="space-y-4">
            {empresaId && <input type="hidden" name="empresaId" value={empresaId} />}
            {cupon && sucursales.length === 1 ? <input type="hidden" name="sucursalId" value={sucursales[0]!.id} /> : null}
            {cupon ? <input type="hidden" name="cuponId" value={cupon.id} /> : null}
            {sinCupon ? <input type="hidden" name="sinCupon" value="1" /> : null}
            <input type="hidden" name="fecha" value={fecha} />
            <input type="hidden" name="hora" value={horaSeleccionada ?? ''} />
            {compraId && <input type="hidden" name="compraId" value={compraId} />}
            {compraId && compraTitulo && (
              <p className="rounded-xl border border-success/25 bg-success/10 p-3 text-xs leading-relaxed text-foreground">
                Esta cita es para canjear tu <strong>{compraTitulo}</strong> gratis.
                Al confirmarla, tu QR quedará habilitado.
              </p>
            )}

            {/* Solo con varias: con una sola la asigna el servidor, y un
                desplegable de una opción es una pregunta sin pregunta. */}
            {sucursales.length > 1 && (
              <label className="block text-sm font-medium text-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-4 w-4 text-muted-foreground" /> ¿En cuál sucursal?
                </span>
                <select
                  name="sucursalId"
                  required
                  defaultValue={sucursalInicial ?? ''}
                  className="mt-1.5 w-full rounded-xl border border-input bg-background px-3 py-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="" disabled>
                    Elige una
                  </option>
                  {sucursales.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nombre}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {vehiculos.length > 0 && (
              <label className="block text-sm font-medium text-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <Car className="h-4 w-4 text-muted-foreground" /> Vehículo (opcional)
                </span>
                <select
                  name="vehiculoId"
                  defaultValue={vehiculos.length === 1 ? vehiculos[0].id : ''}
                  className="mt-1.5 w-full rounded-xl border border-input bg-background px-3 py-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="">Sin especificar</option>
                  {vehiculos.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.marca} {v.modelo}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="block text-sm font-medium text-foreground">
              ¿Qué necesitas? (opcional)
              <textarea
                name="servicio"
                defaultValue={servicioInicial}
                rows={2}
                maxLength={300}
                placeholder="Ej.: lavado completo y aspirado"
                className="mt-1.5 w-full rounded-xl border border-input bg-background px-3 py-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </label>

            <Button type="submit" disabled={pending} className="min-h-12 w-full gap-2 font-bold">
              {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <CalendarCheck2 className="h-4 w-4" />}
              {sinCupon ? `Reservar por ${cupon.precioNormal}` : 'Reservar este turno'}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
