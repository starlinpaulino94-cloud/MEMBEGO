import { redirect } from 'next/navigation'
import { Input } from '@/components/ui/input'
import { SelectNativo } from '@/components/ui/select-nativo'
import { Switch } from '@/components/ui/switch'
import { Dato, Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { periodEnd } from '@/lib/periodos'
import { cambiarPlanDeMembresia, cancelarMembresia, confirmarPago, renovarMembresia } from '@/modules/admin/actions'
import { ajustarLavados } from '@/modules/admin/ajusteLavadosActions'
import type { Miembro } from '@/modules/admin/clientela/miembros'
import { usos } from '@/modules/admin/clientela/nucleo'
import { explicarNoRenovable, motivoNoRenovable } from '@/modules/membresia/renovacion'
import { METODO_COBRO_LABEL, METODOS_COBRO_MEMBRESIA } from '@/modules/membresias/cobro'
import { FormAccion, type Accion } from '../diario/FormAccion'
import { Motivo } from '../diario/pedidos/FormulariosDelPedido'
import { Cabecera } from '../diario/piezas'
import type { Formato } from './piezas'
import { QuedaEn } from './QuedaEn'
import { RUTA_AJUSTES } from './rutas'

/** Las pantallas que cambian una membresía. Las abren «Miembros» y la ficha del cliente: por eso reciben a dónde volver. */

interface Comun {
  m: Miembro
  volver: string
}
const con = (id: string, campos: Record<string, string> = {}) => {
  const f = new FormData()
  f.set('membershipId', id)
  for (const [k, v] of Object.entries(campos)) f.set(k, v)
  return f
}

export function Ajustar({ m, volver }: Comun) {
  const { id } = m
  const ajustar: Accion = async (_, datos) => {
    'use server'
    const n = Number(datos.get('cantidad'))
    if (!Number.isInteger(n) || n < 1) return { error: 'Escribe cuántos usos, con un número entero.' }
    const r = await ajustarLavados({}, con(id, { delta: String(datos.get('que') === 'restar' ? -n : n), motivo: String(datos.get('motivo') ?? '') }))
    // El comprobante es la confirmación: dice cuántos había, cuántos quedan y quién lo autorizó.
    if (r.comprobanteId) redirect(`${RUTA_AJUSTES}/${r.comprobanteId}`)
    return r
  }
  return (
    <div className="emp-pantalla">
      <Cabecera titulo={`Ajustar usos de ${m.cliente.nombre}`} volver={volver} />
      <FormAccion accion={ajustar} exito="Ajuste guardado." boton="Aplicar ajuste" volver={volver} className="emp-form-suelto">
        <div className="emp-k emp-form">
          <fieldset className="emp-ops">
            <legend>Qué haces</legend>
            <label className="emp-op">
              <input type="radio" name="que" value="sumar" className="sr-only" defaultChecked />
              <b>Sumar usos</b>
            </label>
            <label className="emp-op">
              <input type="radio" name="que" value="restar" className="sr-only" />
              <b>Restar usos</b>
            </label>
          </fieldset>
          <div className="emp-dos">
            <label className="emp-fl">
              Cantidad de usos
              <Input name="cantidad" type="number" inputMode="numeric" min="1" max="99" step="1" defaultValue="1" required autoComplete="off" />
            </label>
            <Motivo etiqueta="Motivo del ajuste" />
          </div>
        </div>
      </FormAccion>
      <Tarjeta>
        <dl className="emp-lineas">
          <Dato etiqueta="Tiene">{m.lavadosRestantes}</Dato>
          <QuedaEn tiene={m.lavadosRestantes} />
          {m.lavadosBonoRestantes > 0 ? <Dato etiqueta="De regalo, aparte">{m.lavadosBonoRestantes}</Dato> : null}
        </dl>
      </Tarjeta>
    </div>
  )
}

export function CambiarDePlan({ m, volver, planes, dinero }: Comun & { planes: { id: string; nombre: string; precio: number }[]; dinero: Formato['dinero'] }) {
  const { id } = m
  const cambiar: Accion = async (_, datos) => {
    'use server'
    return cambiarPlanDeMembresia({}, con(id, { planId: String(datos.get('planId') ?? '') }))
  }
  const otros = planes.filter((p) => p.id !== m.planId)
  return (
    <div className="emp-pantalla">
      <Cabecera titulo={`Cambiar plan de ${m.cliente.nombre}`} volver={volver} />
      {m.planIdSolicitado ? (
        <Tarjeta id="plan-pedido" titulo="Ya pidió un cambio">
          <p>Pidió pasar a {m.planSolicitado?.nombre ?? 'otro plan'}. Se aprueba o se rechaza en Pagos por validar, con lo que le toca pagar.</p>
        </Tarjeta>
      ) : otros.length === 0 ? (
        <Tarjeta id="plan-nada" titulo="No hay otro plan">
          <p>Crea otro plan en Planes para poder cambiarlo.</p>
        </Tarjeta>
      ) : (
        <FormAccion accion={cambiar} exito="Plan cambiado." boton="Cambiar plan" volver={volver} className="emp-form-suelto">
          <div className="emp-k emp-form">
            <label className="emp-fl">
              Nuevo plan
              <SelectNativo name="planId" defaultValue={otros[0]!.id}>
                {otros.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre}, {dinero(p.precio)}
                  </option>
                ))}
              </SelectNativo>
            </label>
            {/* Es lo que pasa hoy: empieza ya, cuenta como cobrado y no devuelve lo que quedaba. Callarlo costaría dinero. */}
            <p className="emp-aviso" data-tono="ojo">
              Empieza hoy mismo y se registra como cobrado el precio completo del plan nuevo. Los usos y los días que le quedaban del plan actual se pierden.
            </p>
          </div>
        </FormAccion>
      )}
      <Tarjeta>
        <dl className="emp-lineas">
          <Dato etiqueta="Plan actual">
            {m.plan.nombre}, {dinero(m.plan.precio)}
          </Dato>
        </dl>
      </Tarjeta>
    </div>
  )
}

