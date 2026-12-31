import Link from 'next/link'
import { Pantalla } from '@/components/cliente/cuenta/piezas'
import { Vacio } from '@/components/cliente/descubrir/ExplorarNuevo'
import { Vitrina } from '@/components/cliente/descubrir/Vitrina'
import type { ProductoDelInicio } from '@/modules/home/inicio-nuevo'

export interface BonoVisto {
  readonly id: string
  readonly nombre: string
  readonly valor: string
  /** «Te queda 1, vence el 12 ene». */
  readonly linea: string
  readonly motivo: string | null
  readonly usar: string | null
  readonly ofertas: readonly { readonly href: string; readonly titulo: string }[]
}

/** «Bonos y descuentos» de la demo: lo que Membego le puso en la cuenta y en qué se usa. */
export function BonosNuevos({ bonos, sirveEn }: { bonos: readonly BonoVisto[]; sirveEn: readonly ProductoDelInicio[] }) {
  return (
    <Pantalla clave="bonos" titulo="Bonos y descuentos" volver="/cliente/menu/opciones" despues={<Vitrina titulo="Úsalos en esto" productos={sirveEn} />}>
      {bonos.map((b) => (
        <article key={b.id} className={b.usar ? 'cue-ahorro' : 'des-c des-caja'} data-testid="tarjeta-bono">
          <span>{b.nombre}</span>
          <b className="des-precio" data-testid="bono-valor">
            {b.valor}
          </b>
          <span className="cue-chica">{b.linea}</span>
          {b.motivo ? (
            <span className="cue-chica" data-testid="bono-motivo">
              {b.motivo}
            </span>
          ) : null}
          {b.usar && b.ofertas.length > 0 ? (
            <span className="cue-chica">
              Úsalo al comprar{' '}
              {b.ofertas.map((o, i) => (
                <span key={o.href}>
                  {i > 0 ? ', ' : ''}
                  <Link href={o.href} className="gan-subrayado" data-testid="bono-oferta">
                    {o.titulo}
                  </Link>
                </span>
              ))}
            </span>
          ) : null}
          {b.usar ? (
            <div className="gan-botones">
              <Link href={b.usar} className="ini-pill" data-testid="btn-usar-bono">
                Usar
              </Link>
            </div>
          ) : null}
        </article>
      ))}
      {bonos.length === 0 ? <Vacio texto="Todavía no tienes bonos" href="/cliente/promociones" accion="Ver promociones" /> : null}
    </Pantalla>
  )
}
