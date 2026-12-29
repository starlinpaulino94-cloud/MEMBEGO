import { conEmpresa } from '@/lib/tenant'
import { avisarElegidos } from '@/modules/admin/audienciaAviso'
import { destinatariosDe, type FilaDeAudiencia } from '@/modules/admin/audienciaPromocion'

/**
 * Avisa a los elegidos de una oferta exclusiva que ya se puede obtener. La clave es la oferta: llamarlo otra vez no
 * repite. Una programada para más adelante se avisa cuando empieza (barrido diario). Respeta «no quiero promociones» y
 * falla en silencio: la oferta ya está publicada.
 */
export async function avisarOfertaExclusiva(companyId: string, dealId: string, ahora = new Date()): Promise<number> {
  try {
    const datos = await conEmpresa(companyId, async (tx) => {
      const oferta = await tx.deal.findFirst({
        where: { id: dealId, companyId, visibilidad: 'exclusiva', status: 'ACTIVE', startsAt: { lte: ahora }, OR: [{ endsAt: null }, { endsAt: { gt: ahora } }] },
        select: { title: true, company: { select: { name: true, slug: true } } },
      })
      if (!oferta) return null
      const filas = (await tx.dealAudiencia.findMany({ where: { companyId, dealId }, select: { tipo: true, clienteId: true, planId: true } })) as FilaDeAudiencia[]
      if (filas.length === 0) return null
      const fichas = await tx.cliente.findMany({ where: { AND: [destinatariosDe(companyId, filas, ahora), { notifPromos: true }] }, select: { supabaseId: true } })
      return { oferta, supabaseIds: fichas.map((f) => f.supabaseId) }
    })
    if (!datos || datos.supabaseIds.length === 0) return 0
    return await avisarElegidos(datos.supabaseIds, {
      mensaje: `${datos.oferta.company.name} tiene para ti: ${datos.oferta.title}.`,
      href: `/cliente/empresas/${datos.oferta.company.slug}#ofertas`,
      dedupeKey: `oferta-exclusiva:${dealId}`,
    })
  } catch (e) {
    console.error('[ofertas exclusivas] no se pudo avisar', e)
    return 0
  }
}