export function Renovar({ m, volver, dinero, fecha, ahora }: Comun & Formato & { ahora: Date }) {
  const { id } = m
  const cliente = m.cliente.id
  const bloqueo = motivoNoRenovable({ estado: m.estado, fechaVencimiento: m.fechaVencimiento, lavadosRestantes: m.lavadosRestantes, esIlimitado: m.plan.esIlimitado }, ahora)
  const renovar: Accion = async (_, datos) => {
    'use server'
    const r = await renovarMembresia(
      {},
      con(id, { metodo: String(datos.get('metodo') ?? ''), referenciaPago: String(datos.get('referenciaPago') ?? ''), pagoRecibido: datos.get('pagoRecibido') === 'on' ? 'on' : '' }),
    )
    if (r.registroId) redirect(`/admin/clientes/${cliente}/renovacion/${r.registroId}`)
    return r
  }
  const dias = m.plan.vigenciaDias ?? 30
  return (
    <div className="emp-pantalla">
      <Cabecera titulo="Cobro de la renovación" volver={volver} />
      {bloqueo ? (
        <p className="emp-aviso" data-tono="ojo">
          {explicarNoRenovable(bloqueo, m.lavadosRestantes)}
        </p>
      ) : (
        <>
          <Tarjeta id="renovar-cobro" titulo={`${m.cliente.nombre}, ${m.plan.nombre}`}>
            <dl className="emp-lineas">
              <Dato etiqueta="Período">
                {dias === 1 ? '1 día' : `${dias} días`}, hasta el {fecha(periodEnd(ahora, dias))}
              </Dato>
              <Dato etiqueta="Se repone a">{m.plan.esIlimitado ? 'Usos ilimitados' : usos(m.plan.lavadosIncluidos)}</Dato>
              {m.lavadosBonoRestantes > 0 ? <Dato etiqueta="Regalos que conserva">{usos(m.lavadosBonoRestantes)}</Dato> : null}
              <Dato etiqueta="Total a cobrar">{dinero(m.plan.precio)}</Dato>
            </dl>
            {m.canceladaAlVencimiento ? (
              <p className="emp-aviso" data-tono="ojo">
                El cliente pidió no seguir el {fecha(m.canceladaAlVencimiento)}. Renuévala solo si te lo pidió de nuevo.
              </p>
            ) : null}
          </Tarjeta>
          <FormAccion accion={renovar} exito="Membresía renovada." boton="Renovar membresía" volver={volver} className="emp-form-suelto">
            <div className="emp-k emp-form">
              <h2>¿Cómo pagó?</h2>
              <div className="emp-dos">
                <label className="emp-fl">
                  Método
                  <SelectNativo name="metodo" defaultValue={METODOS_COBRO_MEMBRESIA[0]}>
                    {METODOS_COBRO_MEMBRESIA.map((x) => (
                      <option key={x} value={x}>
                        {METODO_COBRO_LABEL[x]}
                      </option>
                    ))}
                  </SelectNativo>
                </label>
                <label className="emp-fl">
                  Referencia
                  <Input name="referenciaPago" maxLength={120} autoComplete="off" placeholder="Número de transferencia" />
                  <small>Obligatoria si no pagó en efectivo.</small>
                </label>
              </div>
              <label className="emp-li emp-interruptor">
                <span>Confirmo que ya recibí el pago</span>
                <Switch name="pagoRecibido" />
              </label>
            </div>
          </FormAccion>
        </>
      )}
    </div>
  )
}

export function Cancelar({ m, volver }: Comun) {
  const { id } = m
  const cancelar: Accion = async (_, datos) => {
    'use server'
    return cancelarMembresia({}, con(id, { motivo: String(datos.get('motivo') ?? '') }))
  }
  return (
    <div className="emp-pantalla">
      <Cabecera titulo={m.cliente.nombre} volver={volver} />
      <FormAccion accion={cancelar} exito="Membresía cancelada." volver={volver} boton="Sí, cancelar membresía" cancelar="No, volver" peligro>
        <h2>¿Cancelar membresía?</h2>
        <p>Pierde los usos que le quedan{m.autoRenovar ? ' y deja de renovarse sola' : ''}. No se le devuelve dinero.</p>
        <Motivo opcional />
      </FormAccion>
    </div>
  )
}

/** Una membresía creada en el mostrador espera a que alguien diga que ya se pagó. */
export function Activar({ m, volver, dinero }: Comun & { dinero: Formato['dinero'] }) {
  const { id } = m
  const activar: Accion = async () => {
    'use server'
    return confirmarPago({}, con(id))
  }
  return (
    <div className="emp-pantalla">
      <Cabecera titulo={m.cliente.nombre} volver={volver} />
      <FormAccion accion={activar} exito="Membresía activada." volver={volver} boton="Sí, ya pagó" cancelar="No, volver">
        <h2>¿Ya pagó su membresía?</h2>
        <p>
          {m.plan.nombre}, {dinero(m.plan.precio)}. Se activa ahora mismo y se genera su comprobante.
        </p>
      </FormAccion>
    </div>
  )
}
