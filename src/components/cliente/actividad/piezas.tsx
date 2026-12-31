import { Avatar } from '@/components/cliente/inicio-nuevo/TarjetaPortada'
import type { PagoMio } from '@/modules/cliente/actividad-nucleo'
import type { Estado } from '@/modules/cliente/ganado-nucleo'

/** La etiqueta de estado de la demo. */
export function Sello({ estado }: { estado: Estado }) {
  return (
    <span className="ped-estado com-sello" data-tono={estado.tono}>
      {estado.texto}
    </span>
  )
}

export const NegocioConLogo = ({ negocio }: { negocio: PagoMio['negocio'] }) => (
  <span className="act-negocio">
    <Avatar nombre={negocio.nombre} logo={negocio.logo} color={negocio.color} />
    <b>{negocio.nombre}</b>
  </span>
)

/** Los datos de un pago, uno por renglón. Lo que no se sabe no sale. */
export function Datos({ filas, compacto }: { filas: readonly (readonly [string, string | null])[]; compacto?: boolean }) {
  return (
    <dl className="des-caja" data-compacto={compacto ? '' : undefined}>
      {filas.map(([de, es], i) =>
        es ? (
          <div key={`${i}-${de}`}>
            <dt>{de}</dt>
            <dd>{es}</dd>
          </div>
        ) : null
      )}
    </dl>
  )
}
