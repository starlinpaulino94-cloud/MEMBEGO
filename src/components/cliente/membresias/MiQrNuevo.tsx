import Link from 'next/link'
import { Avatar } from '@/components/cliente/inicio-nuevo/TarjetaPortada'
import { Titulo } from '@/components/cliente/descubrir/Titulo'
import { QrDePedido } from '@/components/pedidos/QrDePedido'
import { precioCorto } from '@/modules/home/inicio-nuevo'
import type { CodigoQr, CuponPorUsar, MembresiaMia } from '@/modules/membresia/mis-membresias-nuevo'
import { fechaCorta, notaDePago } from '@/modules/membresia/pantalla-nueva'
import { CuponDelQr } from './CuponDelQr'

/** Por qué una membresía que se pidió por su enlace no tiene código que enseñar, y a dónde ir. */
function SinCodigo({ m }: { m: MembresiaMia }) {
  const vencida = m.grupo === 'vencida'
  return (
    <Link href={vencida ? `/cliente/planes/${m.planId}` : `/membresia/${m.id}`} className="des-c des-plan">
      <Avatar nombre={m.negocio.nombre} logo={m.negocio.logo} color={m.negocio.color} />
      <span className="des-x">
        <b>{m.negocio.nombre}</b>
        <span className="ini-mut">
          {m.plan}, {vencida ? (m.vence ? `venció el ${fechaCorta(m.vence)}` : 'vencida') : m.grupo === 'pendiente' ? notaDePago(m.estado).toLowerCase() : 'cancelada'}
        </span>
      </span>
      <span className="ini-lnk">{vencida ? 'Renovar' : 'Ver'}</span>
    </Link>
  )
}

/** «Mi QR» de la demo: el código de cada membresía activa y, debajo, los cupones sin usar. */
export function MiQrNuevo({ membresias, codigos, pedida, cupones }: { membresias: readonly MembresiaMia[]; codigos: ReadonlyMap<string, CodigoQr>; pedida: MembresiaMia | null; cupones: readonly CuponPorUsar[] }) {
  return (
    <div className="ini des mem-vio" data-sin-encabezado="qr">
      <Titulo texto="Mi QR" />
      <div className="des-pad">
        {pedida ? <SinCodigo m={pedida} /> : null}
        {membresias.map((m) => {
          const codigo = codigos.get(m.id)
          return (
            <section key={m.id} className="ped-qr mem-boleto" aria-label={`${m.plan} de ${m.negocio.nombre}`}>
              <div className="mem-talon">
                <Avatar nombre={m.negocio.nombre} logo={m.negocio.logo} color={m.negocio.color} />
                <span className="des-x">
                  <b>{m.negocio.nombre}</b>
                  <span className="ini-mut">{m.plan}</span>
                </span>
              </div>
              {m.usos.agotada ? (
                <b>Ya usaste todo este mes</b>
              ) : codigo ? (
                <QrDePedido src={codigo.imagen} alt={`Tu código QR de ${m.negocio.nombre}`} />
              ) : (
                <p>No pudimos preparar tu código. Vuelve a abrir esta pantalla.</p>
              )}
              <b className="ini-pr">{m.usos.frase}</b>
              {m.usos.agotada ? (
                <Link href={`/membresia/${m.id}`} className="ini-lnk">
                  Ver detalle
                </Link>
              ) : (
                <span className="ini-mut">Muéstralo al llegar al negocio</span>
              )}
            </section>
          )
        })}
        {membresias.length === 0 && !pedida ? (
          <section className="ped-qr">
            <b>Todavía no tienes una membresía</b>
            <Link href="/cliente/planes?todos=1" className="ini-pill">
              Ver planes
            </Link>
          </section>
        ) : null}

        <h2 className="des-sec">Tus cupones</h2>
        {cupones.map((c) => (
          <CuponDelQr
            key={c.pedidoId}
            c={{ pedidoId: c.pedidoId, code: c.code, imagen: c.imagen, titulo: c.titulo, negocio: c.negocio, sucursal: c.sucursal, pagas: precioCorto(c.pagas, c.moneda), vence: fechaCorta(c.vence) }}
          />
        ))}
        {cupones.length === 0 ? <p>No tienes cupones sin usar.</p> : null}
      </div>
    </div>
  )
}
