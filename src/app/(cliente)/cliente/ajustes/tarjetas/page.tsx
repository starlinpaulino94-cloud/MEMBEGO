import { redirect } from 'next/navigation'
import { TarjetasNuevas } from '@/components/cliente/membresias/TarjetasNuevas'
import { requireRole } from '@/lib/auth/guards'
import { tarjetasDePersona } from '@/modules/pagos/mis-tarjetas'
import { redisenoEncendido } from '@/modules/rediseno/interruptor'

export const dynamic = 'force-dynamic'

export const metadata = { title: 'Mis tarjetas' }

/** «Mis tarjetas» de la demo. Sin el diseño nuevo no existe: las guardadas salen al pagar. */
export default async function TarjetasPage() {
  const user = await requireRole('CLIENTE')
  if (!(await redisenoEncendido(user.email))) redirect('/cliente/ajustes')
  const tarjetas = await tarjetasDePersona(user.supabaseId).catch((e) => {
    console.error('[mis-tarjetas]', e)
    return null
  })
  return <TarjetasNuevas tarjetas={tarjetas} />
}
