import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { CarritoQueTeCompartieron } from '@/components/cliente/carrito/CarritoQueTeCompartieron'
import { Vacio } from '@/components/cliente/descubrir/ExplorarNuevo'
import { Titulo } from '@/components/cliente/descubrir/Titulo'
import { requireRole } from '@/lib/auth/guards'
import { createRateLimiter } from '@/lib/rate-limit'
import { SITE_NAME } from '@/lib/site'
import { abrirCarritoCompartido } from '@/modules/checkout/compartir'
import { RUTA_CARRITO } from '@/modules/comercio/rutas'
import { redisenoEncendido } from '@/modules/rediseno/interruptor'

export const metadata: Metadata = {
  title: `Te compartieron un carrito · ${SITE_NAME}`,
  robots: { index: false, follow: false },
}

export const dynamic = 'force-dynamic'

/** Nadie abre sesenta carritos en un minuto: esto corta a quien prueba códigos al azar. */
const limiteAbrir = createRateLimiter({ interval: 60 * 1000, maxRequests: 60, name: 'carrito-compartido' })

/**
 * /cliente/carrito/compartido/[codigo] — «Te compartieron un carrito» de la demo. Sin sesión, el acceso pide entrar y vuelve aquí. Un código
 * que no existe, uno vencido y uno sin nada a la venta se ven igual.
 */
export default async function CarritoCompartidoPage({ params }: { params: Promise<{ codigo: string }> }) {
  const user = await requireRole('CLIENTE')
  if (!(await redisenoEncendido(user.email))) redirect(RUTA_CARRITO)
  const { codigo } = await params
  const recibido = (await limiteAbrir(user.supabaseId)) ? await abrirCarritoCompartido(codigo) : null
  return (
    <div className="ini des" data-sin-encabezado="compartido">
      <Titulo texto="Te compartieron un carrito" volver={RUTA_CARRITO} />
      {recibido ? <CarritoQueTeCompartieron {...recibido} /> : <Vacio texto="Este carrito ya no está disponible" href="/cliente/inicio" accion="Ir al inicio" />}
    </div>
  )
}
