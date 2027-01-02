'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SelectNativo } from '@/components/ui/select-nativo'
import { Textarea } from '@/components/ui/textarea'
import type { Estimacion } from '@/modules/geo/segmentacion/estimador'
import { actualizarSegmentoAction, crearSegmentoAction, estimarAudienciaAction, estimarSegmentoAction } from '@/modules/geo/segmentacion/actions'
import { CAMPOS_SEGMENTACION, campoDef, ETIQUETA_MEMBRESIA, etiquetaOperador, VALORES_MEMBRESIA, type CampoDefinicion } from '@/modules/geo/segmentacion/campos'
import type { CondicionDto, GrupoDto, SegmentoRaiz } from '@/modules/geo/segmentacion/arbol'
import { FormAccion, type Accion } from '../diario/FormAccion'

interface Opcion {
  id: string
  label: string
}
export interface OpcionesDeSegmento {
  ciudades: Opcion[]
  sectores: Opcion[]
  tiposVehiculo: Opcion[]
  sucursales: Opcion[]
}
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const COMBINAR = [
  ['AND', 'Y (todas)'],
  ['OR', 'O (al menos una)'],
  ['NOT', 'NO (ninguna)'],
] as const
const PROFUNDIDAD = 4

const deFabrica = (def: CampoDefinicion): CondicionDto => {
  const valor = { bool: true, radio: { sucursalId: '', km: 3 }, numero: 30, mes: 1 }[def.tipo as 'bool'] ?? ''
  return { campo: def.campo, operador: def.operadores[0], valor }
}
const nueva = () => deFabrica(CAMPOS_SEGMENTACION[0])
const enLista = (op: string) => op === 'in' || op === 'not_in'

/** El segmento: cómo se llama, sus condiciones y a cuánta gente llega. Contar no guarda nada. */
export function EditorDeSegmento({ id, nombre = '', descripcion = '', raiz: inicial, opciones, volver }: { id?: string; nombre?: string; descripcion?: string; raiz?: SegmentoRaiz; opciones: OpcionesDeSegmento; volver: string }) {
  const [raiz, setRaiz] = useState<SegmentoRaiz>(inicial ?? { operador: 'AND', condiciones: [nueva()], grupos: [] })
  const [conteo, setConteo] = useState<{ error?: string; estimacion?: Estimacion }>({})
  const [contando, setContando] = useState(false)
  /** Sin cambios a medias se cuenta el guardado, y la cifra queda en su ficha. */
  const [tocado, setTocado] = useState(false)

  const guardar: Accion = async (_, datos) => {
    datos.set('raiz', JSON.stringify(raiz))
    if (id) datos.set('segmentoId', id)
    const r = await (id ? actualizarSegmentoAction : crearSegmentoAction)({}, datos)
    if (!r.error) setTocado(false)
    return r
  }
  async function contar() {
    setContando(true)
    const datos = new FormData()
    datos.set('raiz', JSON.stringify(raiz))
    const guardado = id && !tocado
    if (guardado) datos.set('segmentoId', id)
    const r = await (guardado ? estimarSegmentoAction : estimarAudienciaAction)({}, datos).catch(() => ({ error: 'No se pudo contar. Intenta de nuevo en un momento.' }))
    setConteo(r)
    setContando(false)
  }
  const cambiar = (r: SegmentoRaiz) => {
    setRaiz(r)
    setTocado(true)
    setConteo({})
  }
  const e = conteo.estimacion
  return (
    <FormAccion accion={guardar} exito={id ? 'Segmento guardado.' : 'Segmento creado.'} volver={id ? undefined : volver} cancelar="Cancelar" boton={id ? 'Guardar cambios' : 'Crear segmento'} className="emp-form-suelto emp-form-ancho">
      <div className="emp-cols">
        <section className="emp-k emp-form" aria-labelledby="seg-que">
          <h2 id="seg-que">El segmento</h2>
          <label className="emp-fl">
            Nombre del segmento
            <Input name="nombre" required maxLength={80} placeholder="Ej: Clientes de Punta Cana" defaultValue={nombre} autoComplete="off" />
          </label>
          <label className="emp-fl">
            Para qué se usa este segmento
            <Textarea name="descripcion" maxLength={300} rows={2} defaultValue={descripcion} />
          </label>
        </section>
        <section className="emp-k emp-form" aria-labelledby="seg-cond">
          <h2 id="seg-cond">Condiciones</h2>
          <Grupo grupo={raiz} nivel={0} opciones={opciones} alCambiar={cambiar} />
        </section>
      </div>
      <section className="emp-k emp-form" aria-labelledby="seg-cuantos">
        <h2 id="seg-cuantos">Audiencia estimada</h2>
        <div aria-live="polite">
          {conteo.error ? <p className="emp-aviso" data-tono="mal">{conteo.error}</p> : null}
          {e ? (
            <>
              <dl className="emp-lineas">
                <div className="emp-dato">
                  <dt>Clientes elegibles</dt>
                  <dd>{e.totalElegibles.toLocaleString('en-US')}</dd>
                </div>
                <div className="emp-dato">
                  <dt>Sin permiso para recibir mensajes</dt>
                  <dd>{e.sinConsentimiento.toLocaleString('en-US')}</dd>
                </div>
              </dl>
              {e.porCiudad.length > 0 ? <PorCiudad datos={e.porCiudad} ciudades={opciones.ciudades} /> : null}
              {e.bajoUmbral ? <p className="emp-aviso">Son muy pocas personas: con esta audiencia no se puede enviar una campaña.</p> : null}
            </>
          ) : null}
        </div>
        <Button type="button" variant="secondary" onClick={contar} loading={contando}>
          Estimar audiencia
        </Button>
      </section>
    </FormAccion>
  )
}

