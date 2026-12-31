import { Suspense } from 'react'
import Link from 'next/link'
import { Foto } from '@/components/cliente/inicio/Modulo'
import { BotonVolver } from '@/components/cliente/descubrir/PiezasDeFicha'
import { Vitrina } from '@/components/cliente/descubrir/Vitrina'
import { FotoProducto } from '@/components/cliente/inicio-nuevo/FotoProducto'
import { QrDePedido } from '@/components/pedidos/QrDePedido'
import { masDelNegocio } from '@/modules/descubrir/datos'
import { leerNotaDelPedido } from '@/modules/checkout/domain'
import { precioCorto } from '@/modules/home/inicio-nuevo'
import type { DetalleMiPedido } from '@/modules/orders/cliente-queries'
import { cuandoCorto, ESTADO_PARA_EL_CLIENTE, ETIQUETA_METODO, motivoEnFrase, pasoActual, PASOS_PARA_EL_CLIENTE, TITULO_PARA_EL_CLIENTE } from '@/modules/orders/formato'
import type { getCuentasTransferencia } from '@/modules/pagos/metodosDisponibles'
import type { MiResenaInfo } from '@/modules/resenas/queries'
import { refDePedido } from '@/modules/transacciones/enlaceComprobante'
import { CancelarPedido, Calificar, ConfirmarMonto, CopiarCuenta, GenerarOtroQr, SubirComprobante } from './AccionesDelPedido'
import { BarraAlBajar } from './BarraAlBajar'

type Cuentas = Awaited<ReturnType<typeof getCuentasTransferencia>>
type Pedido = DetalleMiPedido

async function MasDelNegocio({ p }: { p: Pedido }) {
  return <Vitrina titulo={`Más de ${p.empresa.name}`} productos={await masDelNegocio(p.empresa.slug, p.lineas.map((l) => l.itemId))} />
}

/** El dinero de un pedido cancelado o devuelto. Solo se dice «no se te cobró nada» cuando de verdad no pudo moverse dinero. */
function Cerrado({ p }: { p: Pedido }) {
  if (p.status === 'REFUNDED') return <p>Este pedido se reembolsó.{p.refundReason ? ` Motivo: ${motivoEnFrase(p.refundReason)}.` : ''}</p>
  return (
    <p>
      Este pedido se canceló.{p.pagado || p.metodoPago === 'TRANSFER' ? '' : ' No se te cobró nada.'}
      {p.cancelReason ? ` Motivo: ${motivoEnFrase(p.cancelReason)}.` : ''}
    </p>
  )
}

function ComoTransferir({ p, cuentas }: { p: Pedido; cuentas: Cuentas }) {
  return (
    <section className="des-c ped-transferir" aria-labelledby="ped-transferir" data-testid="instrucciones-transferencia">
      <h2 id="ped-transferir">Cómo transferir</h2>
      <p>
        Transfiere <b>{precioCorto(p.total, p.currency)}</b> y escribe <b>{p.code}</b> como concepto.
      </p>
      {cuentas.length === 0 ? <p className="ini-mut">Este negocio no tiene cuentas publicadas ahora. Pregúntale por dónde transferir o paga al recoger.</p> : null}
      {cuentas.map((c) => (
        <div key={c.id}>
          <dl className="des-caja">
            <div>
              <dt>Banco</dt>
              <dd>{c.nombre}</dd>
            </div>
            {c.numeroCuenta ? (
              <div>
                <dt>Cuenta</dt>
                <dd>{[c.numeroCuenta, c.tipoCuenta?.toLowerCase()].filter(Boolean).join(', ')}</dd>
              </div>
            ) : null}
            {c.titular ? (
              <div>
                <dt>A nombre de</dt>
                <dd>{c.titular}</dd>
              </div>
            ) : null}
          </dl>
          {c.instrucciones ? <p className="ini-mut des-texto">{c.instrucciones}</p> : null}
          {c.numeroCuenta ? <CopiarCuenta numero={c.numeroCuenta} banco={cuentas.length > 1 ? c.nombre : null} /> : null}
        </div>
      ))}
    </section>
  )
}

