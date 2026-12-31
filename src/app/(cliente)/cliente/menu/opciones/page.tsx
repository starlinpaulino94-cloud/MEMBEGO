import { redirect } from 'next/navigation'
import { OpcionesNuevas } from '@/components/cliente/cuenta/OpcionesNuevas'
import { requireRole } from '@/lib/auth/guards'
import { pistasDeOpciones } from '@/modules/cliente/cuenta-nueva'
import { getNavOcultoClienteCached } from '@/modules/cliente/navDisponible'
import { leerPanelDeIdentidad } from '@/modules/identidad/identidadPuerta'
import { redisenoEncendido } from '@/modules/rediseno/interruptor'

export const dynamic = 'force-dynamic'

export const metadata = { title: 'Todas mis opciones' }

/** «Todas mis opciones» de la demo. Sin el diseño nuevo, todo esto sigue en el Menú. */
export default async function OpcionesPage() {
  const user = await requireRole('CLIENTE')
  if (!(await redisenoEncendido(user.email))) redirect('/cliente/menu')
  const { clienteId, companyId, dbUserId } = user.metadata
  const [ocultas, panel, pistas] = await Promise.all([
    clienteId ? getNavOcultoClienteCached(clienteId, companyId).catch((): string[] => []) : [],
    dbUserId ? leerPanelDeIdentidad(dbUserId).catch(() => null) : null,
    pistasDeOpciones(user),
  ])
  return <OpcionesNuevas ocultas={ocultas} sinIdentidad={!panel?.visible} pistas={pistas} quien={user.supabaseId} />
}