function PorCiudad({ datos, ciudades }: { datos: Estimacion['porCiudad']; ciudades: Opcion[] }) {
  const mayor = datos[0]?.count || 1
  const nombre = (id: string) => ciudades.find((c) => c.id === id)?.label ?? 'Otra ciudad'
  return (
    <>
      <h3>Por ciudad</h3>
      <div className="emp-tramos" aria-hidden>
        {datos.map((c) => (
          <div key={c.cityId}>
            <span>
              {nombre(c.cityId)} <b>{c.count}</b>
            </span>
            <i style={{ '--parte': `${Math.round((c.count / mayor) * 100)}%` } as React.CSSProperties} />
          </div>
        ))}
      </div>
      <details className="emp-datos">
        <summary>Ver los datos</summary>
        <dl>
          {datos.map((c) => (
            <div key={c.cityId} className="emp-dato">
              <dt>{nombre(c.cityId)}</dt>
              <dd>{c.count}</dd>
            </div>
          ))}
        </dl>
      </details>
    </>
  )
}

const cambiarEn = <T,>(lista: T[], i: number, v: T | null) => (v === null ? lista.filter((_, j) => j !== i) : lista.map((x, j) => (j === i ? v : x)))

function Grupo<G extends SegmentoRaiz | GrupoDto>({ grupo, nivel, opciones, alCambiar, alQuitar }: { grupo: G; nivel: number; opciones: OpcionesDeSegmento; alCambiar: (g: G) => void; alQuitar?: () => void }) {
  const condiciones = grupo.condiciones ?? []
  const grupos = grupo.grupos ?? []
  return (
    <div className={nivel > 0 ? 'emp-grupo' : 'emp-form'} role="group" aria-label={nivel > 0 ? 'Grupo de condiciones' : undefined}>
      <label className="emp-fl">
        Cómo se combinan las condiciones
        <SelectNativo value={grupo.operador} onChange={(e) => alCambiar({ ...grupo, operador: e.target.value as G['operador'] })}>
          {COMBINAR.map(([v, t]) => (
            <option key={v} value={v}>
              {t}
            </option>
          ))}
        </SelectNativo>
      </label>
      {condiciones.map((c, i) => (
        <Condicion key={i} c={c} numero={i + 1} opciones={opciones} alCambiar={(x) => alCambiar({ ...grupo, condiciones: cambiarEn(condiciones, i, x) })} />
      ))}
      {grupos.map((g, i) => (
        <Grupo key={i} grupo={g} nivel={nivel + 1} opciones={opciones} alCambiar={(x) => alCambiar({ ...grupo, grupos: cambiarEn(grupos, i, x) })} alQuitar={() => alCambiar({ ...grupo, grupos: cambiarEn(grupos, i, null) })} />
      ))}
      <div className="emp-acciones">
        <Button type="button" variant="secondary" onClick={() => alCambiar({ ...grupo, condiciones: [...condiciones, nueva()] })}>
          Agregar condición
        </Button>
        {nivel < PROFUNDIDAD ? (
          <Button type="button" variant="secondary" onClick={() => alCambiar({ ...grupo, grupos: [...grupos, { operador: 'OR', condiciones: [nueva()], grupos: [] }] })}>
            Agregar grupo
          </Button>
        ) : null}
        {alQuitar ? (
          <Button type="button" variant="secondary" onClick={alQuitar}>
            Quitar grupo
          </Button>
        ) : null}
      </div>
    </div>
  )
}

