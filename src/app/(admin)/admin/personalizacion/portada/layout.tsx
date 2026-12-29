import { notFound } from 'next/navigation'
import { requireRole } from '@/lib/auth/guards'
import { PuertaRediseno } from '@/components/rediseno/PuertaRediseno'
import { redisenoEncendido } from '@/modules/rediseno/interruptor'
import { ADMIN_ROLES } from '@/types'

/** La portada solo existe con el diseño nuevo: apagado, estas pantallas no están (las acciones también lo comprueban). */
export default async function PortadaLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole(ADMIN_ROLES)
  if (!(await redisenoEncendido(user.email))) notFound()
  return <PuertaRediseno superficie="panel">{children}</PuertaRediseno>
}
