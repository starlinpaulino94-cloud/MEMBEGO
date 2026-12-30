import 'server-only'
import { promocionExclusivaPara } from '@/modules/promociones/exclusiva'
import type { SessionUser } from '@/types'
import { conEmpresa, sinEmpresa } from '@/lib/tenant'
import { getRequestMeta } from '@/lib/server-utils'
import { formSubmitLimiter } from '@/lib/rate-limit'
import { activarCompraPromocion } from '@/modules/pagos/activacionCompra'
import {
  registrarTransicionCompra,
  validarVentanaAdquisicion,
  estadoLimiteCliente,
  mensajeLimitePorCliente,
} from '@/modules/promociones/compra'
import { asegurarClienteEnEmpresa, fichaEnEmpresa } from '@/modules/cliente/afiliacion'
import { requisitosParaPromocion } from '@/modules/elegibilidad'
import { desbloqueoHabilitado, type DesbloqueoHabilitado } from '@/modules/desbloqueos/acceso'
import { VISIBILIDAD_DESBLOQUEO, precioConDesbloqueo } from '@/modules/desbloqueos/reglas'
import { empresaSuspendida, MENSAJE_NEGOCIO_SUSPENDIDO } from '@/modules/empresas/suspension'

const ESTADOS_VIVOS = ['SOLICITADA', 'PENDIENTE_PAGO', 'EN_VALIDACION', 'APROBADA', 'ACTIVA'] as const

export type SolicitudCompraPromocion =
  | { readonly success: true; readonly compraId: string; readonly activada: boolean }
  | {
      readonly error: string
      readonly compraId?: string
      /**
       * Falta el vehículo: la empresa de la promoción trabaja con vehículos y la
       * persona aún no tiene uno completo allí. La UI la manda a registrarlo y
       * la devuelve a la promoción (`empresaId` dice en qué negocio se registra).
       */
      readonly requiereVehiculo?: true
      readonly empresaId?: string
    }

/** Mensaje al cliente cuando le falta el vehículo para adquirir una promoción. */
export const MENSAJE_VEHICULO_PROMOCION =
  'Para adquirir esta promoción primero registra tu vehículo con su placa y categoría.'