function Condicion({ c, numero, opciones, alCambiar }: { c: CondicionDto; numero: number; opciones: OpcionesDeSegmento; alCambiar: (c: CondicionDto | null) => void }) {
  const def = campoDef(c.campo)
  if (!def) return null
  const operar = (operador: string) => {
    const uno = Array.isArray(c.valor) ? (c.valor[0] ?? '') : c.valor
    if (operador === 'es_true' || operador === 'es_falso') return alCambiar({ ...c, operador, valor: operador === 'es_true' } as CondicionDto)
    alCambiar({ ...c, operador, valor: enLista(operador) ? (uno ? [uno] : []) : uno } as CondicionDto)
  }
  return (
    <div className="emp-grupo" role="group" aria-label={`Condición ${numero}`}>
      <div className="emp-dos">
        <label className="emp-fl">
          Campo
          <SelectNativo value={c.campo} onChange={(e) => alCambiar(deFabrica(campoDef(e.target.value)!))}>
            {CAMPOS_SEGMENTACION.map((f) => (
              <option key={f.campo} value={f.campo}>
                {f.etiqueta}
              </option>
            ))}
          </SelectNativo>
        </label>
        <label className="emp-fl">
          Operador
          <SelectNativo value={c.operador} onChange={(e) => operar(e.target.value)}>
            {def.operadores.map((op) => (
              <option key={op} value={op}>
                {etiquetaOperador(op)}
              </option>
            ))}
          </SelectNativo>
        </label>
      </div>
      <Valor def={def} c={c} opciones={opciones} alCambiar={(valor) => alCambiar({ ...c, valor } as CondicionDto)} />
      <div className="emp-acciones">
        <Button type="button" variant="secondary" aria-label={`Quitar la condición ${numero}`} onClick={() => alCambiar(null)}>
          Quitar
        </Button>
      </div>
    </div>
  )
}

function Valor({ def, c, opciones, alCambiar }: { def: CampoDefinicion; c: CondicionDto; opciones: OpcionesDeSegmento; alCambiar: (v: unknown) => void }) {
  // El operador ya dice «es sí» o «es no».
  if (def.tipo === 'bool') return null
  if (def.tipo === 'numero' || def.tipo === 'fecha') {
    const numero = def.tipo === 'numero'
    return (
      <label className="emp-fl">
        {numero ? 'Días' : 'Fecha'}
        <Input type={numero ? 'number' : 'date'} min={numero ? 0 : undefined} required value={String(c.valor ?? '').slice(0, numero ? undefined : 10)} onChange={(e) => alCambiar(numero ? Number(e.target.value) : e.target.value)} />
      </label>
    )
  }
  if (def.tipo === 'radio') {
    const v = (c.valor || { sucursalId: '', km: 3 }) as { sucursalId: string; km: number }
    return (
      <>
        <label className="emp-fl">
          Radio en km
          <Input type="number" inputMode="numeric" min={1} max={200} required value={v.km} onChange={(e) => alCambiar({ ...v, km: Number(e.target.value) })} />
        </label>
        <Lista etiqueta="Sucursal" opciones={opciones.sucursales} valor={v.sucursalId} alCambiar={(sucursalId) => alCambiar({ ...v, sucursalId })} />
      </>
    )
  }
  if (def.tipo === 'mes') return <Lista etiqueta="Mes" opciones={MESES.map((m, i) => ({ id: String(i + 1), label: m }))} valor={String(c.valor ?? 1)} alCambiar={(m) => alCambiar(Number(m))} />
  const posibles =
    def.tipo === 'texto'
      ? VALORES_MEMBRESIA.map((m) => ({ id: m, label: ETIQUETA_MEMBRESIA[m] }))
      : def.catalogo?.tipo === 'city'
        ? opciones.ciudades
        : def.catalogo?.tipo === 'sector'
          ? opciones.sectores
          : opciones.tiposVehiculo
  if (!enLista(c.operador)) return <Lista etiqueta="Valor" opciones={posibles} valor={String(c.valor ?? '')} alCambiar={alCambiar} />
  const elegidos = Array.isArray(c.valor) ? (c.valor as string[]) : []
  return (
    <fieldset className="emp-fl">
      <legend>Valor</legend>
      {posibles.length === 0 ? <small>Todavía no hay opciones.</small> : null}
      {posibles.map((o) => (
        <label key={o.id} className="emp-casilla">
          <input type="checkbox" checked={elegidos.includes(o.id)} onChange={(e) => alCambiar(e.target.checked ? [...elegidos, o.id] : elegidos.filter((x) => x !== o.id))} />
          {o.label}
        </label>
      ))}
    </fieldset>
  )
}

function Lista({ etiqueta, opciones, valor, alCambiar }: { etiqueta: string; opciones: Opcion[]; valor: string; alCambiar: (v: string) => void }) {
  return (
    <label className="emp-fl">
      {etiqueta}
      <SelectNativo required value={valor} onChange={(e) => alCambiar(e.target.value)}>
        <option value="">Elige una opción</option>
        {opciones.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </SelectNativo>
    </label>
  )
}
