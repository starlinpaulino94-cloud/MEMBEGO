import { sinEmpresa } from '@/lib/tenant'
import { fichaEnEmpresa } from '@/modules/campanas/cadena'
import { otorgarBeneficioReferido } from '@/modules/growth/rewards'
import { crearNotificacion } from '@/modules/notificaciones/service'

/**
 * REGALO DE BIENVENIDA DE LA PLATAFORMA — uno solo para todo MEMBEGO.
 *
 * El superadmin elige UNA promoción (de la empresa que quiera) y todo el que
 * abre su cuenta en la plataforma la recibe en su wallet, lista para canjear
 * con su QR. No es el "regalo de bienvenida" de cada negocio (campañas Invita y
 * Gana): ese sigue existiendo y es independiente.
 *
 * POR QUÉ SE CANJEA EN UNA EMPRESA FIJA: toda promoción tiene UNA empresa dueña
 * (canje, caja y reportes lo asumen). El regalo único vive en la empresa de la
 * promoción elegida y el cliente lo canjea allí. Para llegar a ella se usa el
 * mismo puente que las campañas en cadena: `Cliente` es una fila por empresa,
 * así que se busca —o se crea— la ficha de la persona en esa empresa a partir
 * de su `supabaseId`.
 *
 * REGLA DE ORO: jamás rompe un registro. Se llama DESPUÉS de crear la cuenta y
 * cualquier fallo (tabla sin migrar, promoción borrada, empresa apagada) se
 * registra y se ignora.
 *
 * Este módulo NO lleva 'use server': son funciones internas que solo deben
 * invocarse desde código de servidor ya autorizado.
 */

export const CLAVE_BIENVENIDA = 'bienvenida_plataforma'

export interface ConfigBienvenida {
  /** Promoción que se regala. null = ninguna elegida. */
  promocionId: string | null
  /** Interruptor: se puede pausar sin perder la promoción elegida. */
  activa: boolean
}

export const BIENVENIDA_APAGADA: ConfigBienvenida = { promocionId: null, activa: false }

/**
 * Lee el JSON guardado sin confiar en él: la fila es editable a mano y puede
 * venir vacía, truncada o con tipos cambiados. Todo lo que no sea claro se
 * interpreta como APAGADO — regalar de más por un JSON roto sería peor que no
 * regalar.
 */
export function leerConfigBienvenida(valor: unknown): ConfigBienvenida {
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) return BIENVENIDA_APAGADA
  const v = valor as Record<string, unknown>
  const promocionId =
    typeof v.promocionId === 'string' && v.promocionId.trim() ? v.promocionId.trim() : null
  return { promocionId, activa: v.activa === true && promocionId !== null }
}

/** Config actual. Sin tabla o sin fila devuelve APAGADO (fail-open). */
export async function getBienvenidaPlataforma(): Promise<ConfigBienvenida> {
  try {
    const fila = await sinEmpresa('bienvenida plataforma: ajuste global (sin empresa)', (tx) =>
      tx.configPlataforma.findUnique({ where: { clave: CLAVE_BIENVENIDA }, select: { valor: true } })
    )
    return leerConfigBienvenida(fila?.valor)
  } catch (e) {
    // Lo normal antes de correr la migración: que no exista la tabla.
    console.error('[bienvenida plataforma] no se pudo leer la configuración:', e)
    return BIENVENIDA_APAGADA
  }
}

export interface ResultadoBienvenida {
  /** Se entregó una promoción nueva en este registro. */
  entregada: boolean
  compraId?: string
}

/**
 * ¿Se puede regalar esta promoción AHORA? Una promoción archivada, apagada o
 * vencida —o de una empresa suspendida— no se regala aunque siga elegida.
 */
export function promocionRegalable(
  promo: {
    activo: boolean
    archivada: boolean
    vigenciaDesde: Date
    vigenciaHasta: Date | null
    company: { isActive: boolean }
  },
  ahora: Date = new Date()
): boolean {
  if (!promo.activo || promo.archivada || !promo.company.isActive) return false
  if (promo.vigenciaDesde > ahora) return false
  if (promo.vigenciaHasta && promo.vigenciaHasta < ahora) return false
  return true
}

/**
 * Entrega el regalo de bienvenida de la plataforma a una cuenta recién creada.
 * Idempotente: si la persona ya tiene una compra de esa promoción no se repite.
 * Nunca lanza.
 */
export async function otorgarBienvenidaPlataforma(input: {
  supabaseId: string
  userId: string
  nombre: string
  email: string
  telefono: string | null
}): Promise<ResultadoBienvenida> {
  try {
    const config = await getBienvenidaPlataforma()
    if (!config.activa || !config.promocionId) return { entregada: false }

    const promo = await sinEmpresa('bienvenida plataforma: promoción elegida (cross-tenant)', (tx) =>
      tx.promocion.findUnique({
        where: { id: config.promocionId! },
        select: {
          id: true,
          companyId: true,
          titulo: true,
          activo: true,
          archivada: true,
          vigenciaDesde: true,
          vigenciaHasta: true,
          company: { select: { name: true, isActive: true } },
        },
      })
    )
    if (!promo || !promocionRegalable(promo)) return { entregada: false }

    const clienteId = await fichaEnEmpresa(
      input.supabaseId,
      promo.companyId,
      { nombre: input.nombre, email: input.email, telefono: input.telefono },
      'BIENVENIDA_PLATAFORMA'
    )

    const compraId = await otorgarBeneficioReferido({
      companyId: promo.companyId,
      clienteId,
      promocionId: promo.id,
    })
    if (!compraId) return { entregada: false }

    await crearNotificacion({
      userId: input.userId,
      tipo: 'RECOMPENSA_REFERIDO',
      titulo: '🎁 ¡Regalo de bienvenida a MEMBEGO!',
      mensaje: `«${promo.titulo}» ya está en tu wallet con su código QR. Canjéalo en ${promo.company.name}.`,
      href: '/cliente/mis-promociones',
    })

    return { entregada: true, compraId }
  } catch (e) {
    console.error('[bienvenida plataforma] no se pudo entregar:', e)
    return { entregada: false }
  }
}
