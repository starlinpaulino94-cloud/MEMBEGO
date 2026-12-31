import { redirect } from 'next/navigation'
import { ContrasenaNueva } from '@/components/cliente/cuenta/ContrasenaNueva'
import { requireRole } from '@/lib/auth/guards'
import { redisenoEncendido } from '@/modules/rediseno/interruptor'

export const dynamic = 'force-dynamic'

export const metadata = { title: 'Contraseña' }

/** «Contraseña» de la demo. Sin el diseño nuevo, el cambio se hace dentro de Configuración. */
export default async function ContrasenaPage() {
  const user = await requireRole('CLIENTE')
  if (!(await redisenoEncendido(user.email))) redirect('/cliente/ajustes')
  return <ContrasenaNueva correo={user.email} />
}
