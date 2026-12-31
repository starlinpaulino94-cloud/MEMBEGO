import Link from 'next/link'
import { Check } from 'lucide-react'
import { Pantalla } from '@/components/cliente/cuenta/piezas'
import { BotonVolver } from '@/components/cliente/descubrir/PiezasDeFicha'
import { Foto } from '@/components/cliente/inicio/Modulo'
import { BarraAlBajar } from '@/components/cliente/pedidos/BarraAlBajar'
import { QrDePedido } from '@/components/pedidos/QrDePedido'
import type { CuentaDeUsos } from '@/modules/membresia/pantalla-nueva'
import { CancelarPlan, CompartirQr, PonerLaPlaca, Renovacion, type DatosDeRenovacion } from './AccionesDeMembresia'
import { CancelarEstePago, FormasDePago, SeguirEnSuNegocio, type DatosDePago } from './PagoDelPlan'
import { Caja, Disponibles } from './piezas'

const ANCHO = '(min-width: 64rem) 40rem, 100vw'

export interface MembresiaVista {
  readonly id: string
  readonly planId: string
  readonly plan: string
  readonly negocio: string
  readonly foto: string | null
  readonly estado: { readonly texto: string; readonly tono: 'bien' | 'espera' | 'mal' }
  readonly activa: boolean
  readonly terminada: boolean
  readonly usos: CuentaDeUsos
  readonly qr: { readonly id: string; readonly token: string; readonly imagen: string } | null
  readonly dias: number | null
  readonly ilimitada: boolean
  readonly restantes: number
  readonly empezo: string | null
  readonly vence: string | null
  readonly precio: string
  readonly vehiculo: string | null
  readonly trae: readonly string[]
  readonly faltaPlaca: boolean
  readonly cambioPedido: { readonly plan: string; readonly enRevision: boolean } | null
  readonly noSeRenueva: boolean
  readonly renovacion: DatosDeRenovacion | null
  readonly visitas: readonly { readonly id: string; readonly servicio: string; readonly linea: string; readonly gasto: boolean }[]
}

/** El detalle de una membresía en la demo («Tu membresía»): portada, usos, código, datos, renovación y visitas. */
export function MembresiaNueva({ m, volver }: { m: MembresiaVista; volver: string }) {
  return (
    <div className="ini des tie ped cue mem-membresia" data-sin-encabezado="membresia">
      <div className="tie-portada ped-portada">
        {m.foto ? <Foto src={m.foto} nombre={m.plan} sizes={ANCHO} className="tie-banner" /> : null}
        <BotonVolver respaldo={volver} className="des-ico des-bola tie-volver" />
      </div>
      <BarraAlBajar texto={m.plan} />

      <div className="des-hoja tie-hoja">
        <div className="des-entre-filas">
          <span className="ini-mut">{m.negocio}</span>
          <span className="ped-estado" data-tono={m.estado.tono}>
            {m.estado.texto}
          </span>
        </div>
        <h1>{m.plan}</h1>
        {m.activa ? <Disponibles usos={m.usos} /> : null}
        {m.activa && m.usos.avance !== null ? (
          <span className="ini-barra mem-barra" aria-hidden>
            <i style={{ width: `${m.usos.avance}%` }} />
          </span>
        ) : null}
      </div>

      <div className="des-pad ped-cuerpo">
        {m.cambioPedido ? (
          <>
            <p className="des-aviso des-amarillo">
              {m.cambioPedido.enRevision ? `Estamos revisando tu pago para cambiar a ${m.cambioPedido.plan}.` : `Pediste cambiar a ${m.cambioPedido.plan}. Falta completar el pago.`} Mientras tanto usas tu plan de hoy.
            </p>
            <Link href={`/membresia/${m.id}?pagar=1`} className="des-cta">
              {m.cambioPedido.enRevision ? 'Ver tu pago' : 'Completar pago'}
            </Link>
          </>
        ) : null}
        {m.terminada ? (
          <>
            <p className="des-aviso des-amarillo">Tu membresía terminó. Renuévala para volver a usarla en {m.negocio}.</p>
            <Link href={`/cliente/planes/${m.planId}`} className="des-cta">
              Renovar
            </Link>
          </>
        ) : null}
        {m.faltaPlaca ? <PonerLaPlaca membershipId={m.id} /> : null}

        {!m.activa ? null : m.usos.agotada ? (
          <p className="des-aviso des-amarillo">Ya usaste todo este mes. Renueva para seguir usándola.</p>
        ) : m.qr ? (
          <section className="ped-qr mem-codigo" aria-label="Tu código">
            <QrDePedido src={m.qr.imagen} alt={`Tu código QR de ${m.negocio}`} />
            <span className="ini-mut">Muéstralo al llegar. Cada código sirve una vez.</span>
            <CompartirQr qr={m.qr} negocio={m.negocio} dias={m.dias} ilimitada={m.ilimitada} restantes={m.restantes} />
          </section>
        ) : (
          <p className="des-aviso des-amarillo">No pudimos preparar tu código. Vuelve a abrir esta pantalla.</p>
        )}

        <Caja
          titulo="Detalles"
          filas={[
            ['Empezó', m.empezo],
            [m.terminada ? 'Venció' : 'Vence', m.vence],
            ['Precio', m.precio],
            ['Vehículo', m.vehiculo],
          ]}
        />

        {m.trae.length > 0 ? (
          <>
            <h2 className="des-sec">Qué incluye</h2>
            <ul className="des-c des-condiciones">
              {m.trae.map((b) => (
                <li key={b}>
                  <Check aria-hidden />
                  {b}
                </li>
              ))}
            </ul>
          </>
        ) : null}

        {m.renovacion ? <Renovacion r={m.renovacion} /> : null}
        {m.noSeRenueva && m.activa ? <p className="des-aviso">Cancelaste este plan. Puedes usarlo{m.vence ? ` hasta el ${m.vence}` : ' hasta que venza'} y no se renueva.</p> : null}

        {m.visitas.length > 0 ? (
          <>
            <h2 className="des-sec">Visitas</h2>
            <ul className="des-c des-interruptores">
              {m.visitas.map((v) => (
                <li key={v.id}>
                  <span className="des-x">
                    <b>{v.servicio}</b>
                    <span className="ini-mut">{v.linea}</span>
                  </span>
                  {v.gasto ? <span className="ini-mut">-1</span> : null}
                </li>
              ))}
            </ul>
          </>
        ) : null}

        {m.activa ? (
          <>
            {m.cambioPedido ? null : (
              <Link href="/cliente/planes?todos=1" className="des-cta des-claro">
                Cambiar de plan
              </Link>
            )}
            {m.noSeRenueva ? null : <CancelarPlan membershipId={m.id} plan={m.plan} />}
          </>
        ) : null}
      </div>
    </div>
  )
}