function Dinero({ de, es, bueno }: { de: string; es: string; bueno?: boolean }) {
  return (
    <div className="car-renglon" data-bueno={bueno ? '' : undefined}>
      <dt>{de}</dt>
      <dd>{es}</dd>
    </div>
  )
}

function LoPedido({ p, ahora, faltaAceptar }: { p: Pedido; ahora: Date; faltaAceptar: boolean }) {
  const nota = leerNotaDelPedido(p.notes)
  const como = ['Recoge en la tienda', p.metodoPago ? ETIQUETA_METODO[p.metodoPago].toLowerCase() : nota.pago === 'recoger' ? 'pagas al recoger' : null].filter(Boolean).join(', ')
  const monto = (n: string) => precioCorto(n, p.currency)
  return (
    <section className="des-c ped-lineas" aria-label="Lo que pediste">
      <ul>
        {p.lineas.map((l) => (
          <li key={l.id} className="ped-linea">
            <FotoProducto src={l.imagen} nombre={l.nombre} sizes="3.0625rem" className="des-mini" />
            <span className="des-x">
              <b>{l.nombre}</b>
              <span className="ini-mut">
                Cantidad: {l.quantity}
                {l.opcion ? `, ${l.opcion}` : ''}
              </span>
            </span>
            <b>{monto((Number(l.unitPrice) * l.quantity).toFixed(2))}</b>
          </li>
        ))}
      </ul>
      <dl>
        {p.discount !== '0.00' ? <Dinero de={p.oferta ? p.oferta.titulo : 'Ofertas'} es={`-${monto(p.discount)}`} bueno /> : null}
        {p.adjustment !== '0.00' ? (
          <Dinero de={`Cambio de la tienda${p.adjustmentReason && !faltaAceptar ? `: ${motivoEnFrase(p.adjustmentReason)}` : ''}`} es={p.adjustment.startsWith('-') ? `-${monto(p.adjustment.slice(1))}` : monto(p.adjustment)} />
        ) : null}
        {p.tax !== '0.00' ? <Dinero de="Impuestos" es={monto(p.tax)} /> : null}
      </dl>
      {p.oferta?.estado === 'CLAIMED' ? <p className="ini-mut">Precio de oferta si lo recoges antes de: {cuandoCorto(p.oferta.venceEl, ahora)}</p> : null}
      {nota.recado ? <p className="ini-mut">Tu nota: {nota.recado}</p> : null}
      <p className="ped-total">
        <span className="ini-mut">{como}</span>
        <b className="ini-pr" data-testid="pedido-total">
          {monto(p.total)}
        </b>
      </p>
    </section>
  )
}

