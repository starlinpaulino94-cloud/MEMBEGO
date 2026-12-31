import { Suspense } from 'react'
import Link from 'next/link'
import { Pantalla } from '@/components/cliente/cuenta/piezas'
import { Vacio } from '@/components/cliente/descubrir/ExplorarNuevo'
import { Vitrina } from '@/components/cliente/descubrir/Vitrina'
import { FotoProducto } from '@/components/cliente/inicio-nuevo/FotoProducto'
import type { NovedadConFoto } from '@/modules/cliente/actividad'
import { conDescuentoHoy } from '@/modules/cliente/ganado'
import { NegocioConLogo } from './piezas'

async function Rebajados() {
  return <Vitrina titulo="Con descuento hoy" productos={await conDescuentoHoy()} />
}

/** «Con descuento hoy», al final de Avisos y de Novedades. */
export const ConDescuentoHoy = () => (
  <Suspense fallback={null}>
    <Rebajados />
  </Suspense>
)

/** «Novedades» de la demo: lo que publican los negocios, cada una con su foto. */
export function NovedadesNuevas({ novedades }: { novedades: readonly NovedadConFoto[] | null }) {
  return (
    <Pantalla clave="novedades" titulo="Novedades" volver="/cliente/menu/opciones" despues={<ConDescuentoHoy />}>
      {novedades === null ? <p className="des-aviso des-amarillo">No pudimos cargar las novedades. Vuelve a abrir esta pantalla en un momento.</p> : null}
      {novedades?.length === 0 ? <Vacio texto="Sin novedades por ahora" /> : null}
      <ul className="des-lista-c">
        {novedades?.map((n) => (
          <li key={n.id}>
            <Link href={n.href} className="des-c act-novedad" data-testid="novedad">
              <FotoProducto src={n.foto} nombre={n.negocio.nombre} sizes="(min-width: 64rem) 38rem, 92vw" className="des-foto" />
              <NegocioConLogo negocio={n.negocio} />
              <b className="act-titular">{n.titulo}</b>
              {n.cuando ? <span>{n.cuando}</span> : null}
              {n.texto ? <span className="act-texto">{n.texto}</span> : null}
            </Link>
          </li>
        ))}
      </ul>
    </Pantalla>
  )
}
