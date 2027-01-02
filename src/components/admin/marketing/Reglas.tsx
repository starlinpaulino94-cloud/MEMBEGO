import { Badge } from '@/components/ui/badge'
import { SelectNativo } from '@/components/ui/select-nativo'
import { Switch } from '@/components/ui/switch'
import { Ir, Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { direccion } from '@/modules/admin/diario/nucleo'
import { premioPorCantidadDicho, reglaDicha, selloActiva } from '@/modules/admin/marketing/nucleo'
import type { PremioPorCantidad } from '@/modules/admin/marketing/premios'
import { actualizarReglaRecompensa, eliminarReglaRecompensa } from '@/modules/admin/recompensaActions'
import { actualizarGrowthRuleAction, crearGrowthRuleAction, eliminarGrowthRuleAction, guardarGrowthConfigAction, toggleGrowthRuleAction } from '@/modules/growth/actions'
import { GROWTH_DURACIONES, type GrowthConfigResuelta } from '@/modules/growth/config'
import type { GrowthRuleView } from '@/modules/growth/queries'
import { FormAccion, type Accion } from '../diario/FormAccion'
import { Peligro } from '../diario/pedidos/PedidoNuevo'
import { Avatar, Cabecera, FilaDeLista, Opciones, SinNada } from '../diario/piezas'
import { CamposDeRegla, type ReglaParaEditar } from './CamposDeRegla'
import { Confirmar } from './piezas'
import { premioPorCantidad, regla, RUTA_INVITACIONES, RUTA_PROGRAMA, RUTA_REGLAS, RUTA_RENDIMIENTO, RUTA_RULETA } from './rutas'

const paso = (activa: boolean) => (activa ? (['pausar', 'Pausar'] as const) : (['reanudar', 'Reanudar'] as const))

export function ReglasNuevas({ reglas, porCantidad, estado }: { reglas: GrowthRuleView[]; porCantidad: PremioPorCantidad[]; estado?: string }) {
  const pasa = (r: { activo: boolean }) => !estado || (estado === 'activa') === r.activo
  const [a, b] = [reglas.filter(pasa), porCantidad.filter(pasa)]
  return (
    <div className="emp-pantalla">
      <Cabecera titulo="Reglas de recompensa">
        <Ir href={direccion(RUTA_PROGRAMA, { ver: 'programa' })}>Configuración del programa</Ir>
        <Ir href={`${RUTA_REGLAS}/nueva`} variante="default">
          Crear regla
        </Ir>
      </Cabecera>
      <Tarjeta>
        <Opciones
          etiqueta="Reglas por estado"
          opciones={[
            ['', 'Todo'],
            ['activa', 'Activa'],
            ['pausada', 'Pausada'],
          ].map(([v, texto]) => ({ texto: texto!, href: direccion(RUTA_PROGRAMA, { estado: v }), activa: (estado ?? '') === v }))}
        />
        {a.length === 0 ? (
          <SinNada>{estado ? 'No hay ninguna así.' : 'Todavía no hay reglas. Crea la primera para empezar a premiar.'}</SinNada>
        ) : (
          <ul>
            {a.map((r) => {
              const p = paso(r.activo)
              return (
                <FilaDeLista
                  key={r.id}
                  delante={<Avatar nombre={r.nombre} />}
                  titulo={r.nombre}
                  href={regla(r.id)}
                  detalle={reglaDicha(r)}
                  sello={selloActiva(r.activo)}
                  acciones={
                    <Ir href={regla(r.id, p[0])} etiqueta={`${p[1]} ${r.nombre}`}>
                      {p[1]}
                    </Ir>
                  }
                />
              )
            })}
          </ul>
        )}
      </Tarjeta>
      <Tarjeta id="reglas-cantidad" titulo="Premios por cantidad de referidos" accion={<Ir href={direccion(RUTA_PROGRAMA, { ver: 'agregar' })}>Agregar premio</Ir>}>
        {b.length === 0 ? (
          <SinNada>{estado ? 'No hay ninguno así.' : 'Todavía no hay premios por cantidad.'}</SinNada>
        ) : (
          <ul>
            {b.map((r) => {
              const p = paso(r.activo)
              return (
                <FilaDeLista
                  key={r.id}
                  delante={<Avatar nombre={r.nombre} />}
                  titulo={r.nombre}
                  detalle={premioPorCantidadDicho(r)}
                  sello={selloActiva(r.activo)}
                  acciones={
                    <>
                      <Ir href={premioPorCantidad(r.id, p[0])} etiqueta={`${p[1]} ${r.nombre}`}>
                        {p[1]}
                      </Ir>
                      <Peligro href={premioPorCantidad(r.id, 'eliminar')}>
                        Eliminar<span className="sr-only"> {r.nombre}</span>
                      </Peligro>
                    </>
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

export function FichaDeReglaNueva({ r }: { r: GrowthRuleView }) {
  const s = selloActiva(r.activo)
  const p = paso(r.activo)
  return (
    <div className="emp-pantalla">
      <Cabecera titulo={r.nombre} volver={RUTA_PROGRAMA}>
        <Badge variant={s.tono}>{s.texto}</Badge>
      </Cabecera>
      <div className="emp-cols" data-dos>
        <Tarjeta id="regla-datos" titulo="Datos">
          <p>{reglaDicha(r)}</p>
        </Tarjeta>
        <Tarjeta id="regla-acciones" titulo="Acciones">
          <div className="emp-acciones">
            <Ir href={regla(r.id, p[0])} variante="default">
              {p[1]}
            </Ir>
            <Ir href={regla(r.id, 'editar')}>Editar</Ir>
          </div>
        </Tarjeta>
      </div>
      <Tarjeta>
        <div className="emp-acciones">
          <Ir href={regla(r.id, p[0])} variante="default">
            {r.activo ? 'Desactivar regla' : 'Activar regla'}
          </Ir>
          <Peligro href={regla(r.id, 'eliminar')}>Eliminar regla</Peligro>
        </div>
      </Tarjeta>
    </div>
  )
}

export type PasoDeRegla = 'pausar' | 'reanudar' | 'eliminar'
/** Lo que se puede pedir por la dirección según cómo está: pausar lo pausado enseña la ficha. */
export const pasoDeRegla = (ver: unknown, activa: boolean): PasoDeRegla | null => (ver === 'eliminar' || ver === paso(activa)[0] ? (ver as PasoDeRegla) : null)
const DICE: Record<PasoDeRegla, [string, string, string, string]> = {
  pausar: ['¿Pausar esta regla?', 'Deja de premiar. Lo que ya se entregó no se toca y la puedes reanudar cuando quieras.', 'Sí, pausar', 'Regla en pausa.'],
  reanudar: ['¿Reanudar esta regla?', 'Vuelve a premiar desde ahora.', 'Sí, reanudar', 'Regla activa.'],
  eliminar: ['¿Eliminar regla?', 'Deja de premiar y se borra. Lo que ya se entregó no se toca.', 'Sí, eliminar regla', 'Regla eliminada.'],
}

/** `tipo`: las reglas de siempre o las de «por cantidad», que se guardan aparte. */
export function CambiarRegla({ tipo, id, nombre, paso: p }: { tipo: 'regla' | 'cantidad'; id: string; nombre: string; paso: PasoDeRegla }) {
  const [pregunta, dice, boton, exito] = DICE[p]
  const hacer: Accion = async () => {
    'use server'
    const f = new FormData()
    f.set('id', id)
    if (tipo === 'cantidad') {
      f.set('activo', String(p === 'reanudar'))
      return p === 'eliminar' ? eliminarReglaRecompensa({}, f) : actualizarReglaRecompensa({}, f)
    }
    await (p === 'eliminar' ? eliminarGrowthRuleAction(f) : toggleGrowthRuleAction(f))
    return { ok: true }
  }
  const volver = tipo === 'regla' ? regla(id) : RUTA_PROGRAMA
  return <Confirmar titulo={nombre} volver={volver} despues={p === 'eliminar' ? RUTA_PROGRAMA : undefined} pregunta={pregunta} dice={dice} boton={boton} exito={exito} peligro={p === 'eliminar'} accion={hacer} />
}

export function FormularioDeRegla({ r, promociones, planes }: { r?: ReglaParaEditar & { id: string }; promociones: { id: string; titulo: string }[]; planes: { id: string; nombre: string }[] }) {
  const id = r?.id
  const guardar: Accion = async (_, datos) => {
    'use server'
    if (!id) return crearGrowthRuleAction({}, datos)
    datos.set('id', id)
    return actualizarGrowthRuleAction({}, datos)
  }
  const volver = id ? regla(id) : RUTA_PROGRAMA
  return (
    <div className="emp-pantalla">
      <Cabecera titulo={r ? r.nombre : 'Crear regla'} volver={volver} />
      <FormAccion accion={guardar} exito={r ? 'Regla guardada.' : 'Regla creada.'} boton="Guardar" volver={volver} cancelar="Cancelar" className="emp-form-suelto emp-form-ancho">
        <CamposDeRegla r={r} promociones={promociones} planes={planes} />
      </FormAccion>
    </div>
  )
}

const PREMIA = [
  ['landingActiva', 'Mostrar página antes del registro'],
  ['premiaClic', 'Premiar apertura del enlace'],
  ['premiaRegistro', 'Premiar registro'],
  ['premiaMembresia', 'Premiar membresía'],
  ['premiaCompra', 'Premiar compra'],
  ['premiaRenovacion', 'Premiar renovación'],
] as const

const guardarPrograma: Accion = async (_, datos) => {
  'use server'
  await guardarGrowthConfigAction(datos)
  return { ok: true }
}

export function ProgramaNuevo({ c, puede }: { c: GrowthConfigResuelta; puede: { referidos: boolean; ruleta: boolean } }) {
  return (
    <div className="emp-pantalla">
      <Cabecera titulo="Configuración del programa" volver={RUTA_PROGRAMA} />
      <FormAccion accion={guardarPrograma} exito="Configuración guardada." boton="Guardar configuración" className="emp-form-suelto">
        <Tarjeta>
          <label className="emp-fl">
            Duración por defecto del enlace
            <SelectNativo name="duracionHorasDefault" defaultValue={c.duracionHorasDefault}>
              {GROWTH_DURACIONES.map((d) => (
                <option key={d.horas} value={d.horas}>
                  {d.label}
                </option>
              ))}
            </SelectNativo>
          </label>
          <div>
            {PREMIA.map(([nombre, texto]) => (
              <label key={nombre} className="emp-li emp-interruptor">
                <span>{texto}</span>
                <Switch name={nombre} defaultChecked={c[nombre]} />
              </label>
            ))}
          </div>
        </Tarjeta>
      </FormAccion>
      <Tarjeta id="programa-administrar" titulo="Administrar">
        <div className="emp-acciones">
          <Ir href={RUTA_INVITACIONES} variante="default">
            Campañas de invitación
          </Ir>
          {puede.referidos ? <Ir href={RUTA_RENDIMIENTO}>Referidos</Ir> : null}
          {puede.ruleta ? <Ir href={RUTA_RULETA}>Ruleta de premios</Ir> : null}
        </div>
      </Tarjeta>
    </div>
  )
}
