import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SelectNativo } from '@/components/ui/select-nativo'
import { SelectorColor } from '@/components/ui/selector-color'
import { Switch } from '@/components/ui/switch'
import { Tabla } from '@/components/ui/tabla'
import { Textarea } from '@/components/ui/textarea'
import { paletaDelPlan } from '@/components/admin/PlanCampos'
import { PlanImagenUpload } from '@/components/admin/PlanImagenUpload'
import { Dato, Ir, Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { toQrDataUrl } from '@/lib/qr'
import { guardarBienvenida } from '@/modules/admin/actions'
import { cadaCuanto, mensajeDeVencimiento, miembros, usos } from '@/modules/admin/clientela/nucleo'
import type { getPlanesDelPanel, PlanDelPanel } from '@/modules/admin/clientela/planes'
import { direccion } from '@/modules/admin/diario/nucleo'
import { actualizarPlan, alternarPlanActivo, crearPlan, eliminarPlan } from '@/modules/admin/planActions'
import type { PlanPlantillaCard } from '@/modules/admin/plantillas'
import { NOMBRE_PLAN_MAX, type ValoresPlan } from '@/modules/planes/formulario'
import { COLOR_MARCA_POR_DEFECTO, normalizeCompanyBrandColor } from '@/lib/company-branding'
import { FormAccion, type Accion } from '../diario/FormAccion'
import { Cabecera, CampoOpciones, CampoTexto, Filtros, Opciones, SinNada } from '../diario/piezas'
import { Copiar } from './Copiar'
import { Escribirle, VISTAS, type Formato } from './piezas'

export const RUTA_PLANES = '/admin/planes'
export const RUTA_PLANTILLAS = '/admin/planes/plantillas'
const editar = (id: string) => `${RUTA_PLANES}/${id}/editar`

const incluye = (p: { esIlimitado: boolean; incluye: number }) => (p.esIlimitado ? 'Ilimitados' : usos(p.incluye))

export function PlanesNuevos({
  datos,
  vista,
  empresa,
  bienvenida,
  dinero,
  fecha,
}: Formato & {
  /** `null`: no se pudo leer. */
  datos: Awaited<ReturnType<typeof getPlanesDelPanel>> | null
  vista: string
  empresa: string
  bienvenida: { activa: boolean; tipo: string; valor: number | null } | null
}) {
  const planes = datos?.planes ?? []
  return (
    <div className="emp-pantalla">
      <Cabecera titulo="Membresías">
        <Ir href={RUTA_PLANTILLAS}>Plantillas</Ir>
        <Ir href={direccion(RUTA_PLANES, { ver: 'compartir' })}>Compartir planes</Ir>
        <Ir href={`${RUTA_PLANES}/nuevo`} variante="default">
          Crear plan
        </Ir>
      </Cabecera>
      <Opciones etiqueta="Cómo ver los planes" opciones={VISTAS.map(([v, texto]) => ({ texto, activa: v === vista, href: direccion(RUTA_PLANES, { vista: v }) }))} />
      {!datos ? (
        <SinNada>No se pudieron cargar los planes. Intenta de nuevo en un momento.</SinNada>
      ) : planes.length === 0 ? (
        <SinNada>Crea tu primer plan para tener clientes fijos.</SinNada>
      ) : vista === 'tabla' ? (
        <Tarjeta id="planes-tabla" titulo="Planes de membresía">
          <Tabla
            caption="Planes de membresía"
            claveDe={(p) => p.id}
            filas={planes}
            columnas={[
              { clave: 'plan', encabezado: 'Plan', celda: (p) => p.nombre },
              { clave: 'precio', encabezado: 'Precio', alineacion: 'derecha', celda: (p) => dinero(p.precio) },
              { clave: 'usos', encabezado: 'Usos', celda: (p) => incluye(p) },
              { clave: 'vigencia', encabezado: 'Vigencia', celda: (p) => (p.vigenciaDias === 1 ? '1 día' : `${p.vigenciaDias} días`) },
              { clave: 'estado', encabezado: 'Estado', celda: (p) => <Badge variant={p.activo ? 'success' : 'secondary'}>{p.activo ? 'Activo' : 'Pausado'}</Badge> },
              { clave: 'acciones', encabezado: 'Acciones', soloLector: true, celda: (p) => <BotonesDelPlan p={p} /> },
            ]}
          />
        </Tarjeta>
      ) : (
        <div className="emp-cols">
          {planes.map((p) => (
            <Tarjeta key={p.id} id={`plan-${p.id}`} titulo={p.nombre} accion={p.activo ? undefined : <Badge variant="secondary">Pausado</Badge>}>
              <p>
                <b className="emp-precio">{dinero(p.precio)}</b> {cadaCuanto(p.vigenciaDias)}
              </p>
              <p className="emp-mut">{p.descripcion || p.beneficios.join('. ') || incluye(p)}</p>
              <p className="emp-entre">
                <span>
                  <b>{p.miembros.toLocaleString('en-US')}</b> {miembros(p.miembros)}
                </span>
                <b>
                  {dinero(p.pagan)} {cadaCuanto(p.vigenciaDias)}
                </b>
              </p>
              <div className="emp-acciones">
                <Ir href={editar(p.id)} etiqueta={`Editar ${p.nombre}`}>
                  Editar
                </Ir>
              </div>
            </Tarjeta>
          ))}
        </div>
      )}
      {datos && datos.vencen.length > 0 ? (
        <Tarjeta id="vencen" titulo="Vencen esta semana">
          <ul>
            {datos.vencen.map((m) => {
              const vence = fecha(m.fechaVencimiento!)
              return (
                <li key={m.id} className="emp-li">
                  <span>
                    <b>{m.cliente.nombre}</b>
                    <small>Vence el {vence}</small>
                  </span>
                  <Escribirle persona={m.cliente} texto="Recordarle" asunto="Tu membresía vence pronto" ficha={`/admin/clientes/${m.cliente.id}`} mensaje={mensajeDeVencimiento({ nombre: m.cliente.nombre, empresa, plan: m.plan.nombre, vence })} />
                </li>
              )
            })}
          </ul>
        </Tarjeta>
      ) : null}
      {bienvenida ? (
        <FormAccion accion={guardarBienvenida as Accion} exito="Beneficio guardado." boton="Guardar beneficio" suave className="emp-form-suelto">
          <Tarjeta id="bienvenida" titulo="Beneficio de bienvenida">
            <label className="emp-li emp-interruptor">
              <span>Ofrecer descuento en el primer pago</span>
              <Switch name="activa" defaultChecked={bienvenida.activa} />
            </label>
            <div className="emp-dos">
              <label className="emp-fl">
                Tipo
                <SelectNativo name="tipo" defaultValue={bienvenida.tipo}>
                  <option value="PORCENTAJE">Porcentaje</option>
                  <option value="MONTO">Monto fijo</option>
                </SelectNativo>
              </label>
              <label className="emp-fl">
                Descuento
                <Input name="valor" type="number" inputMode="decimal" min="0" step="0.01" defaultValue={bienvenida.valor ?? ''} autoComplete="off" />
              </label>
            </div>
          </Tarjeta>
        </FormAccion>
      ) : null}
    </div>
  )
}

function BotonesDelPlan({ p }: { p: PlanDelPanel }) {
  const ir = (ver: string) => direccion(RUTA_PLANES, { plan: p.id, ver })
  return (
    <div className="emp-acciones">
      <Ir href={editar(p.id)} etiqueta={`Editar ${p.nombre}`}>
        Editar
      </Ir>
      {p.activo ? (
        <Ir href={ir('pausar')} etiqueta={`Pausar ${p.nombre}`}>
          Pausar
        </Ir>
      ) : (
        <Ir href={ir('reanudar')} etiqueta={`Reanudar ${p.nombre}`}>
          Reanudar
        </Ir>
      )}
      {!p.activo && p.sePuedeEliminar ? (
        <Ir href={ir('eliminar')} etiqueta={`Eliminar ${p.nombre}`}>
          Eliminar plan
        </Ir>
      ) : null}
    </div>
  )
}

const PASOS = {
  pausar: { titulo: '¿Pausar este plan?', texto: 'Se oculta a clientes. Los miembros actuales siguen igual.', exito: 'Plan pausado.', boton: 'Sí, pausar', peligro: false },
  reanudar: { titulo: '¿Reanudar este plan?', texto: 'Vuelve a verse y se puede comprar.', exito: 'Plan reanudado.', boton: 'Sí, reanudar', peligro: false },
  eliminar: { titulo: '¿Eliminar plan?', texto: 'Solo se puede si nadie lo tiene. No se puede deshacer.', exito: 'Plan eliminado.', boton: 'Sí, eliminar', peligro: true },
} as const
export type PasoDelPlan = keyof typeof PASOS
export const esPasoDelPlan = (v: string): v is PasoDelPlan => v in PASOS

export function CambiarPlan({ p, paso }: { p: PlanDelPanel; paso: PasoDelPlan }) {
  const { id } = p
  const t = PASOS[paso]
  const hacer: Accion = async () => {
    'use server'
    const f = new FormData()
    f.set('planId', id)
    return paso === 'eliminar' ? eliminarPlan({}, f) : alternarPlanActivo({}, f)
  }
  const volver = direccion(RUTA_PLANES, { vista: 'tabla' })
  return (
    <div className="emp-pantalla">
      <Cabecera titulo={p.nombre} volver={volver} />
      <FormAccion accion={hacer} exito={t.exito} volver={volver} boton={t.boton} cancelar="No, volver" peligro={t.peligro}>
        <h2>{t.titulo}</h2>
        <p>{t.texto}</p>
      </FormAccion>
    </div>
  )
}

/** «Compartir planes»: el enlace, WhatsApp y el código para imprimir. El QR se dibuja en el servidor: no baja ninguna librería. */
export async function CompartirPlanes({ empresa, url }: { empresa: string; url: string }) {
  const qr = await toQrDataUrl(url, 480).catch(() => null)
  const mensaje = `Conoce los planes de membresía de ${empresa} en MembeGo. ${url}`
  return (
    <div className="emp-pantalla">
      <Cabecera titulo="Compartir planes" volver={RUTA_PLANES} />
      <div className="emp-k emp-form">
        <p className="emp-enlace">{url}</p>
        <Button asChild className="emp-cta">
          <a href={`https://wa.me/?text=${encodeURIComponent(mensaje)}`} target="_blank" rel="noopener noreferrer">
            Enviar por WhatsApp
          </a>
        </Button>
        <Copiar texto={url} grande>
          Copiar enlace
        </Copiar>
        {qr ? (
          <Button asChild variant="secondary" className="emp-cta">
            <a href={qr} download="planes-qr.png">
              Descargar QR
            </a>
          </Button>
        ) : null}
      </div>
    </div>
  )
}

/** Crear y editar: los mismos campos que lee la acción de siempre, repartidos como en la demo. */
export function FormularioDePlan({ planId, valores, companyId, simbolo, plantilla }: { planId?: string; valores: ValoresPlan; companyId: string | null; simbolo: string; plantilla?: string }) {
  const crear = !planId
  const guardar: Accion = async (_, datos) => {
    'use server'
    if (planId) datos.set('planId', planId)
    const r = await (planId ? actualizarPlan : crearPlan)({}, datos)
    // Con varios campos mal, se dice cuáles: «Hay 3 campos por corregir» no ayuda a encontrarlos.
    const fallos = Object.values(r.campos ?? {})
    return { success: r.success, error: fallos.length > 1 ? fallos.join(' ') : r.error }
  }
  const color = normalizeCompanyBrandColor(valores.color) ?? (crear ? COLOR_MARCA_POR_DEFECTO : null)
  const boton = crear ? 'Publicar plan' : 'Guardar cambios'
  return (
    <div className="emp-pantalla">
      <Cabecera titulo={crear ? 'Crear plan' : valores.nombre} volver={RUTA_PLANES} />
      {plantilla ? (
        <p className="emp-aviso">
          Parte de la plantilla «{plantilla}». Es una copia tuya: cámbiala como quieras antes de publicarla.
        </p>
      ) : null}
      <FormAccion accion={guardar} exito={crear ? 'Plan publicado.' : 'Plan guardado.'} volver={RUTA_PLANES} boton={crear ? boton : 'Guardar opciones'} suave className="emp-pantalla">
        <div className="emp-k emp-form">
          <label className="emp-fl">
            Nombre del plan
            <Input name="nombre" required maxLength={NOMBRE_PLAN_MAX} defaultValue={valores.nombre} placeholder="Plan familiar" autoComplete="off" />
          </label>
          <div className="emp-dos">
            <label className="emp-fl">
              Precio, en {simbolo}
              <Input name="precio" type="number" inputMode="decimal" min="0" step="0.01" required defaultValue={valores.precio} autoComplete="off" />
            </label>
            <label className="emp-fl">
              Usos que incluye
              <Input name="lavados" type="number" inputMode="numeric" min="0" defaultValue={valores.lavados} autoComplete="off" />
            </label>
          </div>
          <Button type="submit" className="emp-cta">
            {boton}
          </Button>
        </div>
        <div className="emp-cols">
          <Tarjeta id="plan-opciones" titulo="Más opciones del plan">
            <label className="emp-fl">
              Vigencia (días)
              <Input name="vigenciaDias" type="number" inputMode="numeric" min="1" defaultValue={valores.vigenciaDias} autoComplete="off" />
            </label>
            <label className="emp-fl">
              Usos incluidos
              <SelectNativo name="esIlimitado" defaultValue={valores.esIlimitado ? 'on' : ''}>
                <option value="">Con límite</option>
                <option value="on">Ilimitados</option>
              </SelectNativo>
            </label>
            <label className="emp-fl">
              Descripción breve
              <Input name="descripcion" defaultValue={valores.descripcion} autoComplete="off" />
            </label>
            <label className="emp-fl">
              Beneficios, uno por línea
              <Textarea name="beneficios" rows={4} defaultValue={valores.beneficios} />
            </label>
          </Tarjeta>
          <Tarjeta id="plan-aspecto" titulo="Cómo se ve">
            <div className="emp-fl" role="group" aria-label="Imagen del plan">
              Imagen del plan
              <PlanImagenUpload companyId={companyId} planId={planId ?? null} currentUrl={valores.imagenUrl || null} />
            </div>
            <div className="emp-fl">
              Color del plan
              <SelectorColor nombre="color" valor={color} paleta={paletaDelPlan(valores.color)} />
            </div>
          </Tarjeta>
          <Tarjeta id="plan-disponible" titulo="Disponibilidad">
            {crear ? null : (
              <label className="emp-li emp-interruptor">
                <span>
                  Plan activo
                  <small>Si lo apagas, no se vende. Los miembros actuales siguen igual.</small>
                </span>
                <Switch name="activo" defaultChecked={valores.activo} />
              </label>
            )}
            <label className="emp-fl">
              Condiciones
              <Textarea name="condiciones" rows={3} defaultValue={valores.condiciones} placeholder="Ej: no aplica con otras promociones" />
            </label>
            <label className="emp-fl">
              Orden
              <Input name="orden" type="number" inputMode="numeric" defaultValue={valores.orden} autoComplete="off" />
              <small>El número menor sale primero.</small>
            </label>
          </Tarjeta>
        </div>
      </FormAccion>
      <div className="emp-acciones">
        <Ir href={RUTA_PLANTILLAS}>{plantilla ? 'Elegir otra plantilla' : 'Empezar desde una plantilla'}</Ir>
      </div>
    </div>
  )
}

// ── Plantillas ──────────────────────────────────────────────────────────────

export const DIFICULTADES = [
  ['baja', 'Fácil'],
  ['media', 'Media'],
  ['alta', 'Avanzada'],
] as const
const nombreDeDificultad = (d: string) => DIFICULTADES.find(([v]) => v === d)?.[1] ?? d

export function precioDePlantilla(p: Pick<PlanPlantillaCard, 'precioSugerido' | 'moneda' | 'periodicidad'>): string {
  if (p.precioSugerido === 0) return 'Gratis'
  if (p.precioSugerido < 0) return 'Sin cuota'
  return `${p.moneda === 'DOP' ? 'RD$' : `${p.moneda} `}${p.precioSugerido.toLocaleString('en-US')}, ${p.periodicidad.toLowerCase()}`
}

export function PlantillasNuevas({ plantillas, modelos, filtros }: { plantillas: readonly PlanPlantillaCard[]; modelos: readonly string[]; filtros: { q?: string; dificultad?: string; modelo?: string } }) {
  const hay = Object.values(filtros).some(Boolean)
  return (
    <div className="emp-pantalla">
      <Cabecera titulo="Plantillas de plan" texto="Elige una, cámbiala a tu gusto y publícala. La plantilla original no cambia." volver={RUTA_PLANES} />
      <Filtros ruta={RUTA_PLANTILLAS} etiqueta="Buscar plantillas" hay={hay}>
        <CampoTexto nombre="q" etiqueta="Buscar" valor={filtros.q} pista="Nombre o para quién es" />
        <CampoOpciones nombre="dificultad" etiqueta="Dificultad" valor={filtros.dificultad} todas="Todas" opciones={DIFICULTADES} />
        <CampoOpciones nombre="modelo" etiqueta="Tipo de plan" valor={filtros.modelo} todas="Todos" opciones={modelos.map((m) => [m, m] as const)} />
      </Filtros>
      {plantillas.length === 0 ? (
        <SinNada>No hay nada con ese filtro.</SinNada>
      ) : (
        <div className="emp-cols">
          {plantillas.map((p) => (
            <Tarjeta key={p.key} id={`plantilla-${p.key}`} titulo={p.nombre} accion={<Badge variant="secondary">{nombreDeDificultad(p.dificultad)}</Badge>}>
              <p className="emp-mut">{p.descripcion}</p>
              <p>
                <b>{precioDePlantilla(p)}</b>
              </p>
              <div className="emp-acciones">
                <Ir href={direccion(RUTA_PLANTILLAS, { ...filtros, plantilla: p.key })} etiqueta={`Ver ${p.nombre}`}>
                  Ver
                </Ir>
                <Ir href={direccion(`${RUTA_PLANES}/nuevo`, { plantilla: p.key })} variante="default" etiqueta={`Usar plantilla ${p.nombre}`}>
                  Usar plantilla
                </Ir>
              </div>
            </Tarjeta>
          ))}
        </div>
      )}
    </div>
  )
}

export function FichaDePlantilla({ p, usosYVigencia, volver }: { p: PlanPlantillaCard; usosYVigencia: { usos: string; vigencia: string } | null; volver: string }) {
  return (
    <div className="emp-pantalla">
      <Cabecera titulo={p.nombre} texto={p.descripcion} volver={volver}>
        <Ir href={direccion(`${RUTA_PLANES}/nuevo`, { plantilla: p.key })} variante="default">
          Usar plantilla
        </Ir>
      </Cabecera>
      <div className="emp-cols">
        <Tarjeta id="plantilla" titulo="La plantilla">
          <dl className="emp-lineas">
            {p.recomendadoPara ? <Dato etiqueta="Recomendado para">{p.recomendadoPara}</Dato> : null}
            {p.problemaQueResuelve ? <Dato etiqueta="Resuelve">{p.problemaQueResuelve}</Dato> : null}
            <Dato etiqueta="Dificultad">{nombreDeDificultad(p.dificultad)}</Dato>
            <Dato etiqueta="Precio sugerido">{precioDePlantilla(p)}</Dato>
            {usosYVigencia ? (
              <>
                <Dato etiqueta="Usos">{usosYVigencia.usos}</Dato>
                <Dato etiqueta="Vigencia">{usosYVigencia.vigencia}</Dato>
              </>
            ) : null}
          </dl>
        </Tarjeta>
        {p.beneficios.length > 0 ? (
          <Tarjeta id="plantilla-beneficios" titulo="Qué incluye">
            <ul className="emp-puntos">
              {p.beneficios.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          </Tarjeta>
        ) : null}
      </div>
    </div>
  )
}
