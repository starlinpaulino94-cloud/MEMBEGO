import { redirect } from 'next/navigation'
import { PrimerosPasosNuevos } from '@/components/cliente/cuenta/PrimerosPasosNuevos'
import { requireRole } from '@/lib/auth/guards'
import { primerosPasos } from '@/modules/cliente/cuenta-nueva'
import { redisenoEncendido } from '@/modules/rediseno/interruptor'

export const dynamic = 'force-dynamic'

export const metadata = { title: 'Primeros pasos' }

/** «Primeros pasos» de la demo. Sin el diseño nuevo, salen en el Menú. */
export default async function PrimerosPasosPage() {
  const user = await requireRole('CLIENTE')
  if (!(await redisenoEncendido(user.email))) redirect('/cliente/menu')
  return <PrimerosPasosNuevos pasos={await primerosPasos(user)} />
}
