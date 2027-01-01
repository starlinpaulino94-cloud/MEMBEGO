import { Badge } from '@/components/ui/badge'
import { Dato, Ir, Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { personas, type Sello } from '@/modules/admin/clientela/nucleo'
import { direccion } from '@/modules/admin/diario/nucleo'
import { activarSegmentoAction, archivarSegmentoAction, eliminarSegmentoAction } from '@/modules/geo/segmentacion/actions'
import type { SegmentoServicio } from '@/modules/geo/segmentacion/segmentos'
import { FormAccion, type Accion } from '../diario/FormAccion'
import { Cabecera, CampoOpciones, CampoTexto, FilaDeLista, Filtros, SinNada } from '../diario/piezas'
import { EditorDeSegmento, type OpcionesDeSegmento } from './EditorDeSegmento'

export const RUTA_SEGMENTOS = '/admin/audiencia/segmentos'
export type FilaDeSegmento = Awaited<ReturnType<typeof SegmentoServicio.listar>>[number]
type Segmento = NonNullable<Awaited<ReturnType<typeof SegmentoServicio.obtener>>>

const SELLO: Record<Segmento['estado'], Sello> = { ACTIVO: { texto: 'Activa', tono: 'success' }, BORRADOR: { texto: 'Borrador', tono: 'warning' }, ARCHIVADO: { texto: 'Archivada', tono: 'secondary' } }
const ESTADOS = Object.entries(SELLO).map(([v, s]) => [v, s.texto] as const)
const ficha = (id: string, ver?: string) => direccion(`${RUTA_SEGMENTOS}/${id}/editar`, { ver })

/** Lo que se puede hacer con cada uno, según cómo está. */
const PASO = {
  archivar: { boton: 'Archivar', pregunta: '¿Archivar este segmento?', dice: 'Deja de aparecer al preparar campañas. Lo puedes recuperar cuando quieras.', exito: 'Segmento archivado.', accion: archivarSegmentoAction },
  recuperar: { boton: 'Recuperar', pregunta: '¿Recuperar este segmento?', dice: 'Vuelve a quedar activo.', exito: 'Segmento recuperado.', accion: activarSegmentoAction },
  activar: { boton: 'Activar', pregunta: '¿Activar este segmento?', dice: 'Deja de ser un borrador.', exito: 'Segmento activado.', accion: activarSegmentoAction },
  eliminar: { boton: 'Eliminar', pregunta: '¿Eliminar este segmento?', dice: 'Se borran sus condiciones y no se puede deshacer. No se borra a ningún cliente.', exito: 'Segmento eliminado.', accion: eliminarSegmentoAction },
} as const
export type PasoDelSegmento = keyof typeof PASO
export const esPasoDelSegmento = (v: unknown): v is PasoDelSegmento => typeof v === 'string' && Object.hasOwn(PASO, v)
const pasoDe = (estado: Segmento['estado']): PasoDelSegmento => (estado === 'ARCHIVADO' ? 'recuperar' : 'archivar')

export function SegmentosNuevos({ segmentos, filtros }: { segmentos: FilaDeSegmento[] | null; filtros: { q?: string; estado?: string } }) {
  const hay = Boolean(filtros.q || filtros.estado)
  return (
    <div className="emp-pantalla">
      <Cabecera titulo="Segmentos" texto="Grupos de clientes que se actualizan solos.">
        <Ir href={`${RUTA_SEGMENTOS}/nueva`} variante="default">
          Crear segmento
        </Ir>
      </Cabecera>
      <Filtros ruta={RUTA_SEGMENTOS} etiqueta="Buscar segmentos" hay={hay}>
        <CampoTexto nombre="q" etiqueta="Buscar" valor={filtros.q} pista="Nombre" />
        <CampoOpciones nombre="estado" etiqueta="Estado" valor={filtros.estado} todas="Todos" opciones={ESTADOS} />
      </Filtros>
      <Tarjeta>
        {!segmentos ? (
          <SinNada>No se pudieron cargar los segmentos. Intenta de nuevo en un momento.</SinNada>
        ) : segmentos.length === 0 ? (
          <SinNada>{hay ? 'No hay nada con ese filtro.' : 'Todavía no has creado segmentos.'}</SinNada>
        ) : (
          <ul>
            {segmentos.map((s) => {
              const paso = pasoDe(s.estado)
              return (
                <FilaDeLista
                  key={s.id}
                  titulo={s.nombre}
                  href={ficha(s.id)}
                  detalle={s.descripcion}
                  dato={s.ultimaAudienciaEstimada == null ? null : personas(s.ultimaAudienciaEstimada)}
                  sello={SELLO[s.estado]}
                  acciones={
                    <Ir href={ficha(s.id, paso)} etiqueta={`${PASO[paso].boton} ${s.nombre}`}>
                      {PASO[paso].boton}
                    </Ir>
                  }
                />
              )
            })}
          </ul>
        )}
      </Tarjeta>
    </div>
  )
}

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
      <Tarjeta id="seg-datos" titulo="Datos">
        <dl className="emp-lineas">
          <Dato etiqueta="Elegibles">{s.ultimaAudienciaEstimada == null ? 'Sin calcular' : personas(s.ultimaAudienciaEstimada)}</Dato>
          <Dato etiqueta="Calculado">{s.ultimaEvaluacionAt ? cuando(s.ultimaEvaluacionAt) : 'Todavía no'}</Dato>
        </dl>
        <div className="emp-acciones">
          <Ir href="/admin/audiencia/campanas/nueva">Usar en una campaña</Ir>
          {s.estado === 'BORRADOR' ? <Ir href={ficha(s.id, 'activar')}>Activar</Ir> : null}
          <Ir href={ficha(s.id, paso)}>{PASO[paso].boton}</Ir>
          <Ir href={ficha(s.id, 'eliminar')}>Eliminar</Ir>
        </div>
      </Tarjeta>
      <EditorDeSegmento key={s.id} id={s.id} nombre={s.nombre} descripcion={s.descripcion ?? ''} raiz={s.raiz} opciones={opciones} volver={RUTA_SEGMENTOS} />
    </div>
  )
}

export function CambiarSegmento({ s, paso }: { s: Segmento; paso: PasoDelSegmento }) {
  const p = PASO[paso]
  const id = s.id
  const hacer: Accion = async () => {
    'use server'
    if (!esPasoDelSegmento(paso)) return { error: 'No se pudo.' }
    const f = new FormData()
    f.set('segmentoId', id)
    return PASO[paso].accion({}, f)
  }
  return (
    <div className="emp-pantalla">
      <Cabecera titulo={s.nombre} volver={ficha(id)} />
      <FormAccion accion={hacer} exito={p.exito} volver={RUTA_SEGMENTOS} boton={`Sí, ${p.boton.toLowerCase()}`} cancelar="No, volver" peligro={paso === 'eliminar'}>
        <h2>{p.pregunta}</h2>
        <p>{p.dice}</p>
      </FormAccion>
    </div>
  )
}
