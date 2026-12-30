import Link from 'next/link'
import { ChevronRight, Star } from 'lucide-react'
import { Foto } from '@/components/cliente/inicio/Modulo'
import type { NegocioEnMiLista } from '@/modules/social/mis-negocios'
import { Titulo } from './Titulo'

/**
 * «Mis negocios», como en la demo: una fila con foto por negocio. El estado, las ofertas para ti y la estrella de favorita son
 * los de hoy; toda la fila lleva a su tienda.
 */
export function MisNegociosNuevo({ negocios, error }: { negocios: readonly NegocioEnMiLista[]; error: boolean }) {
  return (
    <div className="ini des" data-sin-encabezado="mis-negocios">
      <Titulo texto="Mis negocios" volver="/cliente/menu" />
      <div className="des-pad">
        {error ? (
          <div className="ini-vacio">
            <h2 className="des-sec">No pudimos cargar tus negocios</h2>
            <p>Hubo un problema de conexión. Vuelve a intentarlo en unos segundos.</p>
            <Link href="/cliente/empresas" className="ini-pill">
              Reintentar
            </Link>
          </div>
        ) : negocios.length === 0 ? (
          <div className="ini-vacio">
            <h2 className="des-sec">Todavía no tienes negocios</h2>
            <p>Aquí aparecerán los negocios donde eres cliente y los que sigas para recibir sus promociones.</p>
            <Link href="/cliente/explorar?ver=negocios" className="ini-pill">
              Buscar en el Marketplace
            </Link>
          </div>
        ) : (
          <>
            <p className="ini-mut">Donde eres cliente o miembro.</p>
            <ul className="des-lista-c">
              {negocios.map(({ company, esFavorita, estado, ofertasParaMi }) => (
                <li key={company.id}>
                  <Link href={`/cliente/empresas/${company.slug}`} className="des-c des-plan">
                    <Foto src={company.bannerUrl ?? company.logoUrl} nombre={company.name} sizes="3.5rem" className="des-mini" />
                    <span className="des-x">
                      <b>
                        {company.name}
                        {esFavorita ? (
                          <>
                            <Star className="des-estrella" aria-hidden />
                            <span className="sr-only">(favorita)</span>
                          </>
                        ) : null}
                      </b>
                      <span className="ini-mut" data-activa={estado.activa ? '' : undefined}>
                        {estado.texto}
                      </span>
                      {ofertasParaMi > 0 ? (
                        <span className="ini-mut">{ofertasParaMi === 1 ? '1 oferta para ti' : `${ofertasParaMi} ofertas para ti`}</span>
                      ) : null}
                    </span>
                    <ChevronRight className="des-flecha" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
            <Link href="/cliente/explorar?ver=negocios" className="des-cta des-claro">
              Buscar más en el Marketplace
            </Link>
          </>
        )}
      </div>
    </div>
  )
}
