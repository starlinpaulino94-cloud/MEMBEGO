import { Input } from '@/components/ui/input'
import { SelectNativo } from '@/components/ui/select-nativo'
import { Switch } from '@/components/ui/switch'
import { ajustarMontoPedido, cancelarPedidoComoEmpresa, reembolsarPedido, registrarPagoPedido } from '@/modules/orders/actions'
import { ETIQUETA_METODO } from '@/modules/orders/formato'
import { Cabecera } from '../piezas'
import { FormAccion, type Accion } from '../FormAccion'

export const VISTAS_DEL_PEDIDO = ['ajuste', 'cobro', 'cancelar', 'reembolso'] as const
export type VistaDelPedido = (typeof VISTAS_DEL_PEDIDO)[number]

const campo = (datos: FormData, nombre: string) => String(datos.get(nombre) ?? '').trim()
const numero = (escrito: string) => (escrito === '' ? NaN : Number(escrito.replace(',', '.')))

/** Las cuatro pantallas que salen de «Acciones del pedido». Las acciones son las de siempre: comprueban el permiso y el estado. */
export function FormulariosDelPedido({
  vista,
  pedidoId,
  codigo,
  moneda,
  total,
  totalEscrito,
  ajuste,
  conInventario,
  volver,
}: {
  vista: VistaDelPedido
  pedidoId: string
  codigo: string
  moneda: string
  total: string
  totalEscrito: string
  ajuste: string
  conInventario: boolean
  volver: string
}) {
  const ajustar: Accion = async (_, datos) => {
    'use server'
    const escrito = campo(datos, 'ajuste')
    const n = escrito === '' ? 0 : numero(escrito)
    if (!Number.isFinite(n)) return { error: 'Escribe el ajuste como número, por ejemplo -50 o 25.' }
    return ajustarMontoPedido({ pedidoId, ajuste: n, motivo: campo(datos, 'motivo') })
  }
  const cobrar: Accion = async (_, datos) => {
    'use server'
    const n = numero(campo(datos, 'monto'))
    if (!Number.isFinite(n) || n < 0) return { error: 'Escribe el monto cobrado como número.' }
    return registrarPagoPedido({ pedidoId, metodo: campo(datos, 'metodo'), monto: n, referencia: campo(datos, 'referencia') || null })
  }
  const cancelar: Accion = async (_, datos) => {
    'use server'
    return cancelarPedidoComoEmpresa({ pedidoId, motivo: campo(datos, 'motivo') })
  }
  const reembolsar: Accion = async (_, datos) => {
    'use server'
    return reembolsarPedido({ pedidoId, motivo: campo(datos, 'motivo'), devolverAlInventario: datos.get('devolver') === 'on' })
  }

  if (vista === 'cancelar') {
    return (
      <>
        <Cabecera titulo={`Pedido ${codigo}`} volver={volver} />
        <FormAccion accion={cancelar} exito="Pedido cancelado." volver={volver} boton="Sí, cancelar el pedido" cancelar="No, volver" peligro>
          <h2>¿Cancelar el pedido?</h2>
          <p>El cliente verá el motivo y su QR deja de valer.{conInventario ? ' Lo apartado vuelve a estar disponible.' : ''}</p>
          <Motivo />
        </FormAccion>
      </>
    )
  }
  if (vista === 'ajuste') {
    return (
      <>
        <Cabecera titulo="Ajustar el monto" volver={volver} />
        <FormAccion accion={ajustar} exito="Monto ajustado. El cliente debe confirmarlo de nuevo." volver={volver} boton="Guardar ajuste">
          <h2>Pedido {codigo}</h2>
          <label className="emp-fl">
            Ajuste en {moneda === 'DOP' ? 'RD$' : moneda}
            <Input name="ajuste" inputMode="decimal" autoComplete="off" placeholder="Ej: -50 rebaja, 25 recarga" defaultValue={Number(ajuste) === 0 ? '' : ajuste} />
          </label>
          <Motivo />
          <p className="emp-mut">Es el ajuste completo sobre lo pedido, no se suma al anterior; 0 lo quita. Hoy el pedido suma {totalEscrito}. El cliente tiene que confirmar el monto nuevo antes de la entrega.</p>
        </FormAccion>
      </>
    )
  }
  if (vista === 'cobro') {
    return (
      <>
        <Cabecera titulo="Registrar el pago" volver={volver} />
        <FormAccion accion={cobrar} exito="Pago registrado." volver={volver} boton="Registrar pago">
          <h2>Pedido {codigo}</h2>
          <div className="emp-dos">
            <label className="emp-fl">
              Monto en {moneda === 'DOP' ? 'RD$' : moneda}
              <Input name="monto" inputMode="decimal" autoComplete="off" required defaultValue={total} />
            </label>
            <label className="emp-fl">
              Método
              <SelectNativo name="metodo" defaultValue="CASH">
                {Object.entries(ETIQUETA_METODO).map(([valor, nombre]) => (
                  <option key={valor} value={valor}>
                    {nombre}
                  </option>
                ))}
              </SelectNativo>
            </label>
          </div>
          <label className="emp-fl">
            Referencia
            <Input name="referencia" maxLength={80} autoComplete="off" placeholder="Número de transferencia o voucher" />
          </label>
          <p className="emp-mut">Deja constancia de un pago hecho fuera de MembeGo; no mueve dinero.</p>
        </FormAccion>
      </>
    )
  }
  return (
    <>
      <Cabecera titulo="Reembolsar" volver={volver} />
      <FormAccion accion={reembolsar} exito="Pedido reembolsado." volver={volver} boton="Reembolsar">
        <h2>Pedido {codigo}</h2>
        <Motivo />
        {conInventario ? (
          <label className="emp-dato emp-interruptor">
            <span>Devolver lo vendido al inventario</span>
            <Switch name="devolver" />
          </label>
        ) : null}
        <p className="emp-mut">Deja constancia del reembolso; el dinero lo devuelves tú, fuera de MembeGo.</p>
      </FormAccion>
    </>
  )
}

export function Motivo({ etiqueta = 'Motivo', opcional }: { etiqueta?: string; opcional?: boolean }) {
  return (
    <label className="emp-fl">
      {etiqueta}
      <Input name="motivo" maxLength={300} autoComplete="off" required={!opcional} placeholder={opcional ? 'Opcional' : undefined} />
    </label>
  )
}
