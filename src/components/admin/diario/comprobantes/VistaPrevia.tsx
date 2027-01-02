import { Dato, Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { obtenerTicket } from '@/modules/transacciones/actions'
import { cuentaDeFactura } from '@/modules/cliente/actividad-nucleo'
import { Cabecera, SinNada } from '../piezas'
import { ImprimirComprobante } from './ImprimirComprobante'

/** «Vista previa de la factura» de la demo: lo que dice el comprobante y el botón de imprimirlo. */
export async function VistaPrevia({ id, impresiones, volver, dinero }: { id: string; impresiones: number; volver: string; dinero: (n: number) => string }) {
  const { ticket, error } = await obtenerTicket(id)
  if (!ticket) {
    return (
      <div className="emp-pantalla">
        <Cabecera titulo="Vista previa de la factura" volver={volver} />
        <Tarjeta>
          <SinNada>{error === 'No autorizado.' ? 'Tu puesto no puede imprimir comprobantes.' : (error ?? 'No se pudo abrir el comprobante.')}</SinNada>
        </Tarjeta>
      </div>
    )
  }
  const t = ticket.transaccion
  const cuenta = cuentaDeFactura(ticket)
  const fecha = new Intl.DateTimeFormat('es-DO', { timeZone: ticket.timeZone, day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(t.fecha))
  return (
    <div className="emp-pantalla">
      <Cabecera titulo="Vista previa de la factura" volver={volver} />
      <ImprimirComprobante ticket={ticket} yaImpreso={impresiones > 0} />
      <Tarjeta id="factura" titulo={ticket.empresa.nombre}>
        <dl className="emp-lineas">
          <Dato etiqueta="Comprobante">{t.ticketNumero}</Dato>
          <Dato etiqueta="Transacción">{t.codigo}</Dato>
          <Dato etiqueta="Fecha">{fecha}</Dato>
          {t.cliente ? <Dato etiqueta="Cliente">{t.cliente}</Dato> : null}
          {t.empleado ? <Dato etiqueta="Atendió">{t.empleado}</Dato> : null}
          {t.caja ? <Dato etiqueta="Caja">{t.caja}</Dato> : null}
          {ticket.esEntrega ? (
            <Dato etiqueta={t.servicio ?? t.promocion ?? t.beneficio ?? t.plan ?? 'Entrega'}>Sin costo</Dato>
          ) : (
            <>
              {cuenta.lineas.map((l, i) => (
                <Dato key={i} etiqueta={l.cantidad > 1 ? `${l.cantidad} x ${l.descripcion}` : l.descripcion}>
                  {dinero(l.importe)}
                </Dato>
              ))}
              {cuenta.descuentos > 0 ? <Dato etiqueta="Descuento">-{dinero(cuenta.descuentos)}</Dato> : null}
              <Dato etiqueta="Subtotal">{dinero(cuenta.subtotal)}</Dato>
              <Dato etiqueta="Total">{dinero(cuenta.total)}</Dato>
            </>
          )}
          {ticket.metodoPago ? <Dato etiqueta="Método">{ticket.metodoPago}</Dato> : null}
          <Dato etiqueta="Impresiones">{impresiones > 0 ? `${impresiones}, la siguiente sale como copia` : 'Ninguna todavía'}</Dato>
        </dl>
      </Tarjeta>
    </div>
  )
}
