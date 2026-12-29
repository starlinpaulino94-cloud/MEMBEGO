import { notFound } from 'next/navigation'
import { requireRole } from '@/lib/auth/guards'
import { PageHeader } from '@/components/ui/page-header'
import { InterruptorRediseno } from '@/components/rediseno/InterruptorRediseno'
import { getConfigRediseno, redisenoPermitidoAqui } from '@/modules/rediseno/interruptor'

export const dynamic = 'force-dynamic'

export const metadata = { title: 'Diseño nuevo' }

/**
 * Quién ve el diseño nuevo. Donde el servidor no lo permite (producción) esta pantalla NO EXISTE: responde como cualquier
 * dirección equivocada, y por eso tampoco está en el menú.
 */
export default async function RedisenoPage() {
  if (!redisenoPermitidoAqui()) notFound()
  const user = await requireRole('SUPERADMIN')
  return (
    <div className="space-y-6">
      <PageHeader title="Diseño nuevo" description="Elige quién lo ve. Los demás siguen con el diseño de siempre." />
      <InterruptorRediseno inicial={await getConfigRediseno()} miCorreo={user.email} />
    </div>
  )
}
