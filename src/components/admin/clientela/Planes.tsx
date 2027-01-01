import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SelectNativo } from '@/components/ui/select-nativo'
import { Switch } from '@/components/ui/switch'
import { Tabla } from '@/components/ui/tabla'
import { Ir, Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { toQrDataUrl } from '@/lib/qr'
import { guardarBienvenida } from '@/modules/admin/actions'
import { cadaCuanto, mensajeDeVencimiento, miembros, usos } from '@/modules/admin/clientela/nucleo'
import type { getPlanesDelPanel, PlanDelPanel } from '@/modules/admin/clientela/planes'
import { direccion } from '@/modules/admin/diario/nucleo'
import { alternarPlanActivo, eliminarPlan } from '@/modules/admin/planActions'
import { FormAccion, type Accion } from '../diario/FormAccion'
import { Cabecera, Opciones, SinNada } from '../diario/piezas'
import { Copiar } from './Copiar'
import { Escribirle, VISTAS, type Formato } from './piezas'
import { RUTA_PLANES, RUTA_PLANTILLAS } from './rutas'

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
