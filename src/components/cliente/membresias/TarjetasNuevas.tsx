import { Pantalla } from '@/components/cliente/cuenta/piezas'
import { Vacio } from '@/components/cliente/descubrir/ExplorarNuevo'
import type { TarjetaMia } from '@/modules/pagos/mis-tarjetas'
import { TarjetaGuardada } from './TarjetaGuardada'

/** «Mis tarjetas» de la demo. No hay «Agregar tarjeta»: hoy una tarjeta solo se guarda al pagar, y se dice así. */
export function TarjetasNuevas({ tarjetas }: { tarjetas: readonly TarjetaMia[] | null }) {
  return (
    <Pantalla clave="tarjetas" titulo="Mis tarjetas" volver="/cliente/ajustes">
      {tarjetas === null ? <p className="des-aviso des-amarillo">No pudimos cargar tus tarjetas. Vuelve a abrir esta pantalla en un momento.</p> : null}
      {tarjetas?.map((t) => (
        <TarjetaGuardada key={t.id} t={t} />
      ))}
      {tarjetas?.length === 0 ? <Vacio texto="No tienes tarjetas guardadas" /> : null}
      <p className="ini-mut des-texto">Para guardar una, marca la opción al pagar con tarjeta. Los números se escriben en la página segura del banco. Membego no los guarda.</p>
    </Pantalla>
  )
}
