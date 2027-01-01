import { Input } from '@/components/ui/input'
import { SelectNativo } from '@/components/ui/select-nativo'
import { Textarea } from '@/components/ui/textarea'
import { Ir, Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { enviarNotificacionSegmento } from '@/modules/admin/notifSegmentActions'
import type { ConteoSegmentos } from '@/modules/admin/segmentos-def'
import { SEGMENTOS } from '@/modules/admin/segmentos-def'
import { personas } from '@/modules/admin/clientela/nucleo'
import { enviarTextoAction } from '@/modules/mensajeria/actions'
import type { ConversacionVista, MensajeVista } from '@/modules/mensajeria/bandeja'
import { FormAccion, type Accion } from '../diario/FormAccion'
import { Cabecera, CampoOpciones, Filtros, SinNada } from '../diario/piezas'
import { RUTA_MENSAJES } from './rutas'

const POR_PLAN = 'plan:'

const avisar: Accion = async (_, datos) => {
  'use server'
  const a = String(datos.get('a') ?? '')
  const f = new FormData()
  f.set('segmento', a.startsWith(POR_PLAN) ? 'plan' : a)
  if (a.startsWith(POR_PLAN)) f.set('planId', a.slice(POR_PLAN.length))
  f.set('titulo', String(datos.get('titulo') ?? ''))
  f.set('mensaje', String(datos.get('mensaje') ?? ''))
  return enviarNotificacionSegmento({}, f)
}

const quien = (c: ConversacionVista) => c.contacto.nombre ?? c.contacto.telefono ?? 'Sin nombre'

export function MensajesNuevos({
  conteos,
  planes,
  elegido,
  conversaciones,
  hilo,
  cuando,
}: {
  /** `null`: no se pudo contar; se puede enviar igual. */
  conteos: ConteoSegmentos | null
  planes: { id: string; nombre: string }[]
  elegido: string
  /** `null`: no hay ninguna conversación o esta persona no puede verlas. */
  conversaciones: ConversacionVista[] | null
  hilo: { conversacion: ConversacionVista; mensajes: MensajeVista[] } | null
  cuando: (d: Date) => string
}) {
  const grupos = SEGMENTOS.filter((s) => s.value !== 'plan').map((s) => {
    const n = conteos?.[s.value as keyof ConteoSegmentos]
    return [s.value, n == null ? s.label : `${s.label}, ${personas(n)}`] as const
  })
  return (
    <div className="emp-pantalla">
      <Cabecera titulo="Mensajes" />
      <div className="emp-cols">
        <FormAccion accion={avisar} exito="Aviso enviado." boton="Enviar aviso">
          <h2>Avisar a un grupo</h2>
          <label className="emp-fl">
            A quién
            <SelectNativo name="a" defaultValue={grupos.some(([v]) => v === elegido) ? elegido : 'todos'}>
              {grupos.map(([v, t]) => (
                <option key={v} value={v}>
                  {t}
                </option>
              ))}
              {planes.map((p) => (
                <option key={p.id} value={`${POR_PLAN}${p.id}`}>
                  Miembros del plan {p.nombre}
                </option>
              ))}
            </SelectNativo>
          </label>
          <label className="emp-fl">
            Título
            <Input name="titulo" required maxLength={100} placeholder="Ej: Este fin de semana, 2x1" autoComplete="off" />
          </label>
          <label className="emp-fl">
            Mensaje
            <Textarea name="mensaje" required maxLength={500} rows={3} />
          </label>
        </FormAccion>
        {conversaciones ? <Conversacion conversaciones={conversaciones} hilo={hilo} cuando={cuando} /> : null}
      </div>
    </div>
  )
}

function Conversacion({ conversaciones, hilo, cuando }: { conversaciones: ConversacionVista[]; hilo: { conversacion: ConversacionVista; mensajes: MensajeVista[] } | null; cuando: (d: Date) => string }) {
  const id = hilo?.conversacion.id ?? ''
  const enviar: Accion = async (_, datos) => {
    'use server'
    datos.set('conversacionId', id)
    const r = await enviarTextoAction({}, datos)
    return { success: Boolean(r.success), error: r.error }
  }
  return (
    <Tarjeta id="conversacion" titulo="Conversación" accion={<Ir href="/admin/crm/conversaciones">Ver todas</Ir>}>
      <Filtros ruta={RUTA_MENSAJES} etiqueta="Elegir conversación" hay={false}>
        <CampoOpciones nombre="conversacion" etiqueta="Cliente" valor={id} opciones={conversaciones.map((c) => [c.id, `${quien(c)}${c.noLeidos > 0 ? `, ${c.noLeidos} sin leer` : ''}`] as const)} />
      </Filtros>
      {!hilo || hilo.mensajes.length === 0 ? (
        <SinNada>Aún no han hablado.</SinNada>
      ) : (
        <ul className="emp-hablar" tabIndex={0} aria-label={`Mensajes con ${quien(hilo.conversacion)}`}>
          {hilo.mensajes.map((m) => (
            <li key={m.id} className="emp-globo" data-mio={m.direccion === 'SALIENTE' || undefined}>
              {m.texto ?? (m.plantilla?.nombre ? `Plantilla «${m.plantilla.nombre}»` : 'Archivo adjunto')}
              <small className="emp-debajo">
                {cuando(m.timestamp)}
                {m.estado === 'FALLIDO' ? ', no se pudo enviar' : ''}
              </small>
            </li>
          ))}
        </ul>
      )}
      {hilo ? (
        hilo.conversacion.ventanaAbierta ? (
          <FormAccion key={`${id}-${hilo.mensajes.length}`} accion={enviar} exito="Mensaje enviado." boton="Enviar" className="emp-escribir">
            <label className="emp-fl">
              <span className="sr-only">Mensaje</span>
              <Input name="texto" required maxLength={4096} placeholder="Escribe un mensaje" autoComplete="off" />
            </label>
          </FormAccion>
        ) : (
          <p className="emp-aviso">Pasaron más de 24 horas desde su último mensaje. Ahora solo se le puede escribir con una plantilla, desde «Ver todas».</p>
        )
      ) : null}
    </Tarjeta>
  )
}
