import Link from 'next/link'
import { Bell, Clock, Gift, List, Star } from 'lucide-react'
import { SigueMirando } from '@/components/cliente/carrito/pagar/SigueMirando'
import { ATAJOS_DE_CUENTA, cuantos, textoDelAhorro } from '@/modules/cliente/cuenta-nucleo'
import type { miPedidoAbierto, ResumenDeCuenta } from '@/modules/cliente/cuenta-nueva'
import { ESTADO_PARA_EL_CLIENTE } from '@/modules/orders/formato'

const ICONOS = [Clock, Gift, Star, List]

/** «Cuenta» de la demo. La mesa reservada no sale: las reservas de mesa llegan en otra fase. */
export function CuentaNueva({ nombre, resumen, pedido, quien }: { nombre: string; resumen: ResumenDeCuenta; pedido: Awaited<ReturnType<typeof miPedidoAbierto>>; quien: string }) {
  const ahorro = resumen.ahorro ? textoDelAhorro(resumen.ahorro) : null
  const estado = pedido ? ESTADO_PARA_EL_CLIENTE[pedido.status] : null
  const tarjetas = [
    { href: '/cliente/pedidos', titulo: 'Mis pedidos', nota: resumen.pedidos === null ? null : `${resumen.pedidos} en total` },
    { href: '/mis-membresias', titulo: 'Membresías', nota: cuantos(resumen.membresias, 'activa', 'activas') },
    { href: '/cliente/mis-promociones', titulo: 'Mis beneficios', nota: resumen.beneficios === null ? null : `${resumen.beneficios} por usar` },
    // Aquí también caben promociones y excursiones: «guardado» dice la verdad de las tres.
    { href: '/cliente/guardados', titulo: 'Guardados', nota: cuantos(resumen.guardados, 'guardado', 'guardados') },
  ]
  return (
    <div className="ini des cue" data-sin-encabezado="cuenta">
      <div className="des-tit cue-hola">
        <h1>Hola, {nombre}</h1>
        <Link href="/cliente/novedades" className="des-ico" aria-label="Avisos">
          <Bell aria-hidden />
        </Link>
      </div>
      <div className="des-pad">
        {ahorro ? (
          <Link href="/cliente/cupones" className="cue-ahorro" data-testid="cuenta-ahorro">
            <span>Este año has ahorrado</span>
            <b className="des-precio">{ahorro}</b>
            <span className="cue-chica">En los pedidos que ya recibiste</span>
          </Link>
        ) : null}
        {pedido && estado ? (
          <Link href={`/cliente/pedidos/${pedido.id}`} className="des-c">
            <span className="des-entre-filas">
              <b>Tu pedido de {pedido.negocio}</b>
              <span className="ini-lnk">Seguir</span>
            </span>
            <span className="ped-estado" data-tono={estado.tono}>
              {estado.texto}
            </span>
          </Link>
        ) : null}
        <ul className="cue-dos">
          {tarjetas.map((t) => (
            <li key={t.href}>
              <Link href={t.href} className="des-c">
                <b>{t.titulo}</b>
                {t.nota ? <span className="ini-mut">{t.nota}</span> : null}
              </Link>
            </li>
          ))}
        </ul>
        <ul className="cue-atajos">
          {ATAJOS_DE_CUENTA.map((a, i) => {
            const Icono = ICONOS[i]!
            return (
              <li key={a.href}>
                <Link href={a.href}>
                  <Icono aria-hidden />
                  {a.titulo}
                </Link>
              </li>
            )
          })}
        </ul>
      </div>
      <SigueMirando titulo="Para ti" quien={quien} comprados={[]} />
    </div>
  )
}
