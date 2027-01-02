import { Textarea } from '@/components/ui/textarea'
import { Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { enviarNotificacionSegmento } from '@/modules/admin/notifSegmentActions'
import { SEGMENTOS, type ConteoSegmentos } from '@/modules/admin/segmentos-def'
import { FormAccion, type Accion } from '../diario/FormAccion'
import { Cabecera } from '../diario/piezas'
import { Campo } from '../diario/productos/campos'
import { AQuien } from './AQuien'

const enviar: Accion = async (_, datos) => {
  'use server'
  const r = await enviarNotificacionSegmento({}, datos)
  const n = r.enviadas ?? 0
  return { success: r.success, error: r.error, mensaje: n === 1 ? 'Aviso enviado a 1 persona.' : `Aviso enviado a ${n.toLocaleString('en-US')} personas.` }
}

/** `conteos` en `null`: no se pudo contar. Se puede enviar igual. */
export function NotificacionesNuevas({ conteos, planes }: { conteos: ConteoSegmentos | null; planes: { id: string; nombre: string }[] }) {
  const grupos = SEGMENTOS.filter((s) => s.value !== 'plan' || planes.length > 0).map((s) => {
    const n = conteos?.[s.value as keyof ConteoSegmentos]
    return [s.value, n == null ? s.label.replace('…', '') : `${s.label} (${n.toLocaleString('en-US')})`] as const
  })
  return (
    <div className="emp-pantalla">
      <Cabecera titulo="Enviar notificación" />
      <FormAccion accion={enviar} exito="Aviso enviado." boton="Enviar" className="emp-form-suelto emp-form-ancho">
        <AQuien grupos={grupos} planes={planes}>
          <Tarjeta id="aviso-mensaje" titulo="Mensaje">
            <Campo etiqueta="Título" nombre="titulo" required maxLength={100} placeholder="Ej: ¡Este fin de semana 2x1!" />
            <label className="emp-fl">
              Mensaje
              <Textarea name="mensaje" required maxLength={500} rows={3} />
            </label>
          </Tarjeta>
        </AQuien>
      </FormAccion>
    </div>
  )
}
