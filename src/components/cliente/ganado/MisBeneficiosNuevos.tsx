import Link from 'next/link'
import { Pantalla } from '@/components/cliente/cuenta/piezas'
import { Vacio } from '@/components/cliente/descubrir/ExplorarNuevo'
import { FotoProducto } from '@/components/cliente/inicio-nuevo/FotoProducto'
import { RegalosPorAceptar, type RegaloPorAceptar } from './RegalosPorAceptar'

export interface BeneficioDeLista {
  readonly id: string
  readonly href: string
  readonly titulo: string
  readonly negocio: string
  readonly imagen: string | null
  /** «Te quedan 2», «Pendiente de pago», «Usado»… */
  readonly nota: string
}

const VER_PROMOCIONES = '/cliente/promociones'

/** «Mis beneficios» de la demo: lo que le regalaron, en amarillo, y todo lo que tiene, con su foto y de qué negocio es. */
export function MisBeneficiosNuevos({ regalos, beneficios }: { regalos: readonly RegaloPorAceptar[]; beneficios: readonly BeneficioDeLista[] }) {
  return (
    <Pantalla clave="beneficios" titulo="Mis beneficios" volver="/cliente/menu">
      <RegalosPorAceptar regalos={regalos} />
      {beneficios.length > 0 ? (
        <ul className="cue-dos gan-rejilla">
          {beneficios.map((b) => (
            <li key={b.id} className="ini-p">
              <Link href={b.href}>
                <FotoProducto src={b.imagen} nombre={b.titulo} sizes="(min-width: 1024px) 14rem, 48vw" className="ini-foto" />
                <span className="ini-n">{b.titulo}</span>
                <span className="ini-mut">{b.negocio}</span>
                <span className="ini-mut">{b.nota}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
      {beneficios.length === 0 && regalos.length === 0 ? (
        <Vacio texto="Todavía no tienes beneficios" href={VER_PROMOCIONES} accion="Ver promociones" />
      ) : (
        <Link href={VER_PROMOCIONES} className="des-cta des-claro">
          Ver promociones
        </Link>
      )}
    </Pantalla>
  )
}
