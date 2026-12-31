import type { ReactNode } from 'react'
import { Titulo } from '@/components/cliente/descubrir/Titulo'
import type { ComprobanteDePedido } from '@/modules/cliente/actividad'
import { cuentaDeFactura } from '@/modules/cliente/actividad-nucleo'
import { precioDePlan } from '@/modules/membresia/pantalla-nueva'
import { formatDateTime } from '@/lib/format'
import type { TicketPayload } from '@/modules/transacciones/ticket'
import { CopiarEnlace } from './CopiarEnlace'
import { ImprimirFactura } from './ImprimirFactura'
import { Datos, NegocioConLogo } from './piezas'

/** Dentro de la app lleva «volver»; quien abre el enlace no tiene a dónde. `enlace` = `null`: no se pudo preparar o ya se está viendo desde él. */
interface Donde {
  readonly volver?: string
  readonly enlace: string | null
}

function Hoja({ clave, titulo, volver, children }: { clave: string; titulo: string; volver?: string; children: ReactNode }) {
  return (
    <div className="ini des cue" data-sin-encabezado={clave}>
      <Titulo texto={titulo} volver={volver} />
      <div className="des-pad">{children}</div>
    </div>
  )
}

/** «Comprobante» de la demo: el de un pedido que la tienda ya cobró. */
export function ComprobanteNuevo({ c, volver, enlace }: { c: ComprobanteDePedido } & Donde) {
  return (
    <Hoja clave="comprobante" titulo="Comprobante" volver={volver}>
      <div className="act-papel" data-testid="comprobante">
        <NegocioConLogo negocio={c.negocio} />
        <b className="des-precio">{c.total}</b>
        <Datos
          compacto
          filas={[
            ['Número', c.numero],
            ['Fecha', c.fecha],
            ['Pagó', c.pago],
            ['Método', c.metodo],
            ['Estado', 'Pagado'],
          ]}
        />
      </div>
      <CopiarEnlace enlace={enlace} texto="Copiar enlace para compartir" />
    </Hoja>
  )
}

/** «Factura» de la demo. Al imprimir sale la hoja completa de siempre, con el código, quién atendió y las condiciones del negocio. */
export function FacturaNueva({ ticket, volver, enlace }: { ticket: TicketPayload } & Donde) {
  const cuenta = cuentaDeFactura(ticket)
  const dinero = (n: number) => precioDePlan(n, null)
  const { empresa, transaccion: t } = ticket
  const datos = [empresa.direccion, ticket.template.rnc ? `RNC ${ticket.template.rnc}` : null, empresa.telefono ? `Tel. ${empresa.telefono}` : null].filter(Boolean).join('. ')
  return (
    <Hoja clave="factura" titulo="Factura" volver={volver}>
      <div className="act-papel" data-testid="factura">
        <b className="act-empresa">{empresa.nombre}</b>
        {datos ? <span className="ini-mut">{datos}</span> : null}
        <Datos
          filas={[
            ['Factura', t.ticketNumero],
            ['Fecha', formatDateTime(t.fecha)],
            ['Cliente', t.cliente ?? null],
            ...cuenta.lineas.map((l) => [`${l.descripcion}, ${l.cantidad}`, dinero(l.importe)] as const),
            ['Subtotal', dinero(cuenta.subtotal)],
            ['Descuentos', dinero(cuenta.descuentos)],
          ]}
        />
        <p className="des-entre-filas act-total">
          <span>Total</span>
          <b className="ini-pr">{dinero(cuenta.total)}</b>
        </p>
      </div>
      <ImprimirFactura ticket={ticket} />
      <CopiarEnlace enlace={enlace} texto="Copiar enlace" claro />
    </Hoja>
  )
}