/** «Seguir un pedido» de la demo: en qué va, el QR para recogerlo, cómo transferir, qué se pidió y lo que se puede hacer ahora. */
export function PedidoNuevo({ p, cuentas, resena }: { p: Pedido; cuentas: Cuentas; resena: MiResenaInfo }) {
  const ahora = new Date()
  const estado = ESTADO_PARA_EL_CLIENTE[p.status]
  const cerrado = p.status === 'CANCELLED' || p.status === 'REFUNDED'
  const paso = cerrado ? 0 : Math.max(1, pasoActual(p.status))
  const cambioElTotal = p.adjustment !== '0.00'
  const faltaAceptarElCambio = cambioElTotal && p.puede.confirmar
  // Una sola opinión por tienda: si la escribió o la editó después de recoger este pedido, ya está dada.
  const yaOpino = !!resena.resena && !!p.completedAt && resena.resena.updatedAt >= p.completedAt

  return (
    <div className="ini des tie ped" data-sin-encabezado="pedido">
      <div className="tie-portada ped-portada">
        {p.empresa.bannerUrl ? <Foto src={p.empresa.bannerUrl} nombre={p.empresa.name} sizes="(min-width: 64rem) 40rem, 100vw" className="tie-banner" /> : null}
        <BotonVolver respaldo="/cliente/pedidos" className="des-ico des-bola tie-volver" />
      </div>
      <BarraAlBajar texto="Tu pedido" />

      <div className="des-hoja tie-hoja">
        <div className="des-entre-filas">
          <span className="ini-mut">
            Pedido {p.code}, {p.empresa.name}
          </span>
          <span className="ped-estado" data-tono={estado.tono}>
            {estado.texto}
          </span>
        </div>
        <h1>{TITULO_PARA_EL_CLIENTE[p.status]}</h1>
        {cerrado ? null : (
          <div className="ped-barras" aria-hidden>
            {PASOS_PARA_EL_CLIENTE.map((x, i) => (
              <i key={x} data-hecho={i < paso ? '' : undefined} />
            ))}
          </div>
        )}
      </div>

      <div className="des-pad ped-cuerpo">
        <div className="des-c">
          {cerrado ? (
            <Cerrado p={p} />
          ) : (
            <ol className="ped-pasos" aria-label="Progreso del pedido">
              {PASOS_PARA_EL_CLIENTE.map((x, i) => (
                <li key={x} data-hecho={i < paso ? '' : undefined} aria-current={i + 1 === paso ? 'step' : undefined}>
                  {x}
                </li>
              ))}
            </ol>
          )}
        </div>

        {p.status === 'READY' ? (
          <section className="ped-qr" aria-label="QR para recoger">
            {p.qrImagen ? <QrDePedido src={p.qrImagen} alt={`QR del pedido ${p.code}`} /> : <p>Este QR venció.</p>}
            <b>{p.code}</b>
            <span className="ini-mut">
              Muéstralo en {p.empresa.name}, sucursal {p.sucursal.nombre}
              {p.sucursal.direccion ? ` (${p.sucursal.direccion})` : ''}
            </span>
            {p.qrImagen && p.qrExpiresAt ? <span className="ini-mut">Vale hasta: {cuandoCorto(p.qrExpiresAt, ahora)}</span> : null}
            {p.puede.renovarQr ? <GenerarOtroQr pedidoId={p.id} /> : null}
          </section>
        ) : null}

        {faltaAceptarElCambio ? (
          <>
            <p className="des-aviso des-amarillo ped-cambio">
              La tienda cambió el total a {precioCorto(p.total, p.currency)}.{p.adjustmentReason ? ` Motivo: ${motivoEnFrase(p.adjustmentReason)}.` : ''}
            </p>
            <ConfirmarMonto pedidoId={p.id} total={p.total} texto="Confirmar monto" />
          </>
        ) : null}
        {p.confirmacion?.vigente && !cerrado ? <p className="des-aviso des-bien">{cambioElTotal ? 'Confirmaste el monto nuevo.' : 'Confirmaste este monto.'}</p> : null}

        {p.porTransferir && !faltaAceptarElCambio ? (
          p.comprobanteEnviado ? (
            <p className="des-aviso">Comprobante enviado. La tienda lo está revisando.</p>
          ) : (
            <>
              <ComoTransferir p={p} cuentas={cuentas} />
              {cuentas.length > 0 ? <SubirComprobante pedidoId={p.id} /> : null}
            </>
          )
        ) : null}

        <LoPedido p={p} ahora={ahora} faltaAceptar={faltaAceptarElCambio} />

        {p.status === 'COMPLETED' && p.pagado ? (
          <Link href={`/cliente/pagos/comprobante/${refDePedido(p.id)}`} className="ini-lnk act-ver">
            Ver comprobante
          </Link>
        ) : null}
        {p.status === 'COMPLETED' && resena.esCliente ? (
          yaOpino ? <p className="des-aviso des-bien">Gracias por tu opinión.</p> : <Calificar companyId={p.companyId} negocio={p.empresa.name} anterior={resena.resena ? { rating: resena.resena.rating, comment: resena.resena.comment } : null} />
        ) : null}
        {p.puede.confirmar && !cambioElTotal ? <ConfirmarMonto pedidoId={p.id} total={p.total} texto={`Confirmar el monto de ${precioCorto(p.total, p.currency)}`} claro /> : null}
        {p.puede.cancelar ? <CancelarPedido pedidoId={p.id} /> : null}
      </div>

      <Suspense fallback={null}>
        <MasDelNegocio p={p} />
      </Suspense>
    </div>
  )
}
