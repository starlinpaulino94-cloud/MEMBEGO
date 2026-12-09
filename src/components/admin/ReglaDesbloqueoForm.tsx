'use client'

import { useActionState, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { crearRegla, type ReglaState } from '@/modules/desbloqueos/actions'
import {
  ACCIONES_DISPONIBLES,
  ETIQUETA_ACCION,
  ETIQUETA_EVENTO,
  EVENTOS_DISPONIBLES,
  describirRegla,
  type AccionDesbloqueo,
  type EventoDesbloqueo,
} from '@/modules/desbloqueos/reglas'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SelectNativo } from '@/components/ui/select-nativo'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Campo } from '@/components/ui/campo'
import { FormActions, FormSection } from '@/components/ui/form-section'

interface PromoOpcion {
  id: string
  titulo: string
  activo: boolean
}

const init: ReglaState = {}

export function ReglaDesbloqueoForm({ promociones }: { promociones: PromoOpcion[] }) {
  const router = useRouter()
  const [state, formAction, pending] = useActionState(crearRegla, init)

  const [origen, setOrigen] = useState('')
  const [destino, setDestino] = useState('')
  const [evento, setEvento] = useState<EventoDesbloqueo>('PRIMER_CANJE')
  const [eventoN, setEventoN] = useState('2')
  const [accion, setAccion] = useState<AccionDesbloqueo>('ENTREGAR')
  const [retraso, setRetraso] = useState('0')
  const [plazo, setPlazo] = useState('')
  const habilita = accion === 'HABILITAR'

  useEffect(() => {
    if (state.success) {
      toast.success('Regla creada.')
      router.push('/admin/promociones/desbloqueos')
      router.refresh()
    }
  }, [state.success, router])

  const titulo = (id: string) => promociones.find((p) => p.id === id)?.titulo ?? '…'
  const frase = describirRegla({
    origenTitulo: origen ? titulo(origen) : 'la promoción de origen',
    destinoTitulo: destino ? titulo(destino) : 'la promoción destino',
    evento,
    eventoN: Number(eventoN) || 2,
    accion,
    retrasoDias: Math.max(0, Number(retraso) || 0),
    plazoDias: plazo.trim() === '' ? null : Number(plazo) || null,
  })

  return (
    <form action={formAction} className="space-y-8">
      {state.error && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      )}

      <FormSection title="La regla" description="Un nombre para reconocerla en la lista.">
        <Campo id="nombre" etiqueta="Nombre">
          {(control) => (
            <Input name="nombre" placeholder="Ej: Primer lavado → segundo al 50%" required {...control} />
          )}
        </Campo>
      </FormSection>

      <FormSection
        title="Cuándo se dispara"
        description="La promoción que el cliente tiene que adquirir o usar, y qué tiene que hacer con ella."
      >
        <Campo id="origenPromocionId" etiqueta="Promoción de origen">
          {(control) => (
            <SelectNativo
              name="origenPromocionId"
              required
              value={origen}
              onChange={(e) => setOrigen(e.target.value)}
              {...control}
            >
              <option value="">Elige una promoción</option>
              {promociones.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.titulo}
                  {p.activo ? '' : ' (pausada)'}
                </option>
              ))}
            </SelectNativo>
          )}
        </Campo>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo id="evento" etiqueta="El cliente…">
            {(control) => (
              <SelectNativo
                name="evento"
                value={evento}
                onChange={(e) => setEvento(e.target.value as EventoDesbloqueo)}
                {...control}
              >
                {EVENTOS_DISPONIBLES.map((ev) => (
                  <option key={ev} value={ev}>
                    {ETIQUETA_EVENTO[ev]}
                  </option>
                ))}
              </SelectNativo>
            )}
          </Campo>
          {evento === 'N_CANJES' && (
            <Campo id="eventoN" etiqueta="¿Cuántos canjes?">
              {(control) => (
                <Input
                  name="eventoN"
                  type="number"
                  min={2}
                  max={100}
                  value={eventoN}
                  onChange={(e) => setEventoN(e.target.value)}
                  {...control}
                />
              )}
            </Campo>
          )}
        </div>
      </FormSection>

      <FormSection title="Qué desbloquea" description="Cualquier promoción de tu empresa, del tipo que sea.">
        <Campo id="destinoPromocionId" etiqueta="Promoción que se desbloquea">
          {(control) => (
            <SelectNativo
              name="destinoPromocionId"
              required
              value={destino}
              onChange={(e) => setDestino(e.target.value)}
              {...control}
            >
              <option value="">Elige una promoción</option>
              {promociones
                .filter((p) => p.id !== origen)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.titulo}
                    {p.activo ? '' : ' (pausada)'}
                  </option>
                ))}
            </SelectNativo>
          )}
        </Campo>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo id="accion" etiqueta="El sistema…">
            {(control) => (
              <SelectNativo
                name="accion"
                value={accion}
                onChange={(e) => setAccion(e.target.value as AccionDesbloqueo)}
                {...control}
              >
                {ACCIONES_DISPONIBLES.map((a) => (
                  <option key={a} value={a}>
                    {ETIQUETA_ACCION[a]}
                  </option>
                ))}
              </SelectNativo>
            )}
          </Campo>
          <Campo
            id="retrasoDias"
            etiqueta="Esperar (días)"
            ayuda="0 = de inmediato. Con espera, el desbloqueo se entrega en la revisión diaria."
          >
            {(control) => (
              <Input
                name="retrasoDias"
                type="number"
                min={0}
                max={365}
                value={retraso}
                onChange={(e) => setRetraso(e.target.value)}
                {...control}
              />
            )}
          </Campo>
        </div>
      </FormSection>

      <FormSection title="Límites" description="Todo es opcional.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo
            id="plazoDias"
            etiqueta={habilita ? 'Plazo para adquirirla (días)' : 'Plazo para usarla (días)'}
            opcional
            ayuda={
              habilita
                ? 'Cuánto tiempo tiene el cliente para comprarla. Vacío = sin límite.'
                : 'Vacío = lo que ya diga la promoción.'
            }
          >
            {(control) => (
              <Input
                name="plazoDias"
                type="number"
                min={1}
                value={plazo}
                onChange={(e) => setPlazo(e.target.value)}
                {...control}
              />
            )}
          </Campo>
          {habilita && (
            <Campo
              id="precioEspecial"
              etiqueta="Precio especial (RD$)"
              opcional
              ayuda="Lo que paga quien la desbloqueó. Vacío = el precio normal de la promoción."
            >
              {(control) => <Input name="precioEspecial" type="number" min={0} step="0.01" {...control} />}
            </Campo>
          )}
          <Campo
            id="cupoMaximo"
            etiqueta="Tope de clientes"
            opcional
            ayuda="Cuántos clientes puede desbloquear en total."
          >
            {(control) => <Input name="cupoMaximo" type="number" min={1} {...control} />}
          </Campo>
        </div>
        <p className="text-sm text-muted-foreground">
          Cada cliente desbloquea una regla una sola vez.
          {habilita &&
            ' Al guardar, la promoción que se desbloquea deja de verse para el público y solo la ven quienes la desbloquean.'}
        </p>
      </FormSection>

      <div className="rounded-xl border bg-muted/40 p-4 text-sm" aria-live="polite">
        <p className="mb-1 font-medium text-foreground">Así quedaría</p>
        <p className="text-muted-foreground">{frase}</p>
      </div>

      <FormActions>
        <Button type="button" variant="ghost" onClick={() => router.back()}>
          Cancelar
        </Button>
        <Button type="submit" loading={pending}>
          Crear regla
        </Button>
      </FormActions>
    </form>
  )
}
