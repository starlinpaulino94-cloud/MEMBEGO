import { SelectNativo } from '@/components/ui/select-nativo'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { CampanaImagenUpload } from '@/components/invitaciones/CampanaImagenUpload'
import { FORMATOS } from '@/lib/imagen/formatos'
import { actualizarPost, crearPost } from '@/modules/admin/postActions'
import type { Publicacion } from '@/modules/admin/marketing/publicaciones'
import { FormAccion, type Accion } from '../diario/FormAccion'
import { Cabecera } from '../diario/piezas'
import { Campo } from '../diario/productos/campos'
import { publicacion, RUTA_PUBLICACIONES } from './rutas'

export function FormularioDePublicacion({ p, fecha, companyId, campanas }: { p?: Publicacion; fecha?: { dia: string; hora: string }; companyId: string; campanas: { id: string; nombre: string }[] }) {
  const id = p?.id
  const guardar: Accion = async (_, datos) => {
    'use server'
    const [dia, hora] = [String(datos.get('dia') ?? ''), String(datos.get('hora') ?? '')]
    if (datos.get('tipo') === 'EVENTO' && (!dia || !hora)) return { error: 'Un evento necesita su fecha y su hora.' }
    datos.set('fechaEvento', dia && hora ? `${dia}T${hora}` : '')
    if (!id) return crearPost({}, datos)
    datos.set('id', id)
    datos.set('activo', String(datos.get('activo') === 'on'))
    return actualizarPost({}, datos)
  }
  return (
    <div className="emp-pantalla">
      <Cabecera titulo={p ? p.titulo : 'Crear publicación'} volver={id ? publicacion(id) : RUTA_PUBLICACIONES} />
      <FormAccion
        accion={guardar}
        exito={p ? 'Publicación guardada.' : 'Publicada. Ya avisamos a tus seguidores.'}
        volver={id ? publicacion(id) : RUTA_PUBLICACIONES}
        boton={p ? 'Guardar' : 'Publicar'}
        cancelar="Cancelar"
        className="emp-form-suelto emp-form-ancho"
      >
        <div className="emp-cols" data-dos>
          <Tarjeta id="pub-que" titulo="La publicación">
            <div className="emp-dos">
              <Campo etiqueta="Título" nombre="titulo" required defaultValue={p?.titulo} placeholder="Ej: Nuevo horario extendido" />
              <label className="emp-fl">
                Tipo
                <SelectNativo name="tipo" defaultValue={p?.tipo ?? 'NOTICIA'}>
                  <option value="NOTICIA">Noticia o novedad</option>
                  <option value="EVENTO">Evento</option>
                  <option value="BENEFICIO">Beneficio para miembros</option>
                </SelectNativo>
              </label>
            </div>
            <label className="emp-fl">
              Contenido
              <Textarea name="contenido" rows={3} required defaultValue={p?.contenido} placeholder="Detalles para tus seguidores" />
            </label>
          </Tarjeta>
          <Tarjeta id="pub-evento" titulo="El evento">
            <p className="emp-mut">Solo si es un evento.</p>
            <div className="emp-dos">
              <label className="emp-fl">
                Fecha del evento
                <Input type="date" name="dia" defaultValue={fecha?.dia} />
              </label>
              <label className="emp-fl">
                Hora
                <Input type="time" name="hora" defaultValue={fecha?.hora} />
              </label>
            </div>
            <Campo etiqueta="Lugar" nombre="lugar" defaultValue={p?.lugar ?? ''} placeholder="Ej: Sucursal principal" />
          </Tarjeta>
          <Tarjeta id="pub-imagen" titulo="Imagen y campaña">
            <div className="emp-fl" role="group" aria-label="Imagen">
              Imagen
              <CampanaImagenUpload name="imagenUrl" companyId={companyId} campanaId={id ?? null} currentUrl={p?.imagenUrl ?? null} label="Imagen" formato={FORMATOS.fondo} de="publicacion" />
            </div>
            <label className="emp-fl">
              Campaña
              <SelectNativo name="campanaId" defaultValue={p?.campanaId ?? 'none'}>
                <option value="none">Sin campaña</option>
                {campanas.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                  </option>
                ))}
              </SelectNativo>
            </label>
            {p ? (
              <label className="emp-li emp-interruptor">
                <span>Visible en el perfil público</span>
                <Switch name="activo" defaultChecked={p.activo} />
              </label>
            ) : null}
          </Tarjeta>
        </div>
      </FormAccion>
    </div>
  )
}
