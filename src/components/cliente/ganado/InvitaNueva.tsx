import Link from 'next/link'
import { Pantalla } from '@/components/cliente/cuenta/piezas'
import type { Estado } from '@/modules/cliente/ganado-nucleo'
import { CompartirEnlace } from './CompartirEnlace'

export interface InvitacionVista {
  readonly campanaId: string
  readonly titulo: string
  readonly negocio: string
  /** Lo que recibe el amigo, tal como lo escribió el negocio. */
  readonly regaloAmigo: string | null
  readonly vence: string
  readonly url: string
  readonly mensaje: string
  readonly boton: string
  readonly nota: string
  readonly meta: { readonly titulo: string; readonly segmentos: readonly boolean[]; readonly llevas: string } | null
  readonly amigosTitulo: string
  readonly amigosVacio: string
  readonly amigos: readonly { readonly id: string; readonly nombre: string; readonly estado: Estado }[]
  readonly negocios: readonly { readonly slug: string; readonly nombre: string; readonly activo: boolean }[]
}

/** «Invita y gana» de la demo, con el premio y la condición reales de la campaña. */
export function InvitaNueva({ i }: { i: InvitacionVista }) {
  return (
    <Pantalla clave="invita" titulo="Invita y gana" volver="/cliente/menu/opciones">
      {i.negocios.length > 0 ? (
        <nav className="des-chips" aria-label="Negocio">
          {i.negocios.map((x) => (
            <Link key={x.slug} href={`/cliente/invita-y-gana?empresa=${x.slug}`} replace scroll={false} className="des-chip" aria-current={x.activo ? 'page' : undefined}>
              {x.nombre}
            </Link>
          ))}
        </nav>
      ) : null}
      <section className="des-c gan-titular">
        <h2>{i.titulo}</h2>
        {i.regaloAmigo ? <span>Tu amigo recibe: {i.regaloAmigo}</span> : null}
        <span className="ini-mut">
          {i.negocio}, vence el {i.vence}
        </span>
      </section>

      <section className="des-c des-caja">
        <h2 className="des-sec">Tu enlace</h2>
        <p className="gan-enlace">{i.url.replace(/^https?:\/\//, '')}</p>
        <CompartirEnlace campanaId={i.campanaId} url={i.url} mensaje={i.mensaje} boton={i.boton} />
      </section>

      {i.meta ? (
        <section className="des-c des-caja">
          <h2 className="des-sec">{i.meta.titulo}</h2>
          <div className="gan-segmentos" aria-hidden>
            {i.meta.segmentos.map((lleno, k) => (
              <i key={k} data-lleno={lleno ? '' : undefined} />
            ))}
          </div>
          <span className="ini-mut">{i.meta.llevas}</span>
        </section>
      ) : null}

      <section className="des-c des-caja">
        <h2 className="des-sec">{i.amigosTitulo}</h2>
        {i.amigos.length === 0 ? <p>{i.amigosVacio}</p> : null}
        {i.amigos.length > 0 ? (
          <ul className="gan-amigos">
            {i.amigos.map((a) => (
              <li key={a.id}>
                <span>{a.nombre}</span>
                <span className="ped-estado" data-tono={a.estado.tono}>
                  {a.estado.texto}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
      <p className="ini-mut des-texto">{i.nota}</p>
    </Pantalla>
  )
}
