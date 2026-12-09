/**
 * Fase E5 · Punto de activación ÚNICO para compras de productos comerciales
 * (promociones). Espejo de `activarMembresia`: tanto la aprobación manual del
 * admin como las pasarelas futuras (puerto de pagos) deben invocar esta
 * función.
 *
 * IMPORTANTE: SIN 'use server'. Función interna de servidor: confía en que el
 * llamador autorizó la operación (rol + pertenencia a la empresa). Exponerla
 * como Server Action permitiría activar compras sin pagar.
 */

import { conEmpresa, sinEmpresa } from '@/lib/tenant'
import { consumirCupoPromocion } from '@/modules/promociones/cupo'
import { crearNotificacion } from '@/modules/notificaciones/service'
import { emitirEventoEstrategia } from '@/modules/estrategias/eventos'
import { procesarReferidoCompletado } from '@/modules/referidos/actions'
import { procesarConversionGrowth } from '@/modules/growth/registro'
import {
  calcularVencimientoBeneficio,
  registrarTransicionCompra,
} from '@/modules/promociones/compra'
import { nuevoTokenQr, vencimientoQr } from '@/modules/qr/token'

type Meta = { ipAddress: string | null; userAgent: string | null }
type FulfillmentClaim = { intentoId: string; claimAt: Date }

type ActivarCompraResult =
  | { ok: true; compraId: string; clienteId: string; companyId: string; promoTitulo: string }
  | { ok: false; error: string }

// Estados desde los que se permite activar una compra.
const ESTADOS_ACTIVABLES = ['SOLICITADA', 'PENDIENTE_PAGO', 'EN_VALIDACION', 'APROBADA', 'RECHAZADA'] as const

