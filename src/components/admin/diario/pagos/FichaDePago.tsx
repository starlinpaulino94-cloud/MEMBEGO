import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { SelectNativo } from '@/components/ui/select-nativo'
import { Dato, Ir, Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { ComprobanteLink } from '@/components/pagos/ComprobanteLink'
import { puedeFuncion } from '@/lib/auth/guards'
import { aprobarCompra, rechazarCompra } from '@/modules/admin/compraActions'
import { aprobarCambioPlan, confirmarPago, guardarNotaInterna, rechazarCambioPlan, rechazarPago, solicitarNuevaEvidencia } from '@/modules/admin/actions'
import { direccion } from '@/modules/admin/diario/nucleo'
import { cobrarOrden } from '@/modules/caja/actions'
import type { PagoPorValidar } from '@/modules/pagos/validar-nuevo'
import { FormAccion, type Accion } from '../FormAccion'
import { Motivo } from '../pedidos/FormulariosDelPedido'
import { Peligro } from '../pedidos/PedidoNuevo'
import { Cabecera } from '../piezas'
import { detalleDelPago, puedeCon, RUTA_PAGOS, type PermisosDePagos } from './PagosNuevos'

export const DECISIONES = ['aprobar', 'evidencia', 'rechazar', 'nota'] as const
export type Decision = (typeof DECISIONES)[number]

/** Qué decisiones caben en ESTE pago para ESTA persona. La acción del servidor lo vuelve a comprobar. */
export function decisionesPosibles(p: PagoPorValidar, permisos: PermisosDePagos): Record<Decision, boolean> {
  return {
    aprobar: puedeCon(permisos.aprobar, p),
    rechazar: puedeCon(permisos.rechazar, p),
    evidencia: permisos.evidencia && p.situacion === 'transferencia',
    nota: permisos.nota && p.clase === 'm',
  }
}

interface Comun {
  p: PagoPorValidar
  permisos: PermisosDePagos
  dinero: (n: number) => string
}

export function FichaDePago({ p, permisos, dinero, cuando }: Comun & { cuando: (d: Date) => string }) {
  const puede = decisionesPosibles(p, permisos)
  const ir = (decidir: Decision) => direccion(RUTA_PAGOS, { pago: p.clave, decidir })
  const enLocal = p.situacion === 'sucursal'
  const comprobante = p.comprobante ? <ComprobanteLink tipo={p.clase === 'm' ? 'membresia' : 'compra'} id={p.id} valor={p.comprobante} className="emp-cta emp-cta-claro" /> : null
  return (
    <div className="emp-pantalla">
      <Cabecera titulo={p.cliente} volver={RUTA_PAGOS}>
        <Badge variant="warning">Por validar</Badge>
      </Cabecera>
      <div className="emp-cols">
        <Tarjeta id="pago-datos" titulo="Datos">
          <p>{detalleDelPago(p)}</p>
          <p>
            <b>{dinero(p.monto)}</b>
          </p>
          <dl className="emp-lineas">
            {p.referencia ? <Dato etiqueta="Referencia">{p.referencia}</Dato> : null}
            {enLocal ? <Dato etiqueta="Solicitado">{cuando(p.solicitado)}</Dato> : null}
            {enLocal ? <Dato etiqueta="Sucursal elegida">{p.sucursal?.nombre ?? 'Sin elegir'}</Dato> : null}
            {p.transferidoEl ? <Dato etiqueta="Fecha del pago">{cuando(p.transferidoEl)}</Dato> : null}
            {enLocal ? null : <Dato etiqueta="Comprobante">{p.comprobante ? 'foto adjunta' : 'todavía no lo ha enviado'}</Dato>}
          </dl>
        </Tarjeta>
        <Tarjeta id="pago-acciones" titulo="Acciones">
          <div className="emp-acciones">
            {puede.aprobar ? (
              <Ir href={ir('aprobar')} variante="default">
                {enLocal ? 'Cobrar' : 'Aprobar'}
              </Ir>
            ) : null}
            {puede.evidencia ? <Ir href={ir('evidencia')}>Pedir otra foto</Ir> : null}
            {puede.rechazar ? <Ir href={ir('rechazar')}>Rechazar</Ir> : null}
          </div>
          {!puede.aprobar && !puede.rechazar && !puede.evidencia ? <p className="emp-mut">Con tu permiso puedes verlo, pero no decidir.</p> : null}
          {p.notaInterna ? (
            <dl className="emp-lineas">
              <Dato etiqueta="Nota interna">{p.notaInterna}</Dato>
            </dl>
          ) : null}
          {puede.nota ? (
            <div className="emp-acciones">
              <Ir href={ir('nota')} variante="link">
                {p.notaInterna ? 'Cambiar la nota interna' : 'Escribir una nota interna'}
              </Ir>
            </div>
          ) : null}
        </Tarjeta>
      </div>
      {enLocal ? null : (
        <div className="emp-cols">
          <Tarjeta id="pago-enviado" titulo="Lo que envió">
            <dl className="emp-lineas">
              <Dato etiqueta={p.clase === 'm' ? 'Precio del plan' : 'Precio'}>{dinero(p.precio)}</Dato>
              <Dato etiqueta="Monto esperado">{dinero(p.monto)}</Dato>
              {p.metodo ? <Dato etiqueta="Método">{p.metodo}</Dato> : null}
              {p.transferidoEl ? <Dato etiqueta="Transferencia declarada">{cuando(p.transferidoEl)}</Dato> : null}
              <Dato etiqueta="Enviado">{cuando(p.actualizado)}</Dato>
              {p.nota ? <Dato etiqueta="Nota del cliente">{p.nota}</Dato> : null}
            </dl>
            {p.situacion === 'cambio' ? <p className="emp-mut">En un cambio de plan se paga la diferencia, no el plan entero.</p> : null}
            {comprobante}
          </Tarjeta>
          <Tarjeta id="pago-decidir" titulo="Decidir">
            <div className="emp-acciones">
              {puede.aprobar ? <Ir href={ir('aprobar')}>Aprobar este pago</Ir> : null}
              {puede.evidencia ? <Ir href={ir('evidencia')}>Solicitar nueva evidencia</Ir> : null}
            </div>
            {puede.rechazar ? (
              <div className="emp-acciones">
                <Peligro href={ir('rechazar')}>Rechazar pago</Peligro>
              </div>
            ) : null}
          </Tarjeta>
        </div>
      )}
    </div>
  )
}

const escrito = (datos: FormData, nombre: string) => String(datos.get(nombre) ?? '').trim()
const conId = (p: Pick<PagoPorValidar, 'clase' | 'id'>, datos: FormData) => {
  const f = new FormData()
  f.set(p.clase === 'm' ? 'membershipId' : 'compraId', p.id)
  f.set('motivo', escrito(datos, 'motivo'))
  return f
}

/** La nota interna que se escribió junto a la decisión. Si falla, la decisión ya está tomada: no la deshace. */
async function guardarNota(id: string, nota: string) {
  if (!nota) return
  const f = new FormData()
  f.set('membershipId', id)
  f.set('nota', nota)
  await guardarNotaInterna({}, f).catch((e: unknown) => console.error('[pagos] nota interna', e))
}

export function DecidirPago({ p, decision, permisos, dinero, caja }: Comun & { decision: Decision; caja: { id: string; sucursal: string } | null }) {
  // Lo que viaja al formulario es lo justo para la acción; el resto lo vuelve a leer ella.
  const { clase, id, situacion, notaInterna } = p
  const cajaId = caja?.id ?? null
  const volver = direccion(RUTA_PAGOS, { pago: p.clave })
  const conNota = permisos.nota && clase === 'm'
  const queSeActiva = clase === 'm' ? 'la membresía' : 'el beneficio'

  const aprobar: Accion = async (_, datos) => {
    'use server'
    const f = conId({ clase, id }, datos)
    return clase === 'c' ? aprobarCompra({}, f) : situacion === 'cambio' ? aprobarCambioPlan({}, f) : confirmarPago({}, f)
  }
  const cobrar: Accion = async (_, datos) => {
    'use server'
    if (!cajaId) {
      const f = conId({ clase, id }, datos)
      return clase === 'c' ? aprobarCompra({}, f) : confirmarPago({}, f)
    }
    // La caja no pregunta por este permiso: aquí se cobra desde Pagos y sí hace falta.
    if (!(await puedeFuncion('pagos', clase === 'c' ? 'aprobar_compra' : 'confirmar_pago'))) return { error: 'No tienes permiso para cobrar este pago.' }
    const f = new FormData()
    f.set('cajaSesionId', cajaId)
    f.set('ordenTipo', clase === 'm' ? 'MEMBRESIA' : 'PROMOCION')
    f.set('ordenId', id)
    f.set('metodoCobro', escrito(datos, 'metodo'))
    f.set('observaciones', escrito(datos, 'referencia') ? `Referencia: ${escrito(datos, 'referencia')}` : '')
    return cobrarOrden({}, f)
  }
  const evidencia: Accion = async (_, datos) => {
    'use server'
    const r = await solicitarNuevaEvidencia({}, conId({ clase, id }, datos))
    if (!r.error) await guardarNota(id, escrito(datos, 'nota'))
    return r
  }
  const rechazar: Accion = async (_, datos) => {
    'use server'
    const f = conId({ clase, id }, datos)
    const r = clase === 'c' ? await rechazarCompra({}, f) : situacion === 'cambio' ? await rechazarCambioPlan({}, f) : await rechazarPago({}, f)
    if (!r.error && clase === 'm') await guardarNota(id, escrito(datos, 'nota'))
    return r
  }
  const anotar: Accion = async (_, datos) => {
    'use server'
    const f = new FormData()
    f.set('membershipId', id)
    f.set('nota', escrito(datos, 'nota'))
    return guardarNotaInterna({}, f)
  }

  if (decision === 'nota') {
    return (
      <Marco titulo={p.cliente} volver={volver}>
        <FormAccion accion={anotar} exito="Nota guardada." volver={volver} boton="Guardar nota" cancelar="Volver">
          <h2>Nota interna</h2>
          <Nota valor={notaInterna} />
          <p className="emp-mut">Solo la ve tu equipo. Déjala vacía para quitarla.</p>
        </FormAccion>
      </Marco>
    )
  }
  if (decision === 'evidencia') {
    return (
      <Marco titulo={p.cliente} volver={volver}>
        <FormAccion accion={evidencia} exito="Le pedimos otra foto al cliente." volver={RUTA_PAGOS} boton="Sí, pedir otra foto" cancelar="No, volver">
          <h2>¿Solicitar nueva evidencia?</h2>
          <p>El cliente recibe el motivo y puede enviar otro comprobante. El que envió deja de verse.</p>
          <Motivo />
          {conNota ? <Nota valor={null} opcional /> : null}
        </FormAccion>
      </Marco>
    )
  }
  if (decision === 'rechazar') {
    return (
      <Marco titulo={p.cliente} volver={volver}>
        <FormAccion accion={rechazar} exito={situacion === 'cambio' ? 'Cambio de plan rechazado.' : 'Pago rechazado.'} volver={RUTA_PAGOS} boton="Sí, rechazar" cancelar="No, volver" peligro>
          <h2>{situacion === 'cambio' ? '¿Rechazar este cambio de plan?' : '¿Rechazar este pago?'}</h2>
          <p>{situacion === 'cambio' ? 'El cliente sigue con el plan que tiene hoy.' : `El cliente recibe el motivo y ${queSeActiva} no se activa.`}</p>
          <Motivo />
          {conNota ? <Nota valor={null} opcional /> : null}
        </FormAccion>
      </Marco>
    )
  }
  if (situacion !== 'sucursal') {
    return (
      <Marco titulo={p.cliente} volver={volver}>
        <FormAccion accion={aprobar} exito="Pago aprobado." volver={RUTA_PAGOS} boton="Sí, aprobar" cancelar="No, volver">
          <h2>¿Aprobar este pago?</h2>
          <p>
            {p.concepto}, {dinero(p.monto)}. {situacion === 'cambio' ? 'El plan nuevo empieza ahora mismo' : `Se activa ${queSeActiva}`} y se genera su comprobante.
          </p>
          {!p.comprobante ? (
            <p className="emp-aviso" data-tono="ojo">
              El cliente todavía no ha enviado el comprobante.
            </p>
          ) : null}
        </FormAccion>
      </Marco>
    )
  }
  return (
    <Marco titulo="Pago en sucursal" volver={volver}>
      <FormAccion accion={cobrar} exito="Cobrado y activado." volver={RUTA_PAGOS} boton="Cobrar y activar" className="emp-form-suelto">
        <Tarjeta id="pago-cobrar" titulo={`${p.cliente}, ${p.concepto}`}>
          <div className={caja ? 'emp-dos' : undefined}>
            <label className="emp-fl">
              Monto cobrado en RD$
              {/* Lo que se cobra lo fija el plan o la promoción: aquí se enseña, no se cambia. */}
              <Input value={p.monto.toFixed(2)} readOnly />
            </label>
            {caja ? (
              <label className="emp-fl">
                Método
                <SelectNativo name="metodo" defaultValue="EFECTIVO">
                  <option value="EFECTIVO">Efectivo</option>
                  <option value="TRANSFERENCIA">Transferencia</option>
                  <option value="OTRO">Otro</option>
                </SelectNativo>
              </label>
            ) : null}
          </div>
          {caja ? (
            <>
              <label className="emp-fl">
                Referencia
                <Input name="referencia" maxLength={80} autoComplete="off" />
              </label>
              <p className="emp-mut">Entra en la caja abierta de {caja.sucursal}.</p>
            </>
          ) : (
            <p className="emp-aviso" data-tono="ojo">
              No hay una caja abierta{p.sucursal ? ` en ${p.sucursal.nombre}` : ''}. Puedes confirmarlo igual, pero no entra en el cierre de caja ni guarda el método de pago.
            </p>
          )}
        </Tarjeta>
      </FormAccion>
    </Marco>
  )
}

function Marco({ titulo, volver, children }: { titulo: string; volver: string; children: React.ReactNode }) {
  return (
    <div className="emp-pantalla">
      <Cabecera titulo={titulo} volver={volver} />
      {children}
    </div>
  )
}

function Nota({ valor, opcional }: { valor: string | null; opcional?: boolean }) {
  return (
    <label className="emp-fl">
      {opcional ? 'Nota interna' : 'Nota'}
      <Input name="nota" maxLength={500} autoComplete="off" defaultValue={valor ?? ''} placeholder={opcional ? 'Opcional, solo la ve tu equipo' : undefined} />
    </label>
  )
}
