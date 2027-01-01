import { notFound } from 'next/navigation'
import { QRDisplay } from '@/components/qr/QRDisplay'
import { ComprobanteLink } from '@/components/pagos/ComprobanteLink'
import { Badge } from '@/components/ui/badge'
import { BotonImprimir } from '@/components/ui/boton-imprimir'
import { Input } from '@/components/ui/input'
import { ReporteImprimible } from '@/components/ui/reporte-imprimible'
import { Tabla } from '@/components/ui/tabla'
import { tonoDelPedido } from '@/components/admin/inicio-nuevo/PedidosPorAtender'
import { Dato, Ir, Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { emitirQrMembresia } from '@/modules/admin/actions'
import type { FichaDelCliente, getComprobantesDeCliente } from '@/modules/admin/clientela/clientes'
import type { getMiembro, PermisosDeMembresia } from '@/modules/admin/clientela/miembros'
import { loQueLeQueda, selloDeCliente, selloDeMembresia, vehiculoEnTexto } from '@/modules/admin/clientela/nucleo'
import { agregarNotaCliente, eliminarNotaCliente } from '@/modules/admin/crmActions'
import { direccion } from '@/modules/admin/diario/nucleo'
import type { EventoCliente } from '@/modules/cliente/historial'
import { ESTADO_PARA_EL_CLIENTE } from '@/modules/orders/formato'
import type { CobroEnLinea } from '@/modules/pagos/cobros-en-linea-resumen'
import type { EstadoCliente } from '@/modules/riesgo/semaforo'
import { eliminarClienteGlobal } from '@/modules/superadmin/eliminarActions'
import { ajustarVencimientoMembresia } from '@/modules/superadmin/membresiaActions'
import { anularTransaccionesCliente } from '@/modules/transacciones/actions'
import { FormAccion, type Accion } from '../diario/FormAccion'
import { Motivo } from '../diario/pedidos/FormulariosDelPedido'
import { Peligro } from '../diario/pedidos/PedidoNuevo'
import { Cabecera, Cifras, Opciones, SinNada } from '../diario/piezas'
import { Escribirle, LineasEnPapel, type Formato } from './piezas'
import { fichaDeCliente, RUTA_CLIENTES } from './rutas'

export const PESTANAS = [
  ['', 'Resumen'],
  ['pagos', 'Pagos'],
  ['historial', 'Historial'],
  ['ajustes', 'Ajustes'],
] as const
export type Pestana = (typeof PESTANAS)[number][0]
const ir = (id: string, ver: string) => direccion(fichaDeCliente(id), { ver })

interface Permisos extends PermisosDeMembresia {
  notaCrear: boolean
  notaEliminar: boolean
  pagos: boolean
  esSuper: boolean
}

export function FichaCliente({
  c,
  miembro,
  estado,
  identidad,
  pestana,
  puede,
  empresa,
  ahora,
  tarjeta,
  comprobantes,
  historial,
  dinero,
  fecha,
  cuando,
}: Formato & {
  c: FichaDelCliente
  miembro: Awaited<ReturnType<typeof getMiembro>>
  estado: EstadoCliente
  /** Solo «Verificada»: que no conste no quiere decir que se rechazara, y la empresa no debe deducirlo. */
  identidad: string | null
  pestana: Pestana
  puede: Permisos
  empresa: string
  ahora: Date
  tarjeta: CobroEnLinea[]
  comprobantes: Awaited<ReturnType<typeof getComprobantesDeCliente>>
  historial: EventoCliente[]
  cuando: (d: Date) => string
}) {
  const m = miembro?.m
  const ruta = fichaDeCliente(c.id)
  const ultimo = c.pedidos?.[0]
  const sePuedeRenovar = Boolean(m && puede.renovar && ['ACTIVA', 'VENCIDA', 'CANCELADA'].includes(m.estado))
  return (
    <div className="emp-pantalla">
      <Cabecera titulo={c.nombre} texto={[c.telefono, c.email].filter(Boolean).join(', ')} volver={RUTA_CLIENTES}>
        <Ir href={ir(c.id, 'qr')}>Código QR</Ir>
        {sePuedeRenovar ? <Ir href={ir(c.id, 'renovar')}>Renovar</Ir> : null}
        <Escribirle persona={c} mensaje={`Hola ${c.nombre.split(' ')[0]}, te escribimos de ${empresa}.`} asunto={empresa} variante="default" />
      </Cabecera>
      <Cifras
        etiqueta="Cómo va este cliente"
        datos={[
          ['Estado', selloDeCliente(estado).texto],
          ['Visitas', c._count.visits.toLocaleString('en-US')],
          ['Usos restantes', !m ? 'Sin plan' : m.plan.esIlimitado ? 'Ilimitados' : (m.lavadosRestantes + m.lavadosBonoRestantes).toLocaleString('en-US')],
          ...(identidad ? ([['Identidad', identidad]] as const) : []),
        ]}
      />
      <Cifras
        etiqueta="Lo que ha comprado"
        datos={[
          ['Pedidos', c._count.membegoOrders.toLocaleString('en-US')],
          ...(c.comprado != null ? ([['Ha comprado', dinero(c.comprado)]] as const) : []),
          ...(c.pedidos ? ([['Último pedido', ultimo ? fecha(ultimo.createdAt) : 'Ninguno']] as const) : []),
        ]}
      />
      <div className="emp-cols">
        <Tarjeta id="cliente-membresia" titulo="Membresía">
          {m ? (
            <>
              <p>
                {m.plan.nombre}, {m.estado === 'PENDIENTE' || m.estado === 'PENDIENTE_PAGO' ? 'espera su pago' : loQueLeQueda({ esIlimitado: m.plan.esIlimitado, restantes: m.lavadosRestantes, regalo: m.lavadosBonoRestantes })}
              </p>
              <div className="emp-acciones">
                {sePuedeRenovar ? <Ir href={ir(c.id, 'renovar')}>Renovar</Ir> : null}
                {puede.ajustar && !m.plan.esIlimitado ? <Ir href={ir(c.id, 'ajuste')}>Ajustar usos</Ir> : null}
              </div>
            </>
          ) : (
            <>
              <p>No tiene.</p>
              {puede.crear ? (
                <div className="emp-acciones">
                  <Ir href={ir(c.id, 'vender')}>Venderle una</Ir>
                </div>
              ) : null}
            </>
          )}
        </Tarjeta>
        <Tarjeta id="cliente-vehiculos" titulo="Vehículos">
          {c.vehiculos.length === 0 ? (
            <p>Sin vehículos registrados.</p>
          ) : (
            <ul>
              {c.vehiculos.map((v) => (
                <li key={v.id}>
                  {vehiculoEnTexto(v)}
                  {v.color || v.anio ? <small className="emp-debajo">{[v.color, v.anio].filter(Boolean).join(', ')}</small> : null}
                </li>
              ))}
            </ul>
          )}
        </Tarjeta>
        <Tarjeta id="cliente-nota" titulo="Notas del equipo">
          {c.notas[0] ? <p>{c.notas[0].texto}</p> : null}
          {puede.notaCrear ? <NuevaNota clienteId={c.id} /> : c.notas[0] ? null : <p>Sin notas todavía.</p>}
        </Tarjeta>
      </div>
      {c.pedidos ? (
        <Tarjeta id="cliente-pedidos" titulo="Sus pedidos">
          {c.pedidos.length === 0 ? (
            <SinNada>No hay pedidos aquí.</SinNada>
          ) : (
            <ul>
              {c.pedidos.map((p) => (
                <li key={p.id} className="emp-li">
                  <span>
                    <b>{p.code}</b>
                    <small>
                      {cuando(p.createdAt)}, {dinero(Number(p.total))}
                    </small>
                  </span>
                  <Badge variant={tonoDelPedido(p.status)}>{ESTADO_PARA_EL_CLIENTE[p.status].texto}</Badge>
                  <Ir href={`/admin/pedidos-membego/${p.id}`} etiqueta={`Ver el pedido ${p.code}`}>
                    Ver
                  </Ir>
                </li>
              ))}
            </ul>
          )}
        </Tarjeta>
      ) : null}
      <Opciones etiqueta="Más de este cliente" opciones={PESTANAS.map(([v, texto]) => ({ texto, activa: v === pestana, href: direccion(ruta, { vista: v }) }))} />
      {pestana === '' ? <Resumen c={c} miembro={miembro} puede={puede} sePuedeRenovar={sePuedeRenovar} ahora={ahora} dinero={dinero} fecha={fecha} cuando={cuando} /> : null}
      {pestana === 'pagos' ? <Pagos id={c.id} tarjeta={tarjeta} comprobantes={comprobantes} dinero={dinero} cuando={cuando} /> : null}
      {pestana === 'historial' ? (
        <>
          <Tarjeta id="cliente-historial" titulo="Todo lo que ha pasado">
            {historial.length === 0 ? (
              <SinNada>Todavía no ha pasado nada.</SinNada>
            ) : (
              <ul>
                {historial.map((e) => (
                  <li key={e.id} className="emp-li">
                    <span>
                      <b>{e.titulo}</b>
                      <small>{[e.detalle, e.autor, cuando(e.fecha)].filter(Boolean).join(', ')}</small>
                    </span>
                    {e.monto != null ? <b>{dinero(e.monto)}</b> : null}
                  </li>
                ))}
              </ul>
            )}
          </Tarjeta>
          <Tarjeta id="cliente-notas" titulo="Notas internas">
            {c.notas.length === 0 ? (
              <SinNada>Sin notas todavía.</SinNada>
            ) : (
              <ul>
                {c.notas.map((n) => (
                  <li key={n.id} className="emp-li">
                    <span>
                      {n.texto}
                      <small>{[n.autor?.name, cuando(n.createdAt)].filter(Boolean).join(', ')}</small>
                    </span>
                    {puede.notaEliminar ? (
                      <Ir href={direccion(ruta, { ver: 'nota', nota: n.id })} etiqueta={`Eliminar la nota: ${n.texto.slice(0, 40)}`}>
                        Eliminar nota
                      </Ir>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </Tarjeta>
        </>
      ) : null}
      {pestana === 'ajustes' ? (
        <div className="emp-cols">
          <Tarjeta id="cliente-limpieza" titulo="Limpieza contable">
            <p>Si este cliente es una cuenta de prueba, o sus cobros se registraron por error, anula aquí todas sus transacciones de una vez. Dejan de sumar en ganancias, cierres y reportes. Nada se borra: cada una queda anulada con su motivo.</p>
            <div className="emp-acciones">
              <Peligro href={ir(c.id, 'anular')}>Anular todas sus transacciones</Peligro>
            </div>
          </Tarjeta>
          {puede.esSuper ? (
            <Tarjeta id="cliente-peligro" titulo="Zona de peligro">
              <p>Elimina al cliente con sus membresías, códigos, visitas y datos personales. Las facturas de la empresa se conservan.</p>
              <div className="emp-acciones">
                <Peligro href={ir(c.id, 'eliminar')}>Eliminar cuenta</Peligro>
              </div>
            </Tarjeta>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

function NuevaNota({ clienteId }: { clienteId: string }) {
  const guardar: Accion = async (_, datos) => {
    'use server'
    datos.set('clienteId', clienteId)
    return agregarNotaCliente({}, datos)
  }
  return (
    <FormAccion accion={guardar} exito="Nota guardada." boton="Guardar" suave className="emp-escribir">
      <label className="emp-fl">
        <span className="sr-only">Nota del equipo</span>
        <Input name="texto" required maxLength={500} placeholder="Solo la ve tu equipo" autoComplete="off" />
      </label>
    </FormAccion>
  )
}

function Resumen({ c, miembro, puede, sePuedeRenovar, ahora, dinero, fecha, cuando }: Formato & { c: FichaDelCliente; miembro: Awaited<ReturnType<typeof getMiembro>>; puede: Permisos; sePuedeRenovar: boolean; ahora: Date; cuando: (d: Date) => string }) {
  const m = miembro?.m
  const porValidar = m && puede.pagos && (m.estado === 'PENDIENTE_PAGO' || m.estado === 'PENDIENTE' || (m.estado === 'ACTIVA' && m.planIdSolicitado)) ? m : null
  return (
    <div className="emp-cols">
      {m ? (
        <Tarjeta id="resumen-membresia" titulo="Membresía">
          <dl className="emp-lineas">
            <Dato etiqueta="Plan">
              {m.plan.nombre}, {selloDeMembresia(m, ahora).texto.toLowerCase()}
            </Dato>
            <Dato etiqueta="Vence">{m.fechaVencimiento ? fecha(m.fechaVencimiento) : 'Sin fecha'}</Dato>
            <Dato etiqueta={m.pagoConfirmado ? 'Pagó' : 'Por pagar'}>
              {dinero(m.montoPagado != null && m.pagoConfirmado ? Number(m.montoPagado) : m.plan.precio)}
              {m.pagoConfirmado ? `, ${m.metodoPago ? `${m.metodoPago.nombre}, ` : ''}confirmado` : ''}
            </Dato>
            <Dato etiqueta="Comprobante enviado por el cliente">{m.comprobanteUrl ? 'sí' : 'no'}</Dato>
            {m.comprobanteNota ? <Dato etiqueta="Lo que escribió">{m.comprobanteNota}</Dato> : null}
            {m.canceladaAlVencimiento ? <Dato etiqueta="No quiere seguir">Lo pidió el {fecha(m.canceladaAlVencimiento)}</Dato> : null}
          </dl>
          {m.rechazadoReason ? (
            <p className="emp-aviso" data-tono="mal">
              Motivo del rechazo: {m.rechazadoReason}
            </p>
          ) : null}
          <div className="emp-acciones">
            {m.comprobanteUrl ? <ComprobanteLink tipo="membresia" id={m.id} valor={m.comprobanteUrl} className="emp-cta emp-cta-claro" /> : null}
            {miembro?.comprobante ? <Ir href={ir(c.id, 'comprobante')}>Ver comprobante</Ir> : null}
            {sePuedeRenovar ? <Ir href={ir(c.id, 'renovar')}>Renovar</Ir> : null}
            {puede.plan ? <Ir href={ir(c.id, 'plan')}>Cambiar plan</Ir> : null}
            {puede.esSuper && m.fechaVencimiento ? <Ir href={ir(c.id, 'vence')}>Cambiar vencimiento</Ir> : null}
            {m.estado === 'ACTIVA' && puede.cancelar ? <Peligro href={ir(c.id, 'cancelar')}>Cancelar membresía</Peligro> : null}
          </div>
        </Tarjeta>
      ) : null}
      {porValidar ? (
        <Tarjeta id="resumen-pago" titulo="Pago por validar">
          <p>{porValidar.estado === 'PENDIENTE' ? 'Su membresía espera el pago.' : porValidar.estado === 'ACTIVA' ? `Pidió pasar a ${porValidar.planSolicitado?.nombre ?? 'otro plan'}.` : 'Envió su pago y espera respuesta.'}</p>
          <div className="emp-acciones">
            {porValidar.estado === 'PENDIENTE' ? (
              puede.confirmar ? <Ir href={ir(c.id, 'activar')} variante="default">Activar</Ir> : null
            ) : (
              <Ir href={direccion('/admin/pagos', { pago: `m_${porValidar.id}` })} variante="default">
                Revisar el pago
              </Ir>
            )}
          </div>
        </Tarjeta>
      ) : null}
      <Tarjeta id="resumen-visitas" titulo="Visitas recientes">
        {c.visits.length === 0 ? (
          <SinNada>Todavía no ha venido.</SinNada>
        ) : (
          <ul>
            {c.visits.map((v) => (
              <li key={v.id} className="emp-li">
                <span>
                  <b>{v.servicio}</b>
                  <small>{[cuando(v.fechaVisita), v.sucursal?.nombre, v.empleado?.name, v.vehiculo ? vehiculoEnTexto(v.vehiculo) : null].filter(Boolean).join(', ')}</small>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Tarjeta>
    </div>
  )
}

function Pagos({ id, tarjeta, comprobantes, dinero, cuando }: { id: string; tarjeta: CobroEnLinea[]; comprobantes: Awaited<ReturnType<typeof getComprobantesDeCliente>>; dinero: Formato['dinero']; cuando: (d: Date) => string }) {
  const imprimir = (venta: string, numero: string, ya: boolean) => (
    <Ir href={direccion(fichaDeCliente(id), { ver: 'factura', venta })} etiqueta={`${ya ? 'Reimprimir' : 'Imprimir'} el comprobante ${numero}`}>
      {ya ? 'Reimprimir' : 'Imprimir'}
    </Ir>
  )
  return (
    <>
      <Tarjeta id="pagos-tarjeta" titulo="Pagos con tarjeta en línea">
        {tarjeta.length === 0 ? (
          <SinNada>No ha pagado con tarjeta en la app ni en la web.</SinNada>
        ) : (
          <Tabla
            caption="Pagos con tarjeta en línea"
            claveDe={(r) => r.id}
            filas={tarjeta}
            columnas={[
              { clave: 'fecha', encabezado: 'Fecha', celda: (r) => cuando(r.creadoAt) },
              {
                clave: 'que',
                encabezado: 'Qué',
                celda: (r) => (
                  <>
                    {r.detalle}
                    <small className="emp-debajo">{r.formaDePago}</small>
                  </>
                ),
              },
              { clave: 'autorizacion', encabezado: 'Autorización', celda: (r) => r.autorizacion ?? 'Sin número' },
              { clave: 'monto', encabezado: 'Monto', alineacion: 'derecha', celda: (r) => dinero(r.monto) },
              { clave: 'estado', encabezado: 'Estado', celda: () => <Badge variant="success">Pagado</Badge> },
            ]}
          />
        )}
      </Tarjeta>
      <Tarjeta id="pagos-comprobantes" titulo="Comprobantes">
        {comprobantes.length === 0 ? (
          <SinNada>Todavía no tiene comprobantes.</SinNada>
        ) : (
          <Tabla
            caption="Comprobantes"
            claveDe={(t) => t.id}
            filas={comprobantes}
            columnas={[
              { clave: 'numero', encabezado: 'Nº', celda: (t) => t.numero },
              {
                clave: 'que',
                encabezado: 'Qué',
                celda: (t) => (
                  <>
                    {t.que}
                    <small className="emp-debajo">{cuando(t.cuando)}</small>
                  </>
                ),
              },
              { clave: 'monto', encabezado: 'Monto', alineacion: 'derecha', celda: (t) => dinero(t.monto) },
              { clave: 'imprimir', encabezado: 'Imprimir', soloLector: true, celda: (t) => (t.anulado ? <Badge variant="destructive">Anulado</Badge> : imprimir(t.id, t.numero, t.impresiones > 0)) },
            ]}
          />
        )}
      </Tarjeta>
    </>
  )
}

// ── Las pantallas que se abren desde la ficha ───────────────────────────────

export function CodigoQr({ c, volver, puedeEmitir }: { c: FichaDelCliente; volver: string; puedeEmitir: boolean }) {
  const m = c.memberships[0]
  const token = m?.qrTokens[0]?.token ?? c.qrTokens[0]?.token
  const conUsos = m && (m.plan.esIlimitado || m.lavadosRestantes + m.lavadosBonoRestantes > 0)
  const sePuede = puedeEmitir && !token && m?.estado === 'ACTIVA' && m.pagoConfirmado && conUsos && (m.fechaVencimiento == null || m.fechaVencimiento > new Date())
  const membershipId = m?.id ?? ''
  const emitir: Accion = async () => {
    'use server'
    const f = new FormData()
    f.set('membershipId', membershipId)
    return emitirQrMembresia({}, f)
  }
  return (
    <div className="emp-pantalla">
      <Cabecera titulo="Código QR" volver={volver} />
      <div className="emp-k emp-codigo">
        {token ? (
          <>
            <ReporteImprimible titulo={c.nombre} className="emp-codigo-hoja">
              <QRDisplay token={token} size={240} />
            </ReporteImprimible>
            <BotonImprimir />
          </>
        ) : (
          <>
            <h2>{c.nombre}</h2>
            <p>{m ? 'No tiene un código activo.' : 'No tiene membresía, y el código sale con ella.'}</p>
          </>
        )}
      </div>
      {sePuede ? (
        <FormAccion accion={emitir} exito="Código QR generado." boton="Generar QR" className="emp-form-suelto">
          <span className="sr-only">Generar el código de {c.nombre}</span>
        </FormAccion>
      ) : null}
    </div>
  )
}

export function EliminarNota({ c, nota, volver }: { c: FichaDelCliente; nota: string; volver: string }) {
  const n = c.notas.find((x) => x.id === nota)
  if (!n) notFound()
  const { id } = n
  const eliminar: Accion = async () => {
    'use server'
    const f = new FormData()
    f.set('notaId', id)
    return eliminarNotaCliente({}, f)
  }
  return (
    <div className="emp-pantalla">
      <Cabecera titulo={c.nombre} volver={volver} />
      <FormAccion accion={eliminar} exito="Nota eliminada." volver={volver} boton="Sí, eliminar" cancelar="No, volver" peligro>
        <h2>¿Eliminar nota?</h2>
        <p>{n.texto}</p>
      </FormAccion>
    </div>
  )
}

/** «Alargar vencimiento»: solo la administración de Membego. La fecha se elige, como hoy; también sirve para acortar. */
export function CambiarVencimiento({ membershipId, nombre, fechaInput, hoy, volver }: { membershipId: string; nombre: string; fechaInput: string; hoy: string; volver: string }) {
  const cambiar: Accion = async (_, datos) => {
    'use server'
    return ajustarVencimientoMembresia({ membershipId, fecha: String(datos.get('fecha') ?? ''), motivo: String(datos.get('motivo') ?? '') }).then((r) => ({ success: r.ok, error: r.error }))
  }
  return (
    <div className="emp-pantalla">
      <Cabecera titulo={`Cambiar el vencimiento de ${nombre}`} volver={volver} />
      <FormAccion accion={cambiar} exito="Vencimiento cambiado." volver={volver} boton="Guardar" cancelar="Cancelar">
        <p>Hoy vence el {hoy}.</p>
        <label className="emp-fl">
          Vence el
          <Input name="fecha" type="date" required defaultValue={fechaInput} />
        </label>
        <Motivo />
      </FormAccion>
    </div>
  )
}

export function AnularTodo({ id, nombre, volver }: { id: string; nombre: string; volver: string }) {
  const anular: Accion = async (_, datos) => {
    'use server'
    return anularTransaccionesCliente(id, String(datos.get('motivo') ?? ''))
  }
  return (
    <div className="emp-pantalla">
      <Cabecera titulo={nombre} volver={volver} />
      <FormAccion accion={anular} exito="Transacciones anuladas." volver={volver} boton="Sí, anular todas" cancelar="No, volver" peligro>
        <h2>¿Anular todas sus transacciones?</h2>
        <p>Dejan de sumar en ganancias, cierres y reportes. No se puede deshacer.</p>
        <Motivo />
      </FormAccion>
    </div>
  )
}

export function EliminarCuenta({ id, nombre, volver }: { id: string; nombre: string; volver: string }) {
  const eliminar: Accion = async (_, datos) => {
    'use server'
    datos.set('clienteId', id)
    return eliminarClienteGlobal({}, datos)
  }
  return (
    <div className="emp-pantalla">
      <Cabecera titulo={nombre} volver={volver} />
      <FormAccion accion={eliminar} exito="Cuenta eliminada." volver={RUTA_CLIENTES} boton="Sí, eliminar cuenta" cancelar="No, volver" peligro>
        <h2>¿Eliminar cuenta?</h2>
        <p>Se borran sus membresías, códigos, visitas y datos personales. Las facturas de la empresa se conservan. No se puede deshacer.</p>
        <label className="emp-fl">
          Escribe ELIMINAR para confirmar
          <Input name="confirmacion" required autoComplete="off" />
        </label>
      </FormAccion>
    </div>
  )
}

/** El comprobante de una renovación, leído del asiento que dejó. */
export function ComprobanteDeRenovacion({ r, volver, dinero, fecha }: Formato & { r: NonNullable<Awaited<ReturnType<typeof import('@/modules/membresias/comprobanteRenovacion').comprobanteRenovacion>>>; volver: string }) {
  const lineas: [string, React.ReactNode][] = [
    ['Cliente', r.cliente],
    ['Plan', r.plan],
    ['Período', r.desde && r.hasta ? `${fecha(r.desde)} al ${fecha(r.hasta)}` : 'No quedó registrado'],
    ['Usos', r.lavadosPlan == null ? 'Ilimitados' : r.lavadosPlan],
    ...(r.lavadosRegaloConservados > 0 ? ([['Regalos que conserva', r.lavadosRegaloConservados]] as [string, React.ReactNode][]) : []),
    ['Forma de pago', r.metodo],
    ...(r.referencia ? ([['Referencia', r.referencia]] as [string, React.ReactNode][]) : []),
    ...(r.atendidoPor ? ([['Atendió', r.atendidoPor]] as [string, React.ReactNode][]) : []),
    ['Total cobrado', dinero(r.monto)],
  ]
  return (
    <div className="emp-pantalla">
      <Cabecera titulo="Comprobante de renovación" texto={`${fecha(r.fecha)}, N.º ${r.id.slice(-10).toUpperCase()}`} volver={volver} />
      <Tarjeta id="renovacion" titulo={r.cliente}>
        <dl className="emp-lineas">
          {lineas.slice(1).map(([etiqueta, valor]) => (
            <Dato key={etiqueta} etiqueta={etiqueta}>
              {valor}
            </Dato>
          ))}
        </dl>
        <div className="emp-acciones">
          <BotonImprimir label="Imprimir comprobante" />
        </div>
      </Tarjeta>
      <ReporteImprimible soloPapel titulo="Comprobante de renovación" subtitulo={`N.º ${r.id.slice(-10).toUpperCase()}`} generadoEn={fecha(r.fecha)} pie="Conserva este comprobante. Ampara la renovación arriba descrita.">
        <LineasEnPapel lineas={lineas} />
      </ReporteImprimible>
    </div>
  )
}
