import type { NegocioEnMiLista } from '@/modules/social/mis-negocios'
import { BotonFavorito } from './BotonFavorito'
import { Vacio } from './ExplorarNuevo'
import { FotoFila } from './FotoFila'
import { Titulo } from './Titulo'

/** «Mis negocios», como en la demo: una fila con foto por negocio y, donde ya se sigue, la estrella de favorita de hoy. */
export function MisNegociosNuevo({ negocios, error }: { negocios: readonly NegocioEnMiLista[]; error: boolean }) {
  return (
    <div className="ini des" data-sin-encabezado="mis-negocios">
      <Titulo texto="Mis negocios" volver="/cliente/menu" />
      <div className="des-pad">
        {error ? (
          <Vacio texto="No pudimos cargar tus negocios" href="/cliente/empresas" accion="Reintentar" />
        ) : negocios.length === 0 ? (
          <Vacio texto="Todavía no tienes negocios" href="/cliente/explorar?ver=negocios" accion="Ver negocios" />
        ) : (
          <>
            <p className="ini-mut">Donde eres cliente o miembro.</p>
            <ul className="des-lista-c">
              {negocios.map(({ company, esFavorita, estado }) => (
                <li key={company.id} className="des-fila-fav">
                  <FotoFila foto={company.bannerUrl ?? company.logoUrl} titulo={company.name} linea={estado.activa ? 'Eres miembro' : estado.texto.split(' · planes desde')[0]!.replace('La sigues', 'Lo sigues')} href={`/cliente/empresas/${company.slug}`} />
                  <BotonFavorito companyId={company.id} nombre={company.name} favorita={esFavorita} />
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  )
}
