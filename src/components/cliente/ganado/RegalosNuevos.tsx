import Link from 'next/link'
import { Pantalla } from '@/components/cliente/cuenta/piezas'
import { Vacio } from '@/components/cliente/descubrir/ExplorarNuevo'
import { Caja } from '@/components/cliente/membresias/piezas'
import type { Estado } from '@/modules/cliente/ganado-nucleo'
import { CancelarRegalo } from './CancelarRegalo'
import { RegalosPorAceptar, type RegaloPorAceptar } from './RegalosPorAceptar'

export interface TarjetaDeRegalo {
  readonly id: string
  readonly de: string
  readonly saldo: string
  readonly negocio: string
  readonly codigo: string
  readonly mensaje: string | null
}

export interface RegaloDeLista {
  readonly id: string
  readonly titulo: string
  /** «Para Rosa J.» o «De Rosa J., AquaShine». */
  readonly linea: string
  readonly estado: Estado
  /** Cómo se paga cuando no es en la app: el código o la referencia que se dice en el negocio. */
  /** La frase y el código aparte, para que un código nunca se parta en dos líneas. */
  readonly comoPagar: { readonly antes: string; readonly codigo: string; readonly despues?: string } | null
  readonly pagar: string | null
  readonly cancelable: boolean
}

export interface RegalosVistos {
  readonly porAceptar: readonly RegaloPorAceptar[]
  readonly tarjetas: readonly TarjetaDeRegalo[]
  readonly recibidos: readonly RegaloDeLista[]
  readonly enviados: readonly RegaloDeLista[]
  /** El número con el que otros encuentran a la persona en ese negocio. */
  readonly numero: { readonly codigo: string; readonly negocio: string } | null
}

function Fila({ r }: { r: RegaloDeLista }) {
  return (
    <article className="des-c gan-fila">
      <span className="des-x">
        <b>{r.titulo}</b>
        <span className="ini-mut">{r.linea}</span>
        <span className="ped-estado" data-tono={r.estado.tono}>
          {r.estado.texto}
        </span>
        {r.comoPagar ? (
          <span className="gan-nota">
            {r.comoPagar.antes} <span className="whitespace-nowrap">{r.comoPagar.codigo}</span>
            {r.comoPagar.despues}
          </span>
        ) : null}
        {r.cancelable ? <CancelarRegalo id={r.id} /> : null}
      </span>
      {r.pagar ? (
        <Link href={r.pagar} className="ini-pill">
          Pagar
        </Link>
      ) : null}
    </article>
  )
}

/** «Regalos» de la demo: lo que recibió y lo que envió, en dos pestañas. */
export function RegalosNuevos({ r, enviados }: { r: RegalosVistos; enviados: boolean }) {
  const pestana = (ver: string | null, nombre: string) => (
    <Link href={`/cliente/regalos${ver ? `?ver=${ver}` : ''}`} replace scroll={false} aria-current={enviados === (ver !== null) ? 'page' : undefined}>
      {nombre}
    </Link>
  )
  const nada = enviados ? r.enviados.length === 0 : r.porAceptar.length + r.tarjetas.length + r.recibidos.length === 0
  return (
    <Pantalla clave="regalos" titulo="Regalos" volver="/cliente/menu/opciones">
      <nav className="des-tabs mem-pestanas" aria-label="Regalos">
        {pestana(null, 'Recibidos')}
        {pestana('enviados', 'Enviados')}
      </nav>
      {enviados ? (
        r.enviados.map((x) => <Fila key={x.id} r={x} />)
      ) : (
        <>
          <RegalosPorAceptar regalos={r.porAceptar} />
          {r.tarjetas.map((t) => (
            <article key={t.id} className="cue-ahorro" aria-label={`Tarjeta de regalo de ${t.de}`}>
              <span>Tarjeta de regalo de {t.de}</span>
              <b className="des-precio">{t.saldo}</b>
              {t.mensaje ? <span className="cue-chica">“{t.mensaje}”</span> : null}
              <span className="cue-chica">
                {t.negocio}, código {t.codigo}
              </span>
            </article>
          ))}
          {r.recibidos.map((x) => (
            <Fila key={x.id} r={x} />
          ))}
        </>
      )}
      {nada ? <Vacio texto={enviados ? 'Todavía no has enviado regalos' : 'Todavía no tienes regalos'} /> : null}
      <Link href="/cliente/regalos/regalar" className="des-cta">
        Regalar a alguien
      </Link>
      {r.numero ? (
        <>
          <dl className="des-c des-caja mem-total">
            <div>
              <dt>Tu número Membego</dt>
              <dd>@{r.numero.codigo}</dd>
            </div>
          </dl>
          <p className="ini-mut des-texto">Compártelo para que te envíen regalos de {r.numero.negocio}.</p>
        </>
      ) : null}
    </Pantalla>
  )
}

/** Un regalo que se paga en el negocio: el código que hay que decir al pagarlo. */
export function RegaloCreado({ codigo, negocio, total, tarjeta }: { codigo: string; negocio: string; total: string; tarjeta: boolean }) {
  return (
    <>
      <h2 className="des-sec">Tu regalo está listo para pagar</h2>
      <section className="ped-qr mem-codigo" aria-label="Tu código">
        <b className="mem-referencia">{codigo}</b>
        <span className="ini-mut">Di este código al pagar en {negocio}, o escríbelo como concepto si haces una transferencia.</span>
      </section>
      <Caja
        titulo="Tu pago"
        filas={[
          ['Total', total],
          ['Le llega', 'Al confirmarse tu pago'],
        ]}
      />
      {tarjeta ? <p className="ini-mut des-texto">La tarjeta de regalo se usa en {negocio} diciendo ese mismo código y no vence.</p> : null}
      <Link href="/cliente/regalos?ver=enviados" className="des-cta">
        Ver mis regalos
      </Link>
    </>
  )
}
