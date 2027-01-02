import { Ir, Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { personas, type Sello } from '@/modules/admin/clientela/nucleo'
import { direccion } from '@/modules/admin/diario/nucleo'
import { activarSegmentoAction, archivarSegmentoAction, eliminarSegmentoAction } from '@/modules/geo/segmentacion/actions'
import type { SegmentoServicio } from '@/modules/geo/segmentacion/segmentos'
import { FormAccion, type Accion } from '../diario/FormAccion'
import { Avatar, Cabecera, CampoOpciones, CampoTexto, FilaDeLista, Filtros, SinNada } from '../diario/piezas'

export const RUTA_SEGMENTOS = '/admin/audiencia/segmentos'
export type FilaDeSegmento = Awaited<ReturnType<typeof SegmentoServicio.listar>>[number]
export type Segmento = NonNullable<Awaited<ReturnType<typeof SegmentoServicio.obtener>>>

export const SELLO: Record<Segmento['estado'], Sello> = { ACTIVO: { texto: 'Activa', tono: 'success' }, BORRADOR: { texto: 'Borrador', tono: 'warning' }, ARCHIVADO: { texto: 'Archivada', tono: 'secondary' } }
const ESTADOS = Object.entries(SELLO).map(([v, s]) => [v, s.texto] as const)
export const ficha = (id: string, ver?: string) => direccion(`${RUTA_SEGMENTOS}/${id}/editar`, { ver })

/** Lo que se puede hacer con cada uno, según cómo está. */
export const PASO = {
  archivar: { boton: 'Archivar', pregunta: '¿Archivar este segmento?', dice: 'Deja de aparecer al preparar campañas. Lo puedes recuperar cuando quieras.', exito: 'Segmento archivado.', accion: archivarSegmentoAction },
  recuperar: { boton: 'Recuperar', pregunta: '¿Recuperar este segmento?', dice: 'Vuelve a quedar activo.', exito: 'Segmento recuperado.', accion: activarSegmentoAction },
  activar: { boton: 'Activar', pregunta: '¿Activar este segmento?', dice: 'Deja de ser un borrador.', exito: 'Segmento activado.', accion: activarSegmentoAction },
  eliminar: { boton: 'Eliminar', pregunta: '¿Eliminar este segmento?', dice: 'Se borran sus condiciones y no se puede deshacer. No se borra a ningún cliente.', exito: 'Segmento eliminado.', accion: eliminarSegmentoAction },
} as const
export type PasoDelSegmento = keyof typeof PASO
export const esPasoDelSegmento = (v: unknown): v is PasoDelSegmento => typeof v === 'string' && Object.hasOwn(PASO, v)
export const pasoDe = (estado: Segmento['estado']): PasoDelSegmento => (estado === 'ARCHIVADO' ? 'recuperar' : 'archivar')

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
                  delante={<Avatar nombre={s.nombre} />}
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
