import { redirect } from 'next/navigation'
import { MensajesNuevos } from '@/components/admin/clientela/Mensajes'
import { requireCompanyContext } from '@/lib/auth/company-context'
import { puedeSeccion, requireRole } from '@/lib/auth/guards'
import { conEmpresa } from '@/lib/tenant'
import { texto } from '@/modules/admin/diario/nucleo'
import { contarSegmentos } from '@/modules/admin/segmentos'
import { hiloDeConversacion, listarConversaciones } from '@/modules/mensajeria/bandeja'
import { registrarAccesoLegado } from '@/modules/navegacion/legado'
import { cuandoCorto } from '@/modules/orders/formato'
import { redisenoEncendido } from '@/modules/rediseno/interruptor'
import { ADMIN_ROLES } from '@/types'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Mensajes' }

/**
 * Con el diseño nuevo, aquí vive «Mensajes» (Clientes). Con el de hoy sigue siendo lo que era: el módulo de WhatsApp fue reemplazado
 * por «Comunicación y Soporte», y cada acceso se registra porque es lo que dirá si se puede retirar (fase 6 · 6.4).
 */
export default async function WhatsAppPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireRole(ADMIN_ROLES)
  if (!(await redisenoEncendido(user.email))) {
    registrarAccesoLegado('/admin/whatsapp')
    redirect('/admin/comunicacion')
  }
  return <DisenoNuevo companyId={await requireCompanyContext(user)} sp={await searchParams} />
}

async function DisenoNuevo({ companyId, sp }: { companyId: string; sp: Record<string, string | undefined> }) {
  if (!(await puedeSeccion('notificaciones'))) redirect('/admin/dashboard')
  const ahora = new Date()
  const fallo = (que: string) => (e: unknown) => {
    console.error(`[admin-mensajes] ${que}`, e)
    return null
  }
  const [conteos, planes, lista] = await Promise.all([
    contarSegmentos(companyId).catch(fallo('grupos')),
    conEmpresa(companyId, (tx) => tx.plan.findMany({ where: { companyId, activo: true }, orderBy: [{ orden: 'asc' }, { nombre: 'asc' }], select: { id: true, nombre: true } })).catch(() => []),
    (await puedeSeccion('leads')) ? listarConversaciones(companyId).catch(fallo('conversaciones')) : null,
  ])
  const conversaciones = lista?.length ? lista : null
  const elegida = conversaciones?.find((c) => c.id === texto(sp.conversacion)) ?? conversaciones?.[0]
  const hilo = elegida ? await hiloDeConversacion(companyId, elegida.id).catch(fallo('hilo')) : null
  return <MensajesNuevos conteos={conteos} planes={planes} elegido={texto(sp.a) ?? ''} conversaciones={conversaciones} hilo={hilo} cuando={(d) => cuandoCorto(d, ahora)} />
}
