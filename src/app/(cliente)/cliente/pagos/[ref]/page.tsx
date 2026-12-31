import { notFound, redirect } from 'next/navigation'
import { PagoNuevo } from '@/components/cliente/actividad/PagosNuevos'
import { requireRole } from '@/lib/auth/guards'
import { misPagos } from '@/modules/cliente/actividad'
import { redisenoEncendido } from '@/modules/rediseno/interruptor'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Detalle del pago' }

/** «Detalle del pago» de la demo. Se busca entre los pagos de la propia persona: el de otra no existe. */
export default async function PagoPage({ params }: { params: Promise<{ ref: string }> }) {
  const user = await requireRole('CLIENTE')
  if (!(await redisenoEncendido(user.email))) redirect('/cliente/pagos')
  const { ref } = await params
  const pago = (await misPagos(user)).find((p) => p.ref === ref)
  if (!pago) notFound()
  return <PagoNuevo p={pago} />
}
