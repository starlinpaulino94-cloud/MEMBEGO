import { Badge } from '@/components/ui/badge'
import { Tabla } from '@/components/ui/tabla'
import { Dato, Ir, Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import type { AutomationPlaybook } from '@/lib/automation'
import type { Paginacion } from '@/lib/paginacion'
import { archivarEstrategia, instalarEstrategia, pausarEstrategia, publicarEstrategia } from '@/modules/admin/estrategiasActions'
import { CATEGORIA_LABELS, CATEGORIAS_ORDEN, COMPLEJIDAD_LABELS } from '@/modules/admin/estrategiasUi'
import type { Instalada } from '@/modules/admin/marketing/automatizaciones'
import { SELLO_DE_AUTOMATIZACION } from '@/modules/admin/marketing/nucleo'
import { Enlace } from '../clientela/piezas'
import type { Accion } from '../diario/FormAccion'
import { Cabecera, CampoOpciones, Filtros, Paginas, SinNada } from '../diario/piezas'
import { Confirmar } from './piezas'
import { plantilla, RUTA_AUTOMATIZACIONES, RUTA_PLANTILLAS } from './rutas'

export type FilaDePlantilla = AutomationPlaybook & { instalada?: Instalada }

export function PlantillasNuevas({ filas, filtros, paginacion }: { filas: FilaDePlantilla[]; filtros: { categoria?: string; complejidad?: string; vista?: string }; paginacion: Paginacion }) {
  const visibles = filas.slice(paginacion.saltar, paginacion.saltar + paginacion.tomar)
  return (
    <div className="emp-pantalla">
      <Cabecera titulo="Plantillas de automatización" volver={RUTA_AUTOMATIZACIONES} />
      <Filtros ruta={RUTA_PLANTILLAS} etiqueta="Filtrar plantillas" hay={Object.values(filtros).some(Boolean)}>
        <CampoOpciones nombre="categoria" etiqueta="Categoría" valor={filtros.categoria} todas="Todas" opciones={CATEGORIAS_ORDEN.map((c) => [c, CATEGORIA_LABELS[c]] as const)} />
        <CampoOpciones nombre="complejidad" etiqueta="Complejidad" valor={filtros.complejidad} todas="Todas" opciones={Object.entries(COMPLEJIDAD_LABELS)} />
        <CampoOpciones nombre="vista" etiqueta="Ver" valor={filtros.vista} todas="Biblioteca" opciones={[['instaladas', 'Instaladas']]} />
      </Filtros>
      <Tarjeta>
        {filas.length === 0 ? (
          <SinNada>{filtros.vista === 'instaladas' ? 'Todavía no has instalado ninguna.' : 'No hay nada con ese filtro.'}</SinNada>
        ) : (
          <Tabla
            caption="Plantillas de automatización"
            claveDe={(p) => p.id}
            filas={visibles}
            columnas={[
              { clave: 'plantilla', encabezado: 'Plantilla', celda: (p) => <Enlace href={plantilla(p.id)}>{p.name}</Enlace> },
              { clave: 'categoria', encabezado: 'Categoría', celda: (p) => CATEGORIA_LABELS[p.category] },
              { clave: 'complejidad', encabezado: 'Complejidad', celda: (p) => COMPLEJIDAD_LABELS[p.complexity] },
              { clave: 'estado', encabezado: 'Estado', celda: (p) => <Estado i={p.instalada} /> },
              {
                clave: 'acciones',
                encabezado: 'Acciones',
                soloLector: true,
                celda: (p) => (
                  <span className="emp-acciones">
                    <Ir href={plantilla(p.id)} etiqueta={`Ver detalle de ${p.name}`}>
                      Ver detalle
                    </Ir>
                    <Ir href={plantilla(p.id, p.instalada ? 'desinstalar' : 'instalar')} etiqueta={`${p.instalada ? 'Desinstalar' : 'Instalar'} ${p.name}`}>
                      {p.instalada ? 'Desinstalar' : 'Instalar'}
                    </Ir>
                  </span>
                ),
              },
            ]}
          />
        )}
      </Tarjeta>
      <Paginas ruta={RUTA_PLANTILLAS} parametros={filtros} paginacion={paginacion} total={filas.length} que="plantillas" />
    </div>
  )
}

function Estado({ i }: { i?: Instalada }) {
  const s = SELLO_DE_AUTOMATIZACION[i?.estado ?? 'DISPONIBLE']!
  return <Badge variant={s.tono}>{s.texto}</Badge>
}

const Puntos = ({ de }: { de: readonly string[] }) => (
  <ul className="emp-puntos">
    {de.map((x) => (
      <li key={x}>{x}</li>
    ))}
  </ul>
)

/** La ficha de una plantilla: todo lo que dice de ella la biblioteca, en las tarjetas de la demo. */
export function FichaDePlantilla({ p, i }: { p: AutomationPlaybook; i?: Instalada }) {
  const pasos: [string, readonly string[]][] = [
    ['Se dispara cuando', p.triggers],
    ['Condiciones', p.conditions],
    ['Espera', p.esperas ?? []],
    ['Qué hace', p.flow],
  ]
  return (
    <div className="emp-pantalla">
      <Cabecera titulo={p.name} texto={p.objective} volver={RUTA_PLANTILLAS}>
        {i ? <Estado i={i} /> : null}
        {i ? (
          <Ir href={plantilla(p.id, i.estado === 'PUBLISHED' ? 'pausar' : 'activar')} variante="default">
            {i.estado === 'PUBLISHED' ? 'Pausar' : i.estado === 'PAUSED' ? 'Reanudar' : 'Activar'}
          </Ir>
        ) : null}
        <Ir href={plantilla(p.id, i ? 'desinstalar' : 'instalar')} variante={i ? 'secondary' : 'default'}>
          {i ? 'Desinstalar' : 'Instalar'}
        </Ir>
      </Cabecera>
      <div className="emp-cols">
        <Tarjeta id="pl-problema" titulo="Problema que resuelve">
          <p>{p.problem}</p>
        </Tarjeta>
        <Tarjeta id="pl-cuando" titulo="Cuándo utilizarla">
          <p>{p.whenToUse}</p>
        </Tarjeta>
        <Tarjeta id="pl-como" titulo="Cómo funciona">
          {pasos.map(([titulo, lista]) =>
            lista.length ? (
              <div key={titulo}>
                <b>{titulo}</b>
                <Puntos de={lista} />
              </div>
            ) : null
          )}
        </Tarjeta>
      </div>
      <div className="emp-cols" data-dos>
        {p.exceptions.length ? (
          <Tarjeta id="pl-excluye" titulo="Casos que se excluyen">
            <Puntos de={p.exceptions} />
          </Tarjeta>
        ) : null}
        <Tarjeta id="pl-integra" titulo="Se integra con">
          <dl className="emp-lineas">
            {(
              [
                ['Motores', p.engines],
                ['Requiere', p.dependencies],
                ['Beneficios compatibles', p.compatibleBenefits],
                ['Promociones compatibles', p.compatiblePromotions],
                ['Métricas que genera', p.kpis.map((k) => k.replaceAll('_', ' '))],
              ] as const
            ).map(([etiqueta, lista]) => (lista.length ? <Dato key={etiqueta} etiqueta={etiqueta}>{lista.join(', ')}</Dato> : null))}
          </dl>
        </Tarjeta>
        {p.editable.length ? (
          <Tarjeta id="pl-editable" titulo="Todo esto es configurable">
            <Puntos de={p.editable} />
          </Tarjeta>
        ) : null}
      </div>
    </div>
  )
}

const PASO = {
  instalar: { pregunta: '¿Instalar esta plantilla?', dice: 'Queda instalada sin activar: no hace nada hasta que la actives.', boton: 'Sí, instalar', exito: 'Plantilla instalada. Actívala cuando quieras.', accion: instalarEstrategia },
  activar: { pregunta: '¿Activar esta automatización?', dice: 'Empieza a trabajar sola en cuanto ocurra lo que la dispara.', boton: 'Sí, activar', exito: 'Automatización activada.', accion: publicarEstrategia },
  pausar: { pregunta: '¿Pausar esta automatización?', dice: 'Deja de actuar. La puedes reanudar cuando quieras.', boton: 'Sí, pausar', exito: 'Automatización en pausa.', accion: pausarEstrategia },
  desinstalar: { pregunta: '¿Desinstalar esta plantilla?', dice: 'Deja de actuar y sale de tus automatizaciones. La puedes volver a instalar.', boton: 'Sí, desinstalar', exito: 'Plantilla desinstalada.', accion: archivarEstrategia },
} as const
export type PasoDePlantilla = keyof typeof PASO
/** Qué se puede hacer según cómo está: instalar lo que ya está instalado, o pausar lo pausado, enseña la ficha. */
export const pasoPosible = (ver: unknown, i?: Instalada): ver is PasoDePlantilla =>
  i ? ver === 'desinstalar' || (ver === 'pausar' && i.estado === 'PUBLISHED') || (ver === 'activar' && i.estado !== 'PUBLISHED') : ver === 'instalar'

export function CambiarPlantilla({ p, i, paso }: { p: AutomationPlaybook; i?: Instalada; paso: PasoDePlantilla }) {
  const { pregunta, dice, boton, exito } = PASO[paso]
  const [playbookId, id] = [p.id, i?.id ?? '']
  const hacer: Accion = async () => {
    'use server'
    if (!Object.hasOwn(PASO, paso)) return { error: 'No se pudo.' }
    const f = new FormData()
    f.set('playbookId', playbookId)
    f.set('id', id)
    return PASO[paso].accion({}, f)
  }
  return <Confirmar titulo={p.name} volver={plantilla(p.id)} pregunta={pregunta} dice={dice} boton={boton} exito={exito} peligro={paso === 'desinstalar'} accion={hacer} />
}
