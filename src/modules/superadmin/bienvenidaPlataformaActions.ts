'use server'

import { revalidatePath } from 'next/cache'
import { getUser } from '@/lib/auth'
import { sinEmpresa } from '@/lib/tenant'
import {
  CLAVE_BIENVENIDA,
  promocionRegalable,
  type ConfigBienvenida,
} from './bienvenidaPlataforma'

/**
 * Guarda el regalo de bienvenida de la plataforma (solo SUPERADMIN).
 *
 * Autoriza ANTES de abrir la transacción, como el resto de acciones del panel:
 * una llamada sin permiso no debe tomar una conexión del pool para descubrirlo.
 */
export async function guardarBienvenidaPlataforma(
  config: ConfigBienvenida
): Promise<{ ok?: true; error?: string }> {
  const user = await getUser()
  if (!user || user.metadata.role !== 'SUPERADMIN') {
    return { error: 'Solo el superadmin puede cambiar el regalo de bienvenida.' }
  }

  const promocionId = typeof config.promocionId === 'string' ? config.promocionId.trim() : ''
  const activa = config.activa === true

  try {
    return await sinEmpresa('superadmin: regalo de bienvenida de la plataforma', async (tx) => {
      if (activa && !promocionId) return { error: 'Elige la promoción que se va a regalar.' }

      if (promocionId) {
        const promo = await tx.promocion.findUnique({
          where: { id: promocionId },
          select: {
            activo: true,
            archivada: true,
            vigenciaDesde: true,
            vigenciaHasta: true,
            company: { select: { isActive: true } },
          },
        })
        if (!promo) return { error: 'Esa promoción ya no existe.' }
        // Solo se exige al ENCENDER: se puede guardar una elección y dejarla
        // en pausa aunque la promoción aún no esté vigente.
        if (activa && !promocionRegalable(promo)) {
          return {
            error:
              'Esa promoción no se puede regalar ahora: está inactiva, archivada, vencida o su empresa está suspendida.',
          }
        }
      }

      const valor = { promocionId: promocionId || null, activa: activa && !!promocionId }
      await tx.configPlataforma.upsert({
        where: { clave: CLAVE_BIENVENIDA },
        create: { clave: CLAVE_BIENVENIDA, valor, updatedBy: user.metadata.dbUserId ?? null },
        update: { valor, updatedBy: user.metadata.dbUserId ?? null },
      })
      return { ok: true as const }
    }).then((res) => {
      if ('ok' in res) revalidatePath('/superadmin/bienvenida')
      return res
    })
  } catch (e) {
    console.error('[bienvenida plataforma] guardar:', e)
    return {
      error:
        'No se pudo guardar. Si es la primera vez, falta correr la migración 20261210_config_plataforma.',
    }
  }
}
