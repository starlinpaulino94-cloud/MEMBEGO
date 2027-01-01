import { FotoProducto } from '@/components/cliente/inicio-nuevo/FotoProducto'
import { AccionPedido } from '@/components/admin/inicio-nuevo/AccionPedido'
import { tonoDelPedido } from '@/components/admin/inicio-nuevo/PedidosPorAtender'
import { Dato, Fila, Ir, Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { ComprobanteLink } from '@/components/pagos/ComprobanteLink'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { formatMoneyExacto } from '@/lib/format'
import { siguientePaso } from '@/modules/admin/resumen/inicio-nuevo-nucleo'
import { leerNotaDelPedido } from '@/modules/checkout/domain'
import { ESTADOS_AJUSTABLES, ESTADOS_CANCELABLES, ESTADOS_CON_PAGO_REGISTRABLE } from '@/modules/orders/domain'
import { cuandoCorto, ESTADO_PARA_EL_CLIENTE, ETIQUETA_CANAL, ETIQUETA_EVENTO, ETIQUETA_METODO, ETIQUETA_NIVEL, ETIQUETA_ORIGEN } from '@/modules/orders/formato'
import type { DetallePedido } from '@/modules/orders/queries'
import { waLink } from '@/modules/pagos/colasMezcla'
import { Cabecera } from '../piezas'
import { ImprimirFilas } from '../ImprimirFilas'
import { FormulariosDelPedido, type VistaDelPedido } from './FormulariosDelPedido'

const RUTA = '/admin/pedidos-membego'

export interface PermisosDelPedido {
  gestionar: boolean
  cancelar: boolean
  reembolsar: boolean
  escanear: boolean
}

const de = <K extends string>(tabla: Record<K, string>, clave: string) => tabla[clave as K] ?? clave
const objeto = (v: unknown) => (typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : {})

export function PedidoNuevo({
  p,
  vista,
  permisos,
  negocio,
  idioma,
  ahora,
  oferta,
  comision,
}: {
  p: DetallePedido
  vista: VistaDelPedido | 'imprimir' | null
  permisos: PermisosDelPedido
  negocio: string
  idioma: string
  ahora: Date
  oferta: string | null
  /** Lo que cobró MembeGo por este pedido. Mientras no se entrega no hay ninguna. */
  comision: string | null
}) {
  const ficha = `${RUTA}/${p.id}`
  const dinero = (monto: string) => formatMoneyExacto(monto, { moneda: p.currency, idioma })
  const nota = leerNotaDelPedido(p.notes)
  const puede = {
    ajuste: permisos.gestionar && ESTADOS_AJUSTABLES.includes(p.status),
    cobro: permisos.gestionar && ESTADOS_CON_PAGO_REGISTRABLE.includes(p.status),
    cancelar: permisos.cancelar && ESTADOS_CANCELABLES.includes(p.status),
    reembolso: permisos.reembolsar && p.status === 'COMPLETED',
  }

  if (vista === 'imprimir') {
    const filas: [string, string][] = [
      ['Pedido', p.code],
      ['Fecha', cuandoCorto(p.createdAt, ahora)],
      ['Cliente', p.cliente.nombre],
      ['Recoge en', p.sucursal.nombre],
      ...p.lineas.map((l): [string, string] => [`${l.quantity} x ${l.description}`, dinero(l.lineTotal)]),
      ...cuentas(p).map(([nombre, monto]): [string, string] => [nombre, dinero(monto)]),
      ['Total', dinero(p.total)],
      ['Pago', p.pago ? `${de(ETIQUETA_METODO, p.pago.method)}, ${dinero(p.pago.amount)}` : 'Sin registrar'],
      ...(nota.recado ? [['Nota del cliente', nota.recado] as [string, string]] : []),
    ]
    return (
      <div className="emp-pantalla">
        <Cabecera titulo="Vista previa del pedido" volver={ficha} />
        <ImprimirFilas negocio={negocio} filas={filas} />
        <Tarjeta id="pedido-papel" titulo={negocio}>
          <dl className="emp-lineas">
            {filas.map(([nombre, valor], i) => (
              <Dato key={i} etiqueta={nombre}>
                {valor}
              </Dato>
            ))}
          </dl>
        </Tarjeta>
      </div>
    )
  }

  if (vista && puede[vista]) {
    return (
      <div className="emp-pantalla">
        <FormulariosDelPedido vista={vista} pedidoId={p.id} codigo={p.code} moneda={p.currency} total={p.total} ajuste={p.adjustment} totalEscrito={dinero(p.total)} conInventario={p.lineas.some((l) => l.controlaInventario)} volver={ficha} />
      </div>
    )
  }

  const paso = siguientePaso(p.status)
  const principal =
    paso === 'entregar' ? (
      permisos.escanear ? (
        <Button asChild className="emp-cta">
          <a href="/admin/scanner">Entregar con su QR</a>
        </Button>
      ) : null
    ) : paso && permisos.gestionar ? (
      <AccionPedido principal pedidoId={p.id} codigo={p.code} paso={paso} />
    ) : null
  const escribir = waLink(p.cliente.telefono) ?? (p.cliente.email ? `mailto:${p.cliente.email}` : null)
  const acciones = [
    permisos.gestionar && p.status === 'AWAITING_MERCHANT' ? <AccionPedido key="aceptar" pedidoId={p.id} codigo={p.code} paso="aceptar" /> : null,
    permisos.gestionar && (p.status === 'AWAITING_MERCHANT' || p.status === 'IN_PROGRESS') ? <AccionPedido key="listo" pedidoId={p.id} codigo={p.code} paso="listo" /> : null,
    puede.ajuste ? <Ir key="ajuste" href={`${ficha}?ver=ajuste`}>Ajustar el monto</Ir> : null,
    puede.cobro ? <Ir key="cobro" href={`${ficha}?ver=cobro`}>Registrar el pago</Ir> : null,
    puede.cancelar ? <Peligro key="cancelar" href={`${ficha}?ver=cancelar`}>Cancelar el pedido</Peligro> : null,
    puede.reembolso ? <Ir key="reembolso" href={`${ficha}?ver=reembolso`}>Reembolsar</Ir> : null,
  ].filter(Boolean)
  const quien = (accion: string) => p.eventos.find((e) => e.accion === accion)?.por
  const pasos: [string, Date | null, string | null | undefined][] = [
    ['Pedido creado', p.createdAt, null],
    ['Aceptado por la empresa', p.acceptedAt, quien('ORDER_ACCEPTED')],
    ['Marcado listo, QR emitido', p.readyAt, quien('ORDER_READY')],
    ['Completado, QR escaneado', p.completedAt, quien('ORDER_COMPLETED')],
  ]
  const sello = ESTADO_PARA_EL_CLIENTE[p.status]
  const fin = p.status === 'CANCELLED' ? { texto: 'Cancelado', cuando: p.cancelledAt, motivo: p.cancelReason } : p.status === 'REFUNDED' ? { texto: 'Reembolsado', cuando: p.refundedAt, motivo: p.refundReason } : null

  return (
    <div className="emp-pantalla">
      <Cabecera titulo={`Pedido ${p.code}`} volver={RUTA}>
        <Ir href={`${ficha}?ver=imprimir`}>Imprimir</Ir>
        <Badge variant={tonoDelPedido(p.status)}>{sello.texto}</Badge>
      </Cabecera>
      {fin ? (
        <p className="emp-aviso" data-tono="mal">
          {fin.texto}
          {fin.cuando ? ` ${enFrase(cuandoCorto(fin.cuando, ahora))}` : ''}.{fin.motivo ? ` Motivo: ${fin.motivo}` : ''}
        </p>
      ) : null}
      <div className="emp-cols">
        <Tarjeta id="pedido-lleva" titulo="Qué lleva">
          <ul aria-labelledby="pedido-lleva">
            {p.lineas.map((l) => (
              <li key={l.id} className="emp-li">
                <FotoProducto src={l.imagen} nombre={l.description} sizes="49px" className="emp-mini" />
                <span>
                  <b>{l.description}</b>
                  <small>Cantidad: {l.quantity}</small>
                </span>
                <b>{dinero(l.lineTotal)}</b>
              </li>
            ))}
          </ul>
          <dl className="emp-lineas">
            {cuentas(p).map(([nombre, monto]) => (
              <Dato key={nombre} etiqueta={nombre}>
                {dinero(monto)}
              </Dato>
            ))}
            <div className="emp-dato emp-total">
              <dt>Total</dt>
              <dd>{dinero(p.total)}</dd>
            </div>
          </dl>
        </Tarjeta>
        <Tarjeta id="pedido-cliente" titulo={p.cliente.nombre}>
          <p>Recoge en {p.sucursal.nombre}</p>
          <p>{p.pago ? `Pagó con ${de(ETIQUETA_METODO, p.pago.method).toLowerCase()}` : nota.pago === 'transferencia' ? 'Pagará por transferencia' : nota.pago === 'recoger' ? 'Pagará al recoger' : 'Pago sin registrar'}</p>
          {p.comprobante ? <ComprobanteLink tipo="pedido-tienda" id={p.id} valor={p.comprobante.ruta} className="emp-cta emp-cta-claro" etiqueta="Ver comprobante de pago" /> : null}
          {principal}
          {puede.cancelar && p.status === 'AWAITING_MERCHANT' ? (
            <Button asChild variant="destructive" className="emp-cta" data-peligro>
              <a href={`${ficha}?ver=cancelar`}>Rechazar</a>
            </Button>
          ) : null}
          {escribir ? (
            <Button asChild variant="secondary" className="emp-cta">
              <a href={escribir} {...(escribir.startsWith('https') ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
                Escribirle
              </a>
            </Button>
          ) : null}
        </Tarjeta>
      </div>
      <div className="emp-cols">
        <Tarjeta id="pedido-progreso" titulo="Progreso del pedido">
          <ul aria-labelledby="pedido-progreso">
            {pasos.map(([titulo, cuando, por]) => (
              <Fila
                key={titulo}
                titulo={titulo}
                detalle={cuando ? [cuandoCorto(cuando, ahora), por ? `atendió ${por}` : null].filter(Boolean).join(', ') : undefined}
                sello={cuando ? { texto: 'Completado', tono: 'success' } : fin ? undefined : { texto: 'Pendiente', tono: 'warning' }}
              />
            ))}
          </ul>
        </Tarjeta>
        <Tarjeta id="pedido-llego" titulo="Cómo llegó">
          <dl className="emp-lineas">
            <Dato etiqueta="Origen">{de(ETIQUETA_ORIGEN, p.origin)}</Dato>
            {p.atribucion ? <Dato etiqueta="Canal">{de(ETIQUETA_CANAL, p.atribucion.channel)}</Dato> : null}
            {oferta ? <Dato etiqueta="Oferta">{oferta}</Dato> : null}
            <Dato etiqueta="Código de referido">{p.atribucion?.referralCode ?? 'ninguno'}</Dato>
            {nota.recado ? <Dato etiqueta="Nota del cliente">{nota.recado}</Dato> : null}
          </dl>
          {oferta && p.atribucion?.promotionId ? (
            <span>
              <Ir href={`/admin/deals/${p.atribucion.promotionId}`}>Ver la oferta</Ir>
            </span>
          ) : null}
        </Tarjeta>
        <Tarjeta id="pedido-verificacion" titulo="Verificación">
          <dl className="emp-lineas">
            <Dato etiqueta="Nivel">{de(ETIQUETA_NIVEL, p.verificationLevel)}</Dato>
            <Dato etiqueta="Pago registrado">{p.pago ? [dinero(p.pago.amount), de(ETIQUETA_METODO, p.pago.method).toLowerCase(), p.pago.reference].filter(Boolean).join(', ') : 'Sin registrar'}</Dato>
            <Dato etiqueta="Base comisionable">{dinero(p.commissionableBase)}</Dato>
            <Dato etiqueta="Comisión">{comision ? dinero(comision) : paso ? 'Se calcula al entregar' : 'Sin comisión'}</Dato>
          </dl>
        </Tarjeta>
      </div>
      <div className="emp-cols">
        {acciones.length > 0 ? (
          <Tarjeta id="pedido-acciones" titulo="Acciones del pedido">
            <div className="emp-acciones">{acciones}</div>
          </Tarjeta>
        ) : null}
        {p.eventos.length ? <Tarjeta id="pedido-historia" titulo="Historia del pedido">
          <ol aria-labelledby="pedido-historia">
            {p.eventos.map((e) => {
              const antes = objeto(e.detalle.antes).total
              const despues = objeto(e.detalle.despues).total
              const por = e.por ?? (e.detalle.por === 'CLIENTE' ? p.cliente.nombre : 'MembeGo')
              const cambio = typeof antes === 'string' && typeof despues === 'string' ? `de ${dinero(antes)} a ${dinero(despues)}` : null
              const motivo = typeof e.detalle.motivo === 'string' && e.detalle.motivo ? e.detalle.motivo : null
              return <Fila key={e.id} titulo={ETIQUETA_EVENTO[e.accion] ?? 'Cambio en el pedido'} detalle={[por, enFrase(cuandoCorto(e.createdAt, ahora)), cambio, motivo].filter(Boolean).join(', ')} />
            })}
          </ol>
        </Tarjeta> : null}
      </div>
    </div>
  )
}

const enFrase = (t: string) => t.charAt(0).toLowerCase() + t.slice(1)

/** Lo que separa lo pedido del total: solo lo que existe en este pedido. */
function cuentas(p: DetallePedido): [string, string][] {
  const filas: [string, string][] = []
  if (Number(p.discount) !== 0) filas.push(['Descuento', `-${p.discount}`])
  if (Number(p.adjustment) !== 0) filas.push([p.adjustmentReason ? `Ajuste (${p.adjustmentReason})` : 'Ajuste', p.adjustment])
  if (Number(p.tax) !== 0) filas.push(['Impuestos', p.tax])
  return filas.length > 0 ? [['Subtotal', p.subtotal], ...filas] : []
}

/** Lo que no tiene vuelta atrás, en rojo y sin relleno, como en la demo. */
export function Peligro({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Ir href={href} variante="link">
      <span className="emp-peligro">{children}</span>
    </Ir>
  )
}
