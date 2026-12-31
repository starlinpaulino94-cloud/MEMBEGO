'use client'

import { useState } from 'react'
import { Hoja } from '@/components/cliente/carrito/Hojas'
import { formulario, useAccion } from '@/components/cliente/membresias/usarAccion'
import { QrDePedido } from '@/components/pedidos/QrDePedido'
import { Button } from '@/components/ui/button'
import { cancelarCompraCliente } from '@/modules/promociones/compraActions'
import { enviarTransferencia } from '@/modules/regalos/actions'
import { ParaQuien, type Recibe } from './ParaQuien'

/** «Usar ahora»: el código solo, grande y centrado, para enseñarlo en el mostrador. */
export function UsarAhora({ titulo, negocio, qr }: { titulo: string; negocio: string; qr: string }) {
  const [abierta, setAbierta] = useState(false)
  return (
    <>
      <Button className="des-cta" onClick={() => setAbierta(true)}>
        Usar ahora
      </Button>
      {abierta ? (
        <Hoja titulo={titulo} centrado cerrar={() => setAbierta(false)}>
          <p className="gan-centrado">Preséntalo en {negocio}</p>
          <div className="ped-qr">
            <QrDePedido src={qr} alt={`Tu código QR de ${titulo}`} />
          </div>
          <p className="des-aviso des-amarillo gan-centrado">Este código sirve una vez</p>
          <p className="ini-mut des-texto gan-centrado">No lo compartas.</p>
        </Hoja>
      ) : null}
    </>
  )
}

/** «Regalar a alguien» desde el beneficio: uno de sus usos, a quien la persona diga. */
export function RegalarEste({ titulo, compraId, quedan, plazo }: { titulo: string; compraId: string; quedan: number; plazo: string }) {
  const { ocupado, hacer, router } = useAccion()
  const [abierta, setAbierta] = useState(false)
  const [recibe, setRecibe] = useState<Recibe | null>(null)
  const cerrar = () => {
    setAbierta(false)
    setRecibe(null)
  }
  return (
    <>
      <Button className="des-cta des-claro" onClick={() => setAbierta(true)}>
        Regalar a alguien
      </Button>
      {abierta ? (
        <Hoja titulo={`Regalar ${titulo}`} cerrar={cerrar}>
          <form
            className="ped-formulario"
            onSubmit={(e) => {
              e.preventDefault()
              if (recibe) hacer(() => enviarTransferencia({}, formulario({ origen: 'COMPRA', origenId: compraId, usos: '1', ...recibe })), 'Regalo enviado', () => router.push('/cliente/regalos?ver=enviados'))
            }}
          >
            {quedan > 1 ? <p>Regalas 1 de tus {quedan} usos.</p> : null}
            <ParaQuien sinCuenta alCambiar={setRecibe} />
            <Button type="submit" className="des-cta" loading={ocupado} disabled={!recibe || ocupado}>
              Enviar regalo
            </Button>
            <p className="ini-mut des-texto">Si no lo acepta en {plazo}, vuelve a tu cuenta.</p>
          </form>
        </Hoja>
      ) : null}
    </>
  )
}

export function CancelarCompra({ compraId }: { compraId: string }) {
  const { ocupado, hacer, router } = useAccion()
  const [abierta, setAbierta] = useState(false)
  const cerrar = () => setAbierta(false)
  return (
    <>
      <button type="button" className="des-cta car-rojo" onClick={() => setAbierta(true)}>
        Cancelar compra
      </button>
      {abierta ? (
        <Hoja titulo="¿Cancelar esta compra?" cerrar={cerrar}>
          <div className="ped-formulario">
            <p>Podrás volver a pedirla mientras siga disponible.</p>
            <Button className="des-cta car-rojo" loading={ocupado} disabled={ocupado} onClick={() => hacer(() => cancelarCompraCliente(compraId), 'Compra cancelada', () => router.push('/cliente/mis-promociones'))}>
              Sí, cancelar
            </Button>
            <button type="button" className="des-cta des-claro" onClick={cerrar}>
              No, dejarla
            </button>
          </div>
        </Hoja>
      ) : null}
    </>
  )
}
