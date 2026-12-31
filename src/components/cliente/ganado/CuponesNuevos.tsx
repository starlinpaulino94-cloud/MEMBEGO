import Link from 'next/link'
import { Pantalla } from '@/components/cliente/cuenta/piezas'
import { Vacio } from '@/components/cliente/descubrir/ExplorarNuevo'
import { Vitrina } from '@/components/cliente/descubrir/Vitrina'
import { CuponDelQr, type CuponVisto } from '@/components/cliente/membresias/CuponDelQr'
import type { ProductoDelInicio } from '@/modules/home/inicio-nuevo'

export interface CodigoVisto {
  readonly id: string
  readonly code: string
  readonly titulo: string
  readonly valor: string
  readonly linea: string
  readonly motivo: string | null
  readonly usar: string | null
  readonly ofertas: readonly { readonly href: string; readonly titulo: string }[]
}

/** «Cupones y regalos» de la demo: los de una oferta, que se enseñan en el negocio, y los códigos, que se ponen al comprar. */
export function CuponesNuevos({ deOfertas, codigos, sirveEn, campanas }: { deOfertas: readonly CuponVisto[]; codigos: readonly CodigoVisto[]; sirveEn: readonly ProductoDelInicio[]; campanas: string }) {
  return (
    <Pantalla clave="cupones" titulo="Cupones y regalos" volver="/cliente/menu/opciones" despues={<Vitrina titulo="Úsalos en esto" productos={sirveEn} />}>
      <Link href="/cliente/regalos/regalar" className="des-cta">
        Regalar a alguien
      </Link>
      {deOfertas.map((c) => (
        <CuponDelQr key={c.pedidoId} c={c} />
      ))}
      {codigos.map((c) => (
        <article key={c.id} className="des-c gan-fila" data-testid="tarjeta-cupon">
          <span className="des-x">
            <b>{c.titulo}</b>
            <span className="ini-mut">{c.linea}</span>
            <span className="gan-nota">
              Código {c.code}, vale <b data-testid="cupon-valor">{c.valor}</b>
            </span>
            {c.motivo ? <span className="gan-nota">{c.motivo}</span> : null}
            {c.ofertas.length > 1 ? (
              <span className="gan-nota">
                Sirve en{' '}
                {c.ofertas.map((o, i) => (
                  <span key={o.href}>
                    {i > 0 ? ', ' : ''}
                    <Link href={o.href} className="gan-subrayado">
                      {o.titulo}
                    </Link>
                  </span>
                ))}
              </span>
            ) : null}
          </span>
          {c.usar ? (
            <Link href={c.usar} className="ini-pill des-claro" data-testid="btn-usar-cupon">
              Usar
            </Link>
          ) : null}
        </article>
      ))}
      {deOfertas.length + codigos.length === 0 ? <Vacio texto="Todavía no tienes cupones" href={campanas} accion="Ver campañas" /> : null}
    </Pantalla>
  )
}
