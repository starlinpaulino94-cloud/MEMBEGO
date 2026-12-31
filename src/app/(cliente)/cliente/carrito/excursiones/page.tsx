import type { Metadata } from 'next'
import { SITE_NAME } from '@/lib/site'
import { requireRole } from '@/lib/auth/guards'
import { redisenoEncendido } from '@/modules/rediseno/interruptor'
import { Titulo } from '@/components/cliente/descubrir/Titulo'
import { ReservarNuevo } from '@/components/cliente/excursiones/ReservarNuevo'
import { CheckoutExcursiones } from '@/components/excursiones/CheckoutExcursiones'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: `Reservar excursiones · ${SITE_NAME}`,
  robots: { index: false, follow: false },
}

/**
 * /cliente/carrito/excursiones — revisar y confirmar las excursiones del carrito (se pagan en el punto de salida).
 * Antes estaba en `/checkout`, en la landing; esa ruta ahora redirige aquí (ver `next.config.ts`). La sesión de CLIENTE
 * la exige el layout de `/cliente`; las reservas las vuelve a autorizar `reservarCarritoAction`.
 */
export default async function CarritoExcursionesPage() {
  const user = await requireRole('CLIENTE')
  if (await redisenoEncendido(user.email)) {
    return (
      <div className="ini des exc-pagina" data-sin-encabezado="reservar">
        <Titulo texto="Reservar" volver="/cliente/carrito" />
        <div className="des-pad">
          <ReservarNuevo />
        </div>
      </div>
    )
  }
  return <CheckoutExcursiones isAuthenticated />
}
