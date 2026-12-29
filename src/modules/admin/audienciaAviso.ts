import { conEmpresa, sinEmpresa } from '@/lib/tenant'
import { destinatariosDe, type FilaDeAudiencia } from '@/modules/admin/audienciaPromocion'
import { enviarPushNotificaciones } from '@/modules/notificaciones/push'

/**
 * Avisa a quienes pueden verla. La clave del aviso es la promoción: guardar otra vez solo avisa a quien se haya
 * añadido. Respeta «no quiero promociones». Falla en silencio: la promoción ya está publicada.
 */
export async function avisarAudiencia(companyId: string, promocionId: string): Promise<number> {
  try {
    const datos = await conEmpresa(companyId, async (tx) => {
      const promo = await tx.promocion.findFirst({
        where: { id: promocionId, companyId, activo: true, archivada: false },
        select: { titulo: true, esComprable: true, precio: true, company: { select: { name: true, slug: true } } },
      })
      if (!promo) return null
      const filas = (await tx.promocionAudiencia.findMany({ where: { companyId, promocionId }, select: { tipo: true, clienteId: true, planId: true } })) as FilaDeAudiencia[]
      if (filas.length === 0) return null
      const fichas = await tx.cliente.findMany({
        where: { AND: [destinatariosDe(companyId, filas), { notifPromos: true }] },
        select: { supabaseId: true },
      })
      return { promo, supabaseIds: fichas.map((f) => f.supabaseId) }
    })
    if (!datos || datos.supabaseIds.length === 0) return 0

    const { promo } = datos
    const gratis = !promo.esComprable || Number(promo.precio ?? 0) === 0
    return await avisarElegidos(datos.supabaseIds, {
      mensaje: `${promo.company.name} ${gratis ? 'te regala' : 'tiene para ti'}: ${promo.titulo}.`,
      href: `/cliente/empresas/${promo.company.slug}#ofertas`,
      dedupeKey: `promo-exclusiva:${promocionId}`,
    })
  } catch (e) {
    console.error('[promociones exclusivas] no se pudo avisar', e)
    return 0
  }
}

/** El aviso «solo para ti» (promociones y ofertas exclusivas): uno por persona y por clave, en la app y al teléfono. */
export async function avisarElegidos(supabaseIds: string[], aviso: { mensaje: string; href: string; dedupeKey: string }): Promise<number> {
  const creadas = await sinEmpresa('exclusivas: avisos a los elegidos (las cuentas no son de una empresa)', async (tx) => {
    const usuarios = await tx.user.findMany({ where: { supabaseId: { in: supabaseIds } }, select: { id: true } })
    return tx.notificacion.createManyAndReturn({
      data: usuarios.map((u) => ({ userId: u.id, tipo: 'PROMOCION_NUEVA' as const, titulo: 'Una oferta solo para ti 🎁', ...aviso })),
      skipDuplicates: true,
      select: { id: true, userId: true, titulo: true, mensaje: true, href: true },
    })
  })
  await enviarPushNotificaciones(creadas)
  return creadas.length
}
