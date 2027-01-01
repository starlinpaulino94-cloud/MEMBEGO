import { Badge } from '@/components/ui/badge'
import { Dato, Ir, Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { personas } from '@/modules/admin/clientela/nucleo'
import { Cabecera } from '../diario/piezas'
import { EditorDeSegmento, type OpcionesDeSegmento } from './EditorDeSegmento'
import { Peligro } from '../diario/pedidos/PedidoNuevo'
import { ficha, PASO, pasoDe, RUTA_SEGMENTOS, SELLO, type Segmento } from './Segmentos'

export function CrearSegmento({ opciones }: { opciones: OpcionesDeSegmento }) {
  return (
    <div className="emp-pantalla">
      <Cabecera titulo="Crear segmento" volver={RUTA_SEGMENTOS} />
      <EditorDeSegmento opciones={opciones} volver={RUTA_SEGMENTOS} />
    </div>
  )
}

export function FichaDeSegmento({ s, opciones, cuando }: { s: Segmento; opciones: OpcionesDeSegmento; cuando: (d: Date) => string }) {
  const sello = SELLO[s.estado]
  const paso = pasoDe(s.estado)
  return (
    <div className="emp-pantalla">
      <Cabecera titulo={s.nombre} volver={RUTA_SEGMENTOS}>
        <Badge variant={sello.tono}>{sello.texto}</Badge>
      </Cabecera>
      <div className="emp-cols">
        <Tarjeta id="seg-datos" titulo="Datos">
          {s.descripcion ? <p>{s.descripcion}</p> : null}
          <dl className="emp-lineas">
            <Dato etiqueta="Elegibles">{s.ultimaAudienciaEstimada == null ? 'Sin calcular' : personas(s.ultimaAudienciaEstimada)}</Dato>
            <Dato etiqueta="Calculado">{s.ultimaEvaluacionAt ? cuando(s.ultimaEvaluacionAt) : 'Todavía no'}</Dato>
          </dl>
        </Tarjeta>
        <Tarjeta id="seg-acciones" titulo="Acciones">
          <div className="emp-acciones">
            {s.estado === 'BORRADOR' ? (
              <Ir href={ficha(s.id, 'activar')} variante="default">
                Activar
              </Ir>
            ) : null}
            <Ir href={ficha(s.id, paso)} variante={s.estado === 'BORRADOR' ? 'secondary' : 'default'}>
              {PASO[paso].boton}
            </Ir>
            <Ir href="/admin/audiencia/campanas/nueva">Usar en una campaña</Ir>
            <Peligro href={ficha(s.id, 'eliminar')}>Eliminar</Peligro>
          </div>
        </Tarjeta>
      </div>
      <EditorDeSegmento key={s.id} id={s.id} nombre={s.nombre} descripcion={s.descripcion ?? ''} raiz={s.raiz} opciones={opciones} volver={RUTA_SEGMENTOS} />
    </div>
  )
}
