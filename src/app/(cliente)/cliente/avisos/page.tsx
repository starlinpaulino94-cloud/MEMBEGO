import { redirect } from 'next/navigation'
import { AvisosNuevos } from '@/components/cliente/actividad/AvisosNuevos'
import { ConDescuentoHoy } from '@/components/cliente/actividad/NovedadesNuevas'
import { requireRole } from '@/lib/auth/guards'
import { misAvisos } from '@/modules/cliente/actividad'
import { cuandoFueConHora } from '@/modules/cliente/actividad-nucleo'
import { redisenoEncendido } from '@/modules/rediseno/interruptor'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Avisos' }

/** «Avisos» de la demo. Sin el diseño nuevo, salen arriba de «Novedades». */
export default async function AvisosPage() {
  const user = await requireRole('CLIENTE')
  if (!(await redisenoEncendido(user.email))) redirect('/cliente/novedades')
  const id = user.metadata.dbUserId
  const avisos = id ? await misAvisos(id) : []
  const ahora = new Date()
  return (
    <AvisosNuevos avisos={avisos?.map(({ createdAt, ...a }) => ({ ...a, cuando: cuandoFueConHora(createdAt, ahora) })) ?? null}>
      <ConDescuentoHoy />
    </AvisosNuevos>
  )
}