export async function activarCompraPromocion(
  compraId: string,
  userId: string | null,
  meta: Meta,
  opts: { motivo?: string; fulfillmentClaim?: FulfillmentClaim } = {}
): Promise<ActivarCompraResult> {
  let compra = await sinEmpresa(
    'pagos: localizar compra de promoción por id (su empresa se deriva de la compra)',
    (tx) =>
      tx.productoCompra.findUnique({
        where: { id: compraId },
        include: { promocion: true, cliente: true },
      })
  )
  if (!compra) return { ok: false, error: 'Compra no encontrada.' }
  if (compra.estado === 'ACTIVA') return { ok: false, error: 'La compra ya está activa.' }

  // Regalos P2P (R3): si la compra es un regalo, se entrega al beneficiario
  // ANTES de activar — el QR y las notificaciones le llegan a él, no al
  // comprador (la factura de venta sigue saliendo a nombre de quien pagó,
  // porque los callers capturan al cliente antes de activar).
  const { entregarCompraABeneficiario, resolverRegaloPagado } = await import(
    '@/modules/regalos/entrega'
  )
  if (await entregarCompraABeneficiario(compra)) {
    compra = await sinEmpresa(
      'pagos: re-leer compra de promoción por id tras entregar un regalo (empresa se deriva de la compra)',
      (tx) =>
        tx.productoCompra.findUnique({
          where: { id: compraId },
          include: { promocion: true, cliente: true },
        })
    )
    if (!compra) return { ok: false, error: 'Compra no encontrada.' }
  }
  if (!(ESTADOS_ACTIVABLES as readonly string[]).includes(compra.estado)) {
    return { ok: false, error: `No se puede activar una compra en estado ${compra.estado}.` }
  }
  const promo = compra.promocion
  if (!promo) return { ok: false, error: 'La promoción de esta compra ya no existe.' }

  const now = new Date()
  const monto = Number(compra.precioCongelado ?? promo.precio ?? 0)

  const cid = compra.companyId
  const idCompra = compra.id
  const estadoCompra = compra.estado
  const clienteIdCompra = compra.clienteId
  const usosIncluidos = compra.usosIncluidos

  try {
    await conEmpresa(cid, async (tx) => {
      let datosCobro: { canal: string | null; intentoId: string } | null = null
      if (opts.fulfillmentClaim) {
        const claim = await tx.pagoIntento.updateMany({
          where: {
            id: opts.fulfillmentClaim.intentoId,
            companyId: cid,
            estado: 'APROBADO',
            fulfillmentEstado: 'PROCESANDO',
            updatedAt: opts.fulfillmentClaim.claimAt,
          },
          data: {
            fulfillmentEstado: 'COMPLETADA',
            fulfillmentAt: now,
            fulfillmentError: null,
          },
        })
        if (claim.count !== 1) throw new Error('FULFILLMENT_CLAIM_LOST')
        const cobro = await tx.pagoIntento.findUnique({ where: { id: opts.fulfillmentClaim.intentoId }, select: { canal: true } })
        datosCobro = { canal: cobro?.canal ?? null, intentoId: opts.fulfillmentClaim.intentoId }
      }

      // Cupo atómico: `canjes` cuenta entregas contra `maxCanjes`. La consulta
      // vivía aquí; se mudó a `promociones/cupo.ts` cuando las recompensas del
      // Growth Engine pasaron a descontar también. Dos copias de un guard de
      // concurrencia son dos sitios donde arreglarlo, y solo se arregla uno.
      if (!(await consumirCupoPromocion(tx, promo.id))) throw new Error('CUPO_AGOTADO')

      // Guard anti-doble-activación (mismo patrón que el QR de un solo uso).
      const upd = await tx.productoCompra.updateMany({
        where: { id: idCompra, estado: estadoCompra },
        data: {
          estado: 'ACTIVA',
          fechaActivacion: now,
          fechaVencimiento: calcularVencimientoBeneficio(promo, now),
          usosRestantes: usosIncluidos,
          pagoConfirmado: true,
          montoPagado: monto,
          rechazadoReason: null,
          aprobadaPorId: userId,
        },
      })
      if (upd.count === 0) throw new Error('ESTADO_CAMBIADO')

      await registrarTransicionCompra(tx, {
        compraId: idCompra,
        desde: estadoCompra,
        hacia: 'ACTIVA',
        motivo: opts.motivo ?? 'Pago validado por el administrador',
        userId,
      })

      // QR único de la compra — el MISMO sistema que las membresías.
      const qr = await tx.qrToken.create({
        data: { clienteId: clienteIdCompra, compraId: idCompra, token: nuevoTokenQr(), expiraAt: vencimientoQr() },
      })

      await tx.auditLog.createMany({
        data: [
          {
            companyId: cid,
            userId,
            accion: 'QR_GENERADO',
            entidadTipo: 'QrToken',
            entidadId: qr.id,
            payload: { clienteId: clienteIdCompra, compraId: idCompra, motivo: 'activacion_compra_promocion' },
            ...meta,
          },
          {
            companyId: cid,
            userId,
            accion: 'PAGO_APROBADO',
            entidadTipo: 'ProductoCompra',
            entidadId: idCompra,
            payload: {
              promocionId: promo.id,
              clienteId: clienteIdCompra,
              monto,
              ...(datosCobro ? { metodo: 'TARJETA', canal: datosCobro.canal, intentoId: datosCobro.intentoId } : {}),
            },
            ...meta,
          },
        ],
      })
    })
  } catch (e) {
    if (e instanceof Error && e.message === 'CUPO_AGOTADO') {
      return { ok: false, error: 'La promoción está agotada: se alcanzó el límite de ventas.' }
    }
    if (e instanceof Error && e.message === 'ESTADO_CAMBIADO') {
      return { ok: false, error: 'La compra cambió de estado; recarga e intenta de nuevo.' }
    }
    if (e instanceof Error && e.message === 'FULFILLMENT_CLAIM_LOST') {
      return { ok: false, error: 'FULFILLMENT_CLAIM_LOST' }
    }
    console.error('[pagos] activarCompraPromocion:', e)
    return { ok: false, error: 'No se pudo activar la compra.' }
  }

  // Notificación al cliente + bus de estrategias (fuera de la transacción,
  // nunca rompen la activación).
  const supabaseIdCliente = compra.cliente.supabaseId
  const clienteUser = await sinEmpresa(
    'pagos: localizar usuario por supabaseId para notificar al cliente',
    (tx) => tx.user.findUnique({ where: { supabaseId: supabaseIdCliente }, select: { id: true } })
  ).catch(() => null)
  if (clienteUser) {
    await crearNotificacion({
      userId: clienteUser.id,
      tipo: 'PAGO_APROBADO',
      titulo: 'Promoción activada',
      mensaje: `Tu compra de «${promo.titulo}» fue aprobada. Ya puedes usar tu QR.`,
      href: `/cliente/mis-promociones/${compra.id}`,
    })
  }
  await emitirEventoEstrategia({
    companyId: compra.companyId,
    type: 'cliente.compro_servicio',
    subjectId: compra.clienteId,
    payload: {
      cliente: {
        nombre: compra.cliente.nombre,
        email: compra.cliente.email ?? null,
        telefono: compra.cliente.telefono ?? null,
      },
      // `promocion` (título) se mantiene para no romper las automatizaciones
      // que ya lo leen; el objeto lleva la identidad ESTABLE, que es lo que un
      // sistema satélite necesita para casar la oferta con su catálogo.
      compra: { tipo: 'promocion', monto, promocion: promo.titulo, promocionId: promo.id },
      promocion: { id: promo.id, titulo: promo.titulo, slug: promo.slug ?? null },
    },
  })

  // Fase E6: la PRIMERA compra confirmada (de cualquier producto) convierte al
  // referido. Antes solo contaban las membresías aprobadas por el admin.
  try {
    const [membresiasPrevias, comprasPrevias] = await conEmpresa(cid, async (tx) => {
      const [membresias, compras] = await Promise.all([
        tx.membership.count({
          where: { clienteId: clienteIdCompra, companyId: cid, pagoConfirmado: true },
        }),
        tx.productoCompra.count({
          where: {
            clienteId: clienteIdCompra,
            companyId: cid,
            pagoConfirmado: true,
            id: { not: idCompra },
          },
        }),
      ])
      return [membresias, compras]
    })
    if (membresiasPrevias === 0 && comprasPrevias === 0) {
      await procesarReferidoCompletado(clienteIdCompra, cid, {
        origen: 'COMPRA',
        monto,
      })
    }
    // Growth Engine 3.0: recompensas configurables del evento COMPRA.
    await procesarConversionGrowth(clienteIdCompra, cid, {
      trigger: 'COMPRA',
    })
  } catch (e) {
    console.error('[pagos] referido en compra:', e)
  }

  // Regalos P2P (R3): si esta compra venía envuelta en un regalo, se marca
  // entregado y se avisa a ambas partes. Nunca rompe la activación.
  await resolverRegaloPagado({ compraId: compra.id })

  // Reglas de desbloqueo: «cuando el cliente adquiere esta promoción». Nunca
  // lanza; un fallo aquí no puede deshacer la activación ya confirmada.
  const { dispararReglas } = await import('@/modules/desbloqueos/motor')
  const { marcarDesbloqueoUsado } = await import('@/modules/desbloqueos/acceso')
  // Si se compró con un desbloqueo (promoción «solo por desbloqueo»), se gasta
  // ahora que la compra quedó activa.
  if (promo.visibilidad === 'desbloqueo') {
    await conEmpresa(cid, (tx) =>
      marcarDesbloqueoUsado(tx, { promocionId: promo.id, clienteId: clienteIdCompra, compraId: idCompra })
    ).catch((e) => console.error('[desbloqueos] marcar usado', e))
  }
  await dispararReglas('ADQUISICION', compra.id)

  return {
    ok: true,
    compraId: compra.id,
    clienteId: compra.clienteId,
    companyId: compra.companyId,
    promoTitulo: promo.titulo,
  }
}
