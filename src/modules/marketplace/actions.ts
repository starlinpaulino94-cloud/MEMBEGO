'use server'

import { sinEmpresa } from '@/lib/tenant'
import { headers } from 'next/headers'
import { compartidoLimiter, getClientIdentifier, vistaLimiter } from '@/lib/rate-limit'

/** La IP de quien pide. El freno de estos contadores va en el servidor: una cookie la borra cualquiera. */
async function ipDeLaPeticion(): Promise<string> {
  return getClientIdentifier({ headers: await headers() })
}

export async function recordPromotionView(promotionId: string): Promise<boolean> {
  if (!promotionId) return false

  try {
    if (!(await vistaLimiter(`${await ipDeLaPeticion()}:${promotionId}`))) return false
    await sinEmpresa('marketplace: contador público de vistas de promoción', (tx) =>
      tx.promocion.update({
        where: { id: promotionId },
        data: { viewCount: { increment: 1 } },
      })
    )
    return true
  } catch (error) {
    console.error('[recordPromotionView] Error:', error)
    return false
  }
}

export async function recordPromotionShare(promotionId: string): Promise<boolean> {
  if (!promotionId) return false

  try {
    if (!(await compartidoLimiter(`${await ipDeLaPeticion()}:${promotionId}`))) return false
    await sinEmpresa('marketplace: contador público de compartidos de promoción', (tx) =>
      tx.promocion.update({
        where: { id: promotionId },
        data: { shareCount: { increment: 1 } },
      })
    )
    return true
  } catch (error) {
    console.error('[recordPromotionShare] Error:', error)
    return false
  }
}

// Los favoritos se implementaron en FASE 3 vía CompanyFollow.esFavorita
// (src/modules/social/actions.ts).
