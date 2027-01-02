import { Badge } from '@/components/ui/badge'
import { Dato, Ir, Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import type { Paginacion } from '@/lib/paginacion'
import { ejecutarAutomatizaciones } from '@/modules/admin/automatizacionActions'
import type { Sello } from '@/modules/admin/clientela/nucleo'
import { direccion } from '@/modules/admin/diario/nucleo'
import { resultadoDeEjecutar, SELLO_DE_AUTOMATIZACION, type ReglaFija } from '@/modules/admin/marketing/nucleo'
import type { Accion } from '../diario/FormAccion'
import { Avatar, Cabecera, CampoOpciones, CampoTexto, FilaDeLista, Filtros, Opciones, Paginas, SinNada } from '../diario/piezas'
import { Confirmar } from './piezas'
import { plantilla, RUTA_AUTOMATIZACIONES, RUTA_PLANTILLAS } from './rutas'

export interface FilaDeAutomatizacion {
  clave: string
  nombre: string
  detalle: string
  estado: string
  esteMes: number | null
  /** La plantilla de la que sale; sin ella, es una de las tres fijas. */
  plantilla?: string
}
export interface CanalPendiente {
  nombre: string
  detalle: string
  href: string | null
}

const sello = (estado: string): Sello => SELLO_DE_AUTOMATIZACION[estado] ?? { texto: estado, tono: 'secondary' }
const ESTADOS = [
  ['PUBLISHED', 'Activa'],
  ['PAUSED', 'Pausada'],
  ['DISPONIBLE', 'Disponible'],
] as const
const PASO: Record<string, { boton: string; ver: string }> = { PUBLISHED: { boton: 'Pausar', ver: 'pausar' }, PAUSED: { boton: 'Reanudar', ver: 'activar' }, DRAFT: { boton: 'Activar', ver: 'activar' }, DISPONIBLE: { boton: 'Instalar', ver: 'instalar' } }

export function AutomatizacionesNuevas({ filas, filtros, paginacion, pendientes }: { filas: FilaDeAutomatizacion[]; filtros: { q?: string; estado?: string }; paginacion: Paginacion; pendientes: CanalPendiente[] }) {
  return (
    <div className="emp-pantalla">
      <Cabecera titulo="Automatizaciones" texto="Trabajan solas. Enciende las que necesites.">
        <Ir href={RUTA_PLANTILLAS}>Plantillas</Ir>
        <Ir href={direccion(RUTA_AUTOMATIZACIONES, { ver: 'ejecutar' })}>Ejecutar ahora</Ir>
      </Cabecera>
      <Filtros ruta={RUTA_AUTOMATIZACIONES} etiqueta="Buscar automatizaciones" hay={Boolean(filtros.q || filtros.estado)}>
        <CampoTexto nombre="q" etiqueta="Buscar" valor={filtros.q} pista="Nombre" />
        <CampoOpciones nombre="estado" etiqueta="Estado" valor={filtros.estado} todas="Todos" opciones={ESTADOS} />
      </Filtros>
      <Tarjeta>
        <Opciones etiqueta="Automatizaciones por estado" opciones={[['', 'Todo'] as const, ...ESTADOS].map(([estado, texto]) => ({ texto, href: direccion(RUTA_AUTOMATIZACIONES, { ...filtros, estado }), activa: (filtros.estado ?? '') === estado }))} />
        {filas.length === 0 ? (
          <SinNada>No hay nada con ese filtro.</SinNada>
        ) : (
          <ul>
            {filas.slice(paginacion.saltar, paginacion.saltar + paginacion.tomar).map((f) => {
              const paso = f.plantilla ? PASO[f.estado] : null
              return (
                <FilaDeLista
                  key={f.clave}
                  delante={<Avatar nombre={f.nombre} />}
                  titulo={f.nombre}
                  href={f.plantilla ? plantilla(f.plantilla) : direccion(RUTA_AUTOMATIZACIONES, { regla: f.clave })}
                  detalle={f.detalle}
                  dato={f.esteMes == null ? null : `${f.esteMes.toLocaleString('en-US')} este mes`}
                  sello={sello(f.estado)}
                  acciones={
                    paso ? (
                      <Ir href={plantilla(f.plantilla!, paso.ver)} etiqueta={`${paso.boton} ${f.nombre}`}>
                        {paso.boton}
                      </Ir>
                    ) : null
                  }
                />
              )
            })}
          </ul>
        )}
      </Tarjeta>
      <Paginas ruta={RUTA_AUTOMATIZACIONES} parametros={filtros} paginacion={paginacion} total={filas.length} que="automatizaciones" />
      {pendientes.length ? (
        <Tarjeta id="auto-canales" titulo={pendientes.length === 1 ? 'Hay un canal que no está enviando' : `Hay ${pendientes.length} canales que no están enviando`}>
          <ul>
            {pendientes.map((c) => (
              <FilaDeLista
                key={c.nombre}
                titulo={c.nombre}
                detalle={c.detalle}
                sello={{ texto: 'Pendiente', tono: 'warning' }}
                acciones={
                  c.href ? (
                    <Ir href={c.href} etiqueta={`Conectar ${c.nombre}`}>
                      Conectar
                    </Ir>
                  ) : null
                }
              />
            ))}
          </ul>
        </Tarjeta>
      ) : null}
    </div>
  )
}

export function FichaDeRegla({ r, actividad, cuando }: { r: ReglaFija; actividad: { esteMes: number; ultima: Date | null } | null; cuando: (d: Date) => string }) {
  return (
    <div className="emp-pantalla">
      <Cabecera titulo={r.nombre} volver={RUTA_AUTOMATIZACIONES}>
        <Badge variant="success">Activa</Badge>
      </Cabecera>
      <Tarjeta id="regla-como" titulo="Cómo funciona">
        <dl className="emp-lineas">
          <Dato etiqueta="Cuándo">{r.cuando}</Dato>
          <Dato etiqueta="Qué hace">{r.hace}</Dato>
          <Dato etiqueta="Canal">{r.canal}</Dato>
          {actividad ? <Dato etiqueta="Este mes">{actividad.esteMes.toLocaleString('en-US')}</Dato> : null}
          {actividad ? <Dato etiqueta="Última vez">{actividad.ultima ? cuando(actividad.ultima) : 'todavía no'}</Dato> : null}
        </dl>
        <div className="emp-acciones">
          <Ir href={direccion(RUTA_AUTOMATIZACIONES, { ver: 'ejecutar' })}>Ejecutar ahora</Ir>
        </div>
      </Tarjeta>
    </div>
  )
}

const ejecutar: Accion = async () => {
  'use server'
  const r = await ejecutarAutomatizaciones({}, new FormData())
  return { success: r.success, error: r.error, mensaje: r.resultado ? resultadoDeEjecutar(r.resultado) : undefined }
}

export const EjecutarAhora = () => (
  <Confirmar
    titulo="Automatizaciones"
    volver={RUTA_AUTOMATIZACIONES}
    pregunta="¿Ejecutar ahora?"
    dice="Corren solas todos los días. Esto adelanta los avisos que tocan hoy: cumpleaños, membresías por vencer y clientes inactivos. A nadie le llega dos veces."
    boton="Sí, ejecutar ahora"
    exito="Listo."
    accion={ejecutar}
  />
)