export async function adquirirPromocion(
  user: SessionUser,
  promocionId: string
): Promise<SolicitudCompraPromocion> {
  if (user.metadata.role !== 'CLIENTE') {
    return { error: 'Inicia sesión como cliente para adquirir promociones.' }
  }
  // Una cuenta general no tiene ficha activa: se le crea la del negocio de la promoción al adquirir.
  const fichaActivaId = user.metadata.clienteId ?? null
  if (!(await formSubmitLimiter(fichaActivaId ?? user.supabaseId))) {
    return { error: 'Demasiados intentos. Intenta de nuevo en unos minutos.' }
  }
  if (!promocionId.trim()) return { error: 'Promoción no especificada.' }

  const [cliente, promo] = await sinEmpresa(
    'promociones: lookup de cliente y promoción por id (pertenencia se valida después)',
    (tx) =>
      Promise.all([
        fichaActivaId ? tx.cliente.findUnique({ where: { id: fichaActivaId } }) : null,
        tx.promocion.findUnique({ where: { id: promocionId } }),
      ])
  )
  if (fichaActivaId && (!cliente || cliente.supabaseId !== user.supabaseId)) return { error: 'Cliente no encontrado.' }
  if (!promo) return { error: 'Promoción no encontrada.' }
  if (await empresaSuspendida(promo.companyId)) return { error: MENSAJE_NEGOCIO_SUSPENDIDO }

  const ventana = validarVentanaAdquisicion(promo)
  if (!ventana.ok) return { error: ventana.mensaje ?? 'Esta promoción no está disponible.' }

  // «Solo por desbloqueo»: se comprueba en el servidor, con la ficha del
  // cliente EN la empresa de la promoción (sin crearla: si no la tiene, no
  // desbloqueó nada).
  let desbloqueo: DesbloqueoHabilitado | null = null
  if (promo.visibilidad === VISIBILIDAD_DESBLOQUEO) {
    desbloqueo = await conEmpresa(promo.companyId, async (tx) => {
      const ficha = await tx.cliente.findFirst({
        where: { supabaseId: user.supabaseId, companyId: promo.companyId },
        select: { id: true },
      })
      return ficha ? desbloqueoHabilitado(tx, promo.id, ficha.id) : null
    })
    if (!desbloqueo) {
      return { error: 'Esta promoción se desbloquea cumpliendo otra. Aún no la tienes habilitada.' }
    }
  }

  // Exclusiva: solo quien el negocio eligió. A los demás se les contesta como si no existiera.
  if (
    promo.visibilidad === 'exclusiva' &&
    !(await conEmpresa(promo.companyId, (tx) =>
      tx.promocion.count({ where: { id: promo.id, AND: [promocionExclusivaPara({ supabaseId: user.supabaseId })] } })
    ))
  ) {
    return { error: 'Promoción no encontrada.' }
  }

  // Privada = para quienes siguen el negocio (son sus clientes). No pide membresía. A quien aún no lo sigue no se
  // le afilia por adquirirla: la empresa pasaría a ver sus datos sin que lo haya pedido.
  if (promo.visibilidad === 'privada' && !(await fichaEnEmpresa(user.supabaseId, promo.companyId))) {
    return { error: 'Sigue a este negocio para obtener esta promoción.' }
  }

  // VEHÍCULO — solo en negocios que trabajan con vehículos, y solo al adquirir
  // algo nuevo (lo que ya tiene vivo se le muestra tal cual, sin pedirle nada).
  // Se mira ANTES de afiliarla: rechazar no debe dejar una ficha creada ni un
  // negocio seguido. Para registrar el vehículo sí se crea la ficha, allí.
  const faltaVehiculo = await requisitosParaPromocion({
    companyId: promo.companyId,
    supabaseId: user.supabaseId,
  })
  if (!faltaVehiculo.canProceed) {
    const fichaPrevia =
      promo.companyId === cliente?.companyId
        ? cliente.id
        : await fichaEnEmpresa(user.supabaseId, promo.companyId)
    const vivaPrevia = fichaPrevia
      ? await conEmpresa(promo.companyId, (tx) =>
          tx.productoCompra.findFirst({
            where: { clienteId: fichaPrevia, promocionId: promo.id, estado: { in: [...ESTADOS_VIVOS] } },
            select: { id: true, estado: true },
          })
        )
      : null
    if (!vivaPrevia) {
      return {
        error: MENSAJE_VEHICULO_PROMOCION,
        requiereVehiculo: true,
        empresaId: promo.companyId,
      }
    }
  }

  let clienteId: string
  if (cliente && promo.companyId === cliente.companyId) {
    clienteId = cliente.id
  } else {
    const alta = await asegurarClienteEnEmpresa(user.supabaseId, user.email, promo.companyId)
    if ('error' in alta) return alta
    clienteId = alta.clienteId
  }

  const viva = await conEmpresa(promo.companyId, (tx) =>
    tx.productoCompra.findFirst({
      where: { clienteId, promocionId: promo.id, estado: { in: [...ESTADOS_VIVOS] } },
      select: { id: true, estado: true },
    })
  )
  if (viva) {
    return {
      error: viva.estado === 'ACTIVA'
        ? 'Ya tienes esta promoción activa.'
        : 'Ya tienes una compra de esta promoción en proceso.',
      compraId: viva.id,
    }
  }

  if (promo.limitePorCliente != null) {
    const limite = await conEmpresa(promo.companyId, (tx) =>
      estadoLimiteCliente(clienteId, promo.id, promo.limitePorCliente, tx)
    )
    if (limite.alcanzado) return { error: mensajeLimitePorCliente(promo.limitePorCliente) }
  }

  // Quien desbloqueó paga el precio especial de la regla, si lo tiene.
  const precioFinal = precioConDesbloqueo(
    promo.precio === null ? null : Number(promo.precio),
    desbloqueo?.precioEspecial ?? null
  )
  const gratis = precioFinal <= 0
  const compra = await conEmpresa(promo.companyId, async (tx) => {
    const creada = await tx.productoCompra.create({
      data: {
        tipo: 'PROMOCION',
        estado: gratis ? 'SOLICITADA' : 'PENDIENTE_PAGO',
        companyId: promo.companyId,
        clienteId,
        promocionId: promo.id,
        precioCongelado: desbloqueo?.precioEspecial != null ? precioFinal : promo.precio,
        usosIncluidos: promo.usosPorCompra,
      },
    })
    await registrarTransicionCompra(tx, {
      compraId: creada.id,
      desde: null,
      hacia: 'SOLICITADA',
      motivo: 'Solicitud del cliente',
      userId: user.metadata.dbUserId || null,
    })
    if (!gratis) {
      await registrarTransicionCompra(tx, {
        compraId: creada.id,
        desde: 'SOLICITADA',
        hacia: 'PENDIENTE_PAGO',
        motivo: 'Esperando transferencia del cliente',
        userId: user.metadata.dbUserId || null,
      })
    }
    return creada
  })

  const { vincularCompraSiEsPaso } = await import('@/modules/campanas/cadena')
  await vincularCompraSiEsPaso(compra.id, promo.id, clienteId)

  if (gratis) {
    const meta = await getRequestMeta()
    const res = await activarCompraPromocion(compra.id, user.metadata.dbUserId || null, meta, {
      motivo: 'Promoción gratuita: activación directa',
    })
    if (!res.ok) return { error: res.error }
  }

  return { success: true, compraId: compra.id, activada: gratis }
}
