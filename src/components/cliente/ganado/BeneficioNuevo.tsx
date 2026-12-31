import Link from 'next/link'
import { Pantalla } from '@/components/cliente/cuenta/piezas'
import { BotonVolver } from '@/components/cliente/descubrir/PiezasDeFicha'
import { Foto } from '@/components/cliente/inicio/Modulo'
import { FormasDePago, SeguirEnSuNegocio, type DatosDePago } from '@/components/cliente/membresias/PagoDelPlan'
import { BarraAlBajar } from '@/components/cliente/pedidos/BarraAlBajar'
import { QrDePedido } from '@/components/pedidos/QrDePedido'
import type { Estado } from '@/modules/cliente/ganado-nucleo'
import { CancelarCompra, RegalarEste, UsarAhora } from './AccionesDelBeneficio'

const ANCHO = '(min-width: 64rem) 40rem, 100vw'

export interface BeneficioVisto {
  readonly titulo: string
  readonly negocio: string
  readonly foto: string | null
  readonly estado: Estado
  readonly descripcion: string | null
  /** El QR ya dibujado. `null` = no hay nada que enseñar en el local. */
  readonly qr: string | null
  /** «Te quedan 2 de 3». */
  readonly usos: string | null
  readonly vence: string | null
  /** Lo que la persona tiene que saber antes de ir: su cita, el vehículo que falta o lo que se le abre después. */
  readonly cita: string | null
  readonly agendar: string | null
  readonly vehiculo: string | null
  readonly cadena: string | null
  /** Lo que se puede hacer cuando no hay código: usado, en revisión, terminado… */
  readonly aviso: { readonly texto: string; readonly tono: 'bien' | 'amarillo' } | null
  readonly pago: { readonly total: string; readonly href: string; readonly rechazo: string | null } | null
  readonly cancelar: string | null
  readonly regalar: { readonly compraId: string; readonly quedan: number; readonly plazo: string } | null
}

/** El detalle de un beneficio en la demo: portada, estado, código y lo que se puede hacer con él. */
export function BeneficioNuevo({ b, volver }: { b: BeneficioVisto; volver: string }) {
  return (
    <div className="ini des tie ped cue mem-membresia" data-sin-encabezado="beneficio">
      <div className="tie-portada ped-portada">
        {b.foto ? <Foto src={b.foto} nombre={b.titulo} sizes={ANCHO} className="tie-banner" /> : null}
        <BotonVolver respaldo={volver} className="des-ico des-bola tie-volver" />
      </div>
      <BarraAlBajar texto={b.titulo} />

      <div className="des-hoja tie-hoja">
        <div className="des-entre-filas">
          <span className="ini-mut">{b.negocio}</span>
          <span className="ped-estado" data-tono={b.estado.tono}>
            {b.estado.texto}
          </span>
        </div>
        <h1>{b.titulo}</h1>
        {b.descripcion ? <p>{b.descripcion}</p> : null}
      </div>

      <div className="des-pad ped-cuerpo">
        {b.aviso ? <p className={`des-aviso des-${b.aviso.tono}`}>{b.aviso.texto}</p> : null}
        {b.pago ? (
          <>
            {b.pago.rechazo ? <p className="des-aviso des-amarillo">Tu comprobante fue rechazado: {b.pago.rechazo}. Envía otro para activarlo.</p> : null}
            <p>
              Total a pagar: <b className="ini-pr">{b.pago.total}</b>
            </p>
            <Link href={b.pago.href} className="des-cta">
              Completar el pago
            </Link>
          </>
        ) : null}

        {b.vehiculo ? (
          <>
            <p className="des-aviso des-amarillo">Registra tu vehículo para usar este beneficio.</p>
            <Link href={b.vehiculo} className="des-cta des-claro">
              Registrar mi vehículo
            </Link>
          </>
        ) : null}
        {b.cita ? <p className="des-aviso">Tu cita: {b.cita}</p> : null}

        {b.qr ? (
          <>
            <section className="ped-qr mem-codigo" aria-label="Tu código">
              <QrDePedido src={b.qr} alt={`Tu código QR de ${b.titulo}`} />
              {b.usos ? <b className="ini-pr">{b.usos}</b> : null}
              {b.vence ? <span className="ini-mut">Vence el {b.vence}</span> : null}
            </section>
            <UsarAhora titulo={b.titulo} negocio={b.negocio} qr={b.qr} />
          </>
        ) : null}
        {b.cadena ? <p className="des-aviso">{b.cadena}</p> : null}
        {b.agendar ? (
          <Link href={b.agendar} className="des-cta des-claro">
            Agendar cita
          </Link>
        ) : null}
        {b.regalar ? <RegalarEste titulo={b.titulo} {...b.regalar} /> : null}
        {b.cancelar ? <CancelarCompra compraId={b.cancelar} /> : null}
      </div>
    </div>
  )
}

export interface PagoDeCompraVisto {
  readonly id: string
  readonly titulo: string
  readonly negocio: string
  readonly foto: string | null
  readonly total: string
  readonly rechazo: string | null
  /** `null` = es de un negocio que no es el activo: hay que pasar a él para pagar. */
  readonly formas: DatosDePago | null
}

/** «Completar pago» de la demo para un beneficio: las mismas formas de pago que una membresía. */
export function PagoDeCompra({ p }: { p: PagoDeCompraVisto }) {
  return (
    <Pantalla clave="completar-pago" titulo="Completar pago" volver={`/cliente/mis-promociones/${p.id}`}>
      {p.rechazo ? <p className="des-aviso des-amarillo">Tu comprobante fue rechazado: {p.rechazo}. Envía otro para activarlo.</p> : null}
      <div className="des-c des-plan">
        <Foto src={p.foto} nombre={p.titulo} sizes="3.0625rem" className="des-mini" />
        <span className="des-x">
          <b>{p.titulo}</b>
          <span className="ini-mut">{p.negocio}</span>
        </span>
      </div>
      <dl className="des-c des-caja mem-total">
        <div>
          <dt>Total</dt>
          <dd className="ini-pr">{p.total}</dd>
        </div>
      </dl>
      {p.formas ? <FormasDePago d={p.formas} /> : <SeguirEnSuNegocio objetivo={{ compraId: p.id }} negocio={p.negocio} pagar="1" />}
      <CancelarCompra compraId={p.id} />
    </Pantalla>
  )
}
