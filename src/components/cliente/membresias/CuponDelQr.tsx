'use client'

import Link from 'next/link'
import { useState } from 'react'
import { QrCode } from 'lucide-react'
import { Hoja } from '@/components/cliente/carrito/Hojas'
import { QrDePedido } from '@/components/pedidos/QrDePedido'
import { Caja } from './piezas'

export interface CuponVisto {
  readonly pedidoId: string
  readonly code: string
  /** `null` = el QR venció; el código sigue valiendo y en el pedido se genera otro. */
  readonly imagen: string | null
  readonly titulo: string
  readonly negocio: string
  readonly sucursal: string
  readonly pagas: string
  readonly vence: string
}

/** Una oferta obtenida y sin usar. Su QR es el del pedido que la representa. */
export function CuponDelQr({ c }: { c: CuponVisto }) {
  const [abierto, setAbierto] = useState(false)
  return (
    <>
      <button type="button" className="des-c mem-cupon" onClick={() => setAbierto(true)}>
        <QrCode aria-hidden />
        <span className="des-x">
          <b>{c.titulo}</b>
          <span className="ini-mut">
            {c.negocio}, vence el {c.vence}
          </span>
        </span>
        <span className="ini-lnk">Mostrar</span>
      </button>
      {abierto ? (
        <Hoja titulo={c.titulo} centrado cerrar={() => setAbierto(false)}>
          <div className="ped-qr">
            <span className="ini-mut">{c.negocio}</span>
            {c.imagen ? (
              <QrDePedido src={c.imagen} alt={`QR de ${c.titulo}`} />
            ) : (
              <Link href={`/cliente/pedidos/${c.pedidoId}`} className="ini-pill">
                Generar el QR
              </Link>
            )}
            <b>{c.code}</b>
            <span className="ini-mut">Muéstralo en el negocio antes del {c.vence}</span>
          </div>
          <Caja
            titulo="Condiciones"
            filas={[
              ['Sirve en', `${c.negocio}, ${c.sucursal}`],
              ['Pagas', c.pagas],
              ['Usos', 'Una vez'],
            ]}
          />
        </Hoja>
      ) : null}
    </>
  )
}
