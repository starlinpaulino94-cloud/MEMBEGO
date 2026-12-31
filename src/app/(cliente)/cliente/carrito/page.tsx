import type { Metadata } from 'next'
import { CarritoDeLaApp } from '@/components/checkout/CarritoDeLaApp'
import { CarritoNuevo } from '@/components/cliente/carrito/CarritoNuevo'
import { requireRole } from '@/lib/auth/guards'
import { SITE_NAME } from '@/lib/site'
import { redisenoEncendido } from '@/modules/rediseno/interruptor'

export const metadata: Metadata = {
  title: `Mi carrito · ${SITE_NAME}`,
  robots: { index: false, follow: false },
}

/**
 * /cliente/carrito — el carrito ÚNICO de la app: productos, servicios y excursiones. Vive en el navegador
 * (localStorage); la página no trae datos de nadie: cada bloque de productos pide al servidor los precios y existencias
 * de hoy. La sesión de CLIENTE la exige el layout de `/cliente`.
 *
 * Antes estaba en `/carrito`, en la landing (y las excursiones tenían su propio cajón). Esa ruta ahora redirige aquí
 * (ver `next.config.ts`).
 */
export default async function CarritoPage() {
  const user = await requireRole('CLIENTE')
  if (await redisenoEncendido(user.email)) {
    return (
      <div className="ini des" data-sin-encabezado="carrito">
        <CarritoNuevo />
      </div>
    )
  }
  return (
    <div>
      <h1 className="text-h1 text-foreground">Mi carrito</h1>
      <p className="mt-2 text-muted-foreground">Revisa tus productos y excursiones. Los precios y las existencias se confirman al momento de pagar.</p>
      <CarritoDeLaApp />
    </div>
  )
}
