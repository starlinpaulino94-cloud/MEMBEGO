import { Input } from '@/components/ui/input'
import { SelectNativo } from '@/components/ui/select-nativo'
import { Textarea } from '@/components/ui/textarea'
import { Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { CANALES } from '@/modules/admin/marketing/nucleo'
import { actualizarCampanaAction, crearCampanaAction } from '@/modules/geo/segmentacion/actions'
import { RADIO_MAX_KM, RADIO_MIN_KM } from '@/modules/geo/segmentacion/campos'
import { FormAccion, type Accion } from '../diario/FormAccion'
import { Cabecera } from '../diario/piezas'
import { Campo } from '../diario/productos/campos'
import { envio, RUTA_CAMPANAS } from './rutas'

type Opcion = { id: string; nombre: string }
export interface ValoresDeCampana {
  nombre: string
  mensaje: string
  canales: string
  dia: string
  hora: string
  maxPorDia: number
  maxPorSemana: number
  prioridad: number
  segmentoId: string
  sucursalId: string
  radioKm: number | null
}
export const CAMPANA_VACIA: ValoresDeCampana = { nombre: '', mensaje: '', canales: 'IN_APP', dia: '', hora: '', maxPorDia: 1, maxPorSemana: 2, prioridad: 0, segmentoId: '', sucursalId: '', radioKm: null }

/** El día y la hora van juntos: uno sin el otro no es una fecha. */
export function fechaDelFormulario(datos: FormData): { valor: string } | { error: string } {
  const dia = String(datos.get('dia') ?? '')
  const hora = String(datos.get('hora') ?? '')
  if (!dia && !hora) return { valor: '' }
  if (!dia || !hora) return { error: 'Para programarla hacen falta el día y la hora.' }
  return { valor: `${dia}T${hora}` }
}

export function FormularioDeCampana({ id, valores: v, segmentos, sucursales }: { id?: string; valores: ValoresDeCampana; segmentos: Opcion[]; sucursales: Opcion[] }) {
  const guardar: Accion = async (_, datos) => {
    'use server'
    const fecha = fechaDelFormulario(datos)
    if ('error' in fecha) return fecha
    datos.set('programadaEn', fecha.valor)
    datos.set('canales', JSON.stringify(String(datos.get('canales') ?? '').split(',').filter(Boolean)))
    if (!datos.get('sucursalId')) datos.set('radioKm', '')
    if (id) datos.set('campanaId', id)
    return (id ? actualizarCampanaAction : crearCampanaAction)({}, datos)
  }
  const volver = id ? envio(id) : RUTA_CAMPANAS
  return (
    <div className="emp-pantalla">
      <Cabecera titulo={id ? v.nombre : 'Crear campaña'} volver={volver} />
      <FormAccion accion={guardar} exito={id ? 'Campaña guardada.' : 'Campaña creada. Está en borrador: todavía no se ha enviado.'} volver={volver} boton="Guardar" cancelar="Cancelar" className="emp-form-suelto emp-form-ancho">
        <div className="emp-cols" data-dos>
          <Tarjeta id="camp-quien" titulo="A quién">
            <div className="emp-dos">
              <label className="emp-fl">
                Segmento guardado
                <SelectNativo name="segmentoId" defaultValue={v.segmentoId}>
                  <option value="">No usar</option>
                  {segmentos.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nombre}
                    </option>
                  ))}
                </SelectNativo>
              </label>
              <label className="emp-fl">
                O radio alrededor de una sucursal
                <SelectNativo name="sucursalId" defaultValue={v.sucursalId}>
                  <option value="">No usar</option>
                  {sucursales.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nombre}
                    </option>
                  ))}
                </SelectNativo>
              </label>
            </div>
            <Campo etiqueta="Radio (km)" nombre="radioKm" type="number" inputMode="numeric" min={RADIO_MIN_KM} max={RADIO_MAX_KM} defaultValue={v.radioKm ?? ''} />
          </Tarjeta>
          <Tarjeta id="camp-mensaje" titulo="Mensaje">
            <Campo etiqueta="Título" nombre="nombre" required maxLength={120} defaultValue={v.nombre} placeholder="Ej: Bienvenida a clientes de Punta Cana" />
            <label className="emp-fl">
              Mensaje
              <Textarea name="mensaje" rows={3} required maxLength={600} defaultValue={v.mensaje} />
            </label>
            <label className="emp-fl">
              Canales
              <SelectNativo name="canales" defaultValue={v.canales}>
                {CANALES.map(([valor, texto]) => (
                  <option key={valor} value={valor}>
                    {texto}
                  </option>
                ))}
              </SelectNativo>
            </label>
          </Tarjeta>
          <Tarjeta id="camp-cuando" titulo="Programación">
            <CamposDeFecha dia={v.dia} hora={v.hora} />
            <div className="emp-dos">
              <Campo etiqueta="Máximo por día" nombre="maxPorDia" type="number" inputMode="numeric" min={1} required defaultValue={v.maxPorDia} />
              <Campo etiqueta="Máximo por semana" nombre="maxPorSemana" type="number" inputMode="numeric" min={1} required defaultValue={v.maxPorSemana} />
            </div>
            <Campo etiqueta="Prioridad (0 a 10)" nombre="prioridad" type="number" inputMode="numeric" min={0} max={10} defaultValue={v.prioridad} />
          </Tarjeta>
        </div>
      </FormAccion>
    </div>
  )
}

export function CamposDeFecha({ dia, hora, obligatoria }: { dia: string; hora: string; obligatoria?: boolean }) {
  return (
    <div className="emp-dos">
      <label className="emp-fl">
        Programar para
        <Input type="date" name="dia" defaultValue={dia} required={obligatoria} />
      </label>
      <label className="emp-fl">
        Hora
        <Input type="time" name="hora" defaultValue={hora} required={obligatoria} />
      </label>
    </div>
  )
}