export interface PagoVisto {
  readonly id: string
  readonly plan: string
  readonly negocio: string
  readonly foto: string | null
  readonly precio: string
  /** Lo que se descuenta, con su explicación: lo que no se usó del plan de hoy o la bienvenida. */
  readonly descuentos: readonly { readonly de: string; readonly es: string }[]
  readonly total: string
  readonly rechazo: string | null
  readonly esCambio: boolean
  readonly enRevision: { readonly referencia: string | null } | null
  readonly formas: DatosDePago | null
}

function FilaDelPlan({ p }: { p: PagoVisto }) {
  return (
    <div className="des-c des-plan">
      <Foto src={p.foto} nombre={p.plan} sizes="3.125rem" className="des-mini" />
      <span className="des-x">
        <b>{p.plan}</b>
        <span className="ini-mut">{p.negocio}</span>
      </span>
    </div>
  )
}

/** «Completar pago» de la demo, para una compra nueva y para un cambio de plan. */
export function CompletarPago({ p, volver }: { p: PagoVisto; volver: string }) {
  return (
    <Pantalla clave="completar-pago" titulo="Completar pago" volver={volver}>
      {p.rechazo ? <p className="des-aviso des-amarillo">Tu comprobante fue rechazado: {p.rechazo.replace(/\.+$/, '')}. Envía otro para activarlo.</p> : null}
      <FilaDelPlan p={p} />
      <dl className="des-c des-caja mem-total" aria-label="Lo que pagas">
        <div>
          <dt>Precio</dt>
          <dd>{p.precio}</dd>
        </div>
        {p.descuentos.map((d) => (
          <div key={d.de}>
            <dt>{d.de}</dt>
            <dd>-{d.es}</dd>
          </div>
        ))}
        <div>
          <dt>Total</dt>
          <dd className="ini-pr">{p.total}</dd>
        </div>
      </dl>
      {p.formas ? <FormasDePago d={p.formas} /> : <SeguirEnSuNegocio objetivo={{ membershipId: p.id }} negocio={p.negocio} pagar={p.enRevision ? 'otro' : '1'} />}
      <CancelarEstePago membershipId={p.id} esCambio={p.esCambio} />
    </Pantalla>
  )
}

/** «Tu pago» de la demo: el comprobante ya se envió y el negocio lo está mirando. */
export function PagoEnRevision({ p, volver }: { p: PagoVisto; volver: string }) {
  return (
    <Pantalla clave="tu-pago" titulo="Tu pago" volver={volver}>
      <Foto src={p.foto} nombre={p.plan} sizes={ANCHO} className="des-foto" />
      <h2 className="des-sec">Estamos revisando tu pago</h2>
      <p>{p.negocio} confirma la transferencia cuando la vea en su banco. Te avisamos aquí y se activa solo.</p>
      <Caja
        titulo={p.plan}
        filas={[
          ['Pagaste', p.total],
          ['Referencia', p.enRevision?.referencia],
          ['Estado', 'En revisión'],
        ]}
      />
      <Link href={volver} className="des-cta">
        Listo
      </Link>
      <Link href={`/membresia/${p.id}?pagar=otro`} className="des-cta des-claro">
        Enviar otro comprobante
      </Link>
      <CancelarEstePago membershipId={p.id} esCambio={p.esCambio} />
    </Pantalla>
  )
}
