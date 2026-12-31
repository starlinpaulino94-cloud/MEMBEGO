import { BotonVolver } from '@/components/cliente/descubrir/PiezasDeFicha'
import { FotoProducto } from '@/components/cliente/inicio-nuevo/FotoProducto'
import { CheckoutCliente } from '@/components/supply-v2/checkout-cliente'
import { UsarBeneficio } from '@/components/supply-v2/usar-beneficio'
import { cuandoCorto } from '@/modules/orders/formato'
import { presentarCompra, SELLO_DE_BENEFICIO, SELLO_DE_COMPRA } from '@/modules/supply-v2/commerce/compras-nuevo'
import type { CompraCliente } from '@/modules/supply-v2/commerce/queries'

type Sesiones = ReadonlyMap<string, { id: string; nonce: string; expiresAt: Date }>
type Derecho = CompraCliente['derechos'][number]

const dia = (d: Date) => d.toLocaleDateString('es-DO', { day: 'numeric', month: 'short', timeZone: 'America/Santo_Domingo' })

function Beneficio({ d, conNombre, sesion }: { d: Derecho; conNombre: boolean; sesion: { id: string; nonce: string; expiresAt: Date } | null }) {
  const sello = SELLO_DE_BENEFICIO[d.status as keyof typeof SELLO_DE_BENEFICIO]
  // El cancelado no tiene nada más que decir que su sello, que ya está arriba.
  if (d.status === 'CANCELLED' && !conNombre) return null
  return (
    <section className="com-beneficio" aria-label={d.producto} data-testid="beneficio">
      {conNombre ? (
        <div className="des-entre-filas">
          <h2>{d.producto}</h2>
          <span className="ped-estado" data-tono={sello.tono} data-testid="derecho-estado">
            {sello.texto}
          </span>
        </div>
      ) : null}
      {d.status === 'ACTIVE' ? (
        <>
          {d.expiresAt ? <p className="ini-mut">Vence el {dia(d.expiresAt)}</p> : null}
          <UsarBeneficio entitlementId={d.id} proveedor={d.proveedor} sesionInicial={sesion} etiqueta="Usar ahora" />
        </>
      ) : null}
      {d.status === 'EXPIRED' && d.expiresAt ? <p className="ini-mut">Venció el {dia(d.expiresAt)}</p> : null}
      {d.status === 'REDEEMED' ? <p className="des-aviso des-bien">Ya lo usaste. Gracias por venir.</p> : null}
      {d.status === 'REDEEMED' && d.redencion ? (
        <p className="ini-mut" data-testid="beneficio-utilizado">
          {cuandoCorto(d.redencion.redeemedAt, new Date())}, {d.proveedor}
          {d.redencion.sucursal ? `, sucursal ${d.redencion.sucursal}` : ''}
        </p>
      ) : null}
    </section>
  )
}

/**
 * Una compra Membego con el marco de la demo (foto, hoja, negocio, sello y título). El detalle de un beneficio («Mis beneficios») es de la
 * fase 5: hasta entonces, usar el beneficio y pagar siguen siendo las piezas de siempre dentro de ese marco.
 */
export function CompraNueva({ compra, sesiones }: { compra: CompraCliente; sesiones: Sesiones }) {
  const { titulo, negocio, imagen } = presentarCompra(compra)
  const unico = compra.derechos.length === 1 ? compra.derechos[0] : null
  const sello = unico ? SELLO_DE_BENEFICIO[unico.status as keyof typeof SELLO_DE_BENEFICIO] : SELLO_DE_COMPRA[compra.status]
  return (
    <div className="ini des tie com" data-sin-encabezado="compra">
      <div className="tie-portada">
        <FotoProducto src={imagen} nombre={negocio} sizes="(min-width: 64rem) 40rem, 100vw" className="tie-banner" />
        <BotonVolver respaldo="/cliente/compras" className="des-ico des-bola tie-volver" />
      </div>
      <div className="des-hoja tie-hoja">
        <div className="des-entre-filas">
          <span className="ini-mut">{negocio}</span>
          <span className="ped-estado" data-tono={sello.tono} data-testid={unico ? 'derecho-estado' : 'estado-compra'}>
            {sello.texto}
          </span>
        </div>
        <h1>{titulo}</h1>
        <p className="ini-mut">Compra {compra.number}</p>
        {compra.derechos.map((d) => {
          const viva = sesiones.get(d.id)
          return <Beneficio key={d.id} d={d} conNombre={!unico} sesion={viva ? { id: viva.id, nonce: viva.nonce, expiresAt: viva.expiresAt } : null} />
        })}
        <CheckoutCliente compra={compra} sinDerechos />
      </div>
    </div>
  )
}
