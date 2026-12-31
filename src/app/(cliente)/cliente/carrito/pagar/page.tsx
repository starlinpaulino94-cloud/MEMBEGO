import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { PagarNuevo } from '@/components/cliente/carrito/pagar/PagarNuevo'
import { requireRole } from '@/lib/auth/guards'
import { SITE_NAME } from '@/lib/site'
import { RUTA_CARRITO } from '@/modules/comercio/rutas'
import { redisenoEncendido } from '@/modules/rediseno/interruptor'

export const metadata: Metadata = {
  title: `Pagar · ${SITE_NAME}`,
  robots: { index: false, follow: false },
}

/** /cliente/carrito/pagar — todo lo elegido, un pedido por tienda. Con el diseño de hoy se paga negocio por negocio, desde el carrito. */
export default async function PagarTodoPage() {
  const user = await requireRole('CLIENTE')
  if (!(await redisenoEncendido(user.email))) redirect(RUTA_CARRITO)
  return (
    <div className="ini des" data-sin-encabezado="pagar">
      <PagarNuevo />
    </div>
  )
}
