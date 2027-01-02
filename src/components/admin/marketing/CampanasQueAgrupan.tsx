import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { Tabla } from '@/components/ui/tabla'
import { Textarea } from '@/components/ui/textarea'
import { Ir, Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { actualizarCampana, crearCampana, eliminarCampana } from '@/modules/admin/campanaActions'
import type { Grupo } from '@/modules/admin/marketing/campanas'
import { SELLO_DE_CAMPANA } from '@/modules/admin/marketing/nucleo'
import { FormAccion, type Accion } from '../diario/FormAccion'
import { Peligro } from '../diario/pedidos/PedidoNuevo'
import { Cabecera, CampoDia } from '../diario/piezas'
import { Campo } from '../diario/productos/campos'
import { Confirmar } from './piezas'
import { grupo, RUTA_CAMPANAS, RUTA_GRUPOS } from './rutas'

export interface CampanaQueAgrupa {
  id: string
  nombre: string
  descripcion: string | null
  fechaInicio: Date | null
  fechaFin: Date | null
  activo: boolean
}
/** Se guardan como un día, sin hora: se leen igual, en UTC. */
const comoDia = (d: Date | null | undefined) => d?.toISOString().slice(0, 10)

export function FormularioDeGrupo({ c, grupos, puede }: { c?: CampanaQueAgrupa; grupos: Grupo[] | null; puede: { crear: boolean; editar: boolean; eliminar: boolean } }) {
  const id = c?.id
  const guardar: Accion = async (_, datos) => {
    'use server'
    if (!id) return crearCampana({}, datos)
    datos.set('id', id)
    datos.set('activo', String(datos.get('activo') === 'on'))
    return actualizarCampana({}, datos)
  }
  return (
    <div className="emp-pantalla">
      <Cabecera titulo={c ? c.nombre : 'Campaña que agrupa promociones'} volver={c ? RUTA_GRUPOS : RUTA_CAMPANAS} />
      {(c ? puede.editar : puede.crear) ? (
        <FormAccion accion={guardar} exito={c ? 'Campaña guardada.' : 'Campaña creada. Elígela al editar una promoción o una publicación para agruparla.'} volver={RUTA_GRUPOS} boton={c ? 'Guardar cambios' : 'Crear campaña'} className="emp-form-suelto">
          <Tarjeta id="grupo-datos" titulo="La campaña">
            <Campo etiqueta="Nombre de la campaña" nombre="nombre" required defaultValue={c?.nombre} placeholder="Ej: Black Friday 2026" />
            <label className="emp-fl">
              Objetivo de la campaña
              <Textarea name="descripcion" rows={3} defaultValue={c?.descripcion ?? ''} />
            </label>
            <div className="emp-dos">
              <CampoDia nombre="fechaInicio" etiqueta="Desde" valor={comoDia(c?.fechaInicio)} />
              <CampoDia nombre="fechaFin" etiqueta="Hasta" valor={comoDia(c?.fechaFin)} />
            </div>
            {c ? (
              <label className="emp-li emp-interruptor">
                <span>Campaña activa</span>
                <Switch name="activo" defaultChecked={c.activo} />
              </label>
            ) : null}
          </Tarjeta>
        </FormAccion>
      ) : null}
      {grupos?.length ? (
        <Tarjeta id="grupos" titulo="Tus campañas">
          <Tabla
            caption="Tus campañas"
            claveDe={(g) => g.id}
            filas={grupos}
            columnas={[
              { clave: 'campana', encabezado: 'Campaña', celda: (g) => g.nombre },
              { clave: 'promociones', encabezado: 'Promociones', alineacion: 'derecha', celda: (g) => g._count.promociones },
              { clave: 'publicaciones', encabezado: 'Publicaciones', alineacion: 'derecha', celda: (g) => g._count.posts },
              {
                clave: 'estado',
                encabezado: 'Estado',
                celda: (g) => {
                  const s = SELLO_DE_CAMPANA[g.activo ? 'ACTIVA' : 'PAUSADA']
                  return <Badge variant={s.tono}>{s.texto}</Badge>
                },
              },
              {
                clave: 'acciones',
                encabezado: 'Acciones',
                soloLector: true,
                celda: (g) => (
                  <span className="emp-acciones">
                    {puede.editar ? (
                      <Ir href={grupo(g.id)} etiqueta={`Editar ${g.nombre}`}>
                        Editar
                      </Ir>
                    ) : null}
                    {puede.eliminar ? <Peligro href={grupo(g.id, 'eliminar')}>Eliminar campaña</Peligro> : null}
                  </span>
                ),
              },
            ]}
          />
        </Tarjeta>
      ) : null}
    </div>
  )
}

export function EliminarGrupo({ id, nombre }: { id: string; nombre: string }) {
  const hacer: Accion = async () => {
    'use server'
    const f = new FormData()
    f.set('id', id)
    return eliminarCampana({}, f)
  }
  return <Confirmar titulo={nombre} volver={RUTA_GRUPOS} pregunta="¿Eliminar campaña?" dice="Las promociones no se borran." boton="Sí, eliminar campaña" exito="Campaña eliminada." peligro accion={hacer} />
}

/** Encender o apagar sin abrir el formulario: se guarda todo lo demás tal como está. */
export function CambiarGrupo({ c }: { c: CampanaQueAgrupa }) {
  const { id, nombre, descripcion, activo } = c
  const [desde, hasta] = [comoDia(c.fechaInicio), comoDia(c.fechaFin)]
  const hacer: Accion = async () => {
    'use server'
    const f = new FormData()
    for (const [k, v] of Object.entries({ id, nombre, descripcion: descripcion ?? '', fechaInicio: desde ?? '', fechaFin: hasta ?? '', activo: String(!activo) })) f.set(k, v)
    return actualizarCampana({}, f)
  }
  return (
    <Confirmar
      titulo={nombre}
      volver={RUTA_CAMPANAS}
      pregunta={activo ? '¿Pausar esta campaña?' : '¿Activar esta campaña?'}
      dice={activo ? 'Sus promociones y publicaciones siguen a la vista: esto solo apaga el grupo.' : 'Vuelve a contar como una campaña en marcha.'}
      boton={activo ? 'Sí, pausar' : 'Sí, activar'}
      exito={activo ? 'Campaña en pausa.' : 'Campaña activada.'}
      accion={hacer}
    />
  )
}
