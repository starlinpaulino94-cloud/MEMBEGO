import Link from 'next/link'
import { Gift } from 'lucide-react'
import { FotoProducto } from '@/components/cliente/inicio-nuevo/FotoProducto'

export interface BienvenidaVista {
  readonly titulo: string
  readonly texto: string
  readonly imagen: string | null
  readonly nombre: string
  readonly boton: string
  readonly href: string
  readonly intereses: boolean
}

/** La pantalla morada de la demo al estrenar la cuenta («Bienvenida, Marta»), y la de un regalo recién aceptado. */
export function BienvenidaNueva({ b }: { b: BienvenidaVista }) {
  return (
    <div className="ini des env gan-bienvenida" data-sin-encabezado="bienvenida">
      <div className="env-cabeza">
        {b.imagen ? <FotoProducto src={b.imagen} nombre={b.nombre} sizes="12rem" className="gan-redonda" /> : <span><Gift aria-hidden /></span>}
        <h1>{b.titulo}</h1>
        <p>{b.texto}</p>
      </div>
      <div className="des-pad">
        <Link href={b.href} className="des-cta env-seguir">
          {b.boton}
        </Link>
        {b.intereses ? (
          <Link href="/cliente/intereses" className="des-cta gan-translucido">
            Elegir mis intereses
          </Link>
        ) : null}
      </div>
    </div>
  )
}
