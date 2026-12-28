'use server'

import { conEmpresa, sinEmpresa } from '@/lib/tenant'
import { getUser } from '@/lib/auth'
import { formatMoney, formatPrice } from '@/lib/format'
import {
  ofrecerTransferencia,
  getMetodosParaCompraNueva,
} from '@/modules/pagos/metodosDisponibles'
import { getTokensPublicConfig } from '@/lib/payments/cardnet-tokens'
import { esperaPagoInicial } from './esperaPago'
import { TARIFAS_DEL_PLAN, VEHICULOS_PROTEGIDOS, conPrecioDeSuVehiculo } from '@/modules/membresia/precio'

/**
 * Todo lo que la pantalla de pago necesita, ya listo para la hoja de compra.
 *
 * Es la MISMA decisión que toma `/membresia/[id]` al pintar «Completar pago»
 * (qué métodos se ofrecen, la pasarela, las autorizaciones de tarjeta): se
 * repite aquí para que el cliente pague SIN salir de Planes. Ninguna regla
 * nueva: ante cualquier fallo de un método, ese método simplemente no se
 * ofrece y los demás siguen; «en la sucursal» siempre existe.
 *
 * Solo devuelve datos serializables y la config PÚBLICA de la pasarela (nunca
 * la llave privada).
 */
export interface PagoEnHojaDatos {
  membershipId: string
  companyName: string
  logoUrl: string | null
  planNombre: string
  precioTexto: string
  descuentoTexto: string | null
  totalTexto: string
  /** Para el botón de tarjeta, con el formato que ya usa la pantalla de pago. */
  montoTexto: string
  transferencias: {
    id: string
    nombre: string
    titular: string | null
    numeroCuenta: string | null
    tipoCuenta: string | null
    instrucciones: string | null
  }[]
  presenciales: { id: string; nombre: string; instrucciones: string | null }[]
  sucursales: { id: string; nombre: string; direccion: string | null }[]
  avisoPresencialEnviado: boolean
  referencia: string | null
  transferenciaDisponible: boolean
  tarjetaDisponible: boolean
  tokensConfig: {
    publicKey: string
    captureUrl: string
    scriptUrl: string
    ambiente?: 'pruebas' | 'produccion'
  } | null
}

export type PagoEnHojaResultado = { ok: true; datos: PagoEnHojaDatos } | { ok: false; error: string }

export async function cargarPagoEnHoja(membershipId: string): Promise<PagoEnHojaResultado> {
  try {
    const user = await getUser()
    if (!user || user.metadata.role !== 'CLIENTE') {
      return { ok: false, error: 'No autorizado.' }
    }

    const membership = await sinEmpresa(
      'pago en hoja: la persona puede tener membresías en varios negocios',
      (tx) =>
        tx.membership.findUnique({
          where: { id: membershipId },
          include: {
            cliente: { include: { company: true } },
            plan: { include: { preciosPorCategoria: TARIFAS_DEL_PLAN } },
            vehiculos: VEHICULOS_PROTEGIDOS,
            metodoPago: { select: { tipo: true } },
          },
        }).then((m) => m && conPrecioDeSuVehiculo(m))
    )
    // Propiedad por PERSONA, como en `/membresia/[id]`: la compra puede ser de cualquiera de sus negocios.
    if (!membership || membership.cliente.supabaseId !== user.supabaseId) {
      return { ok: false, error: 'No encontramos esa compra.' }
    }
    // La misma lista que `/membresia/[id]`: incluye PENDIENTE_PAGO (comprobante
    // enviado, cobro sin cerrar), que puede completar o corregir su pago.
    if (!esperaPagoInicial(membership.estado)) {
      return { ok: false, error: 'Esta compra ya no está pendiente de pago.' }
    }

    const companyId = membership.cliente.companyId
    const company = membership.cliente.company
    const descuento = Number(membership.descuentoBienvenida ?? 0)
    const total = Math.max(0, membership.plan.precio - descuento)

    const comprometidaConTransferencia =
      membership.metodoPago?.tipo === 'TRANSFERENCIA' || membership.comprobanteUrl != null
    const transferenciaActiva = await ofrecerTransferencia(companyId, comprometidaConTransferencia)
    // La tarjeta, además, solo dentro de la ficha activa: las rutas de pago no aceptan otra.
    const tarjetaDisponible =
      membership.clienteId === user.metadata.clienteId &&
      (await getMetodosParaCompraNueva(companyId)
        .then((m) => m.disponibles.includes('CARDNET'))
        .catch(() => false))
    const tokens = tarjetaDisponible ? getTokensPublicConfig() : null

    const [metodos, sucursales] = await conEmpresa(companyId, (tx) =>
      Promise.all([
        tx.metodoPago.findMany({
          where: {
            companyId,
            activo: true,
            ...(transferenciaActiva ? {} : { tipo: 'PRESENCIAL' as const }),
          },
          orderBy: { createdAt: 'asc' },
        }),
        tx.sucursal.findMany({
          where: { companyId, activa: true },
          select: { id: true, nombre: true, direccion: true },
          orderBy: { nombre: 'asc' },
        }),
      ])
    )

    const datos: PagoEnHojaDatos = {
      membershipId: membership.id,
      companyName: company.name,
      logoUrl: company.logoUrl ?? null,
      planNombre: membership.plan.nombre,
      precioTexto: formatMoney(membership.plan.precio, company),
      descuentoTexto: descuento > 0 ? formatMoney(descuento, company) : null,
      totalTexto: formatMoney(total, company),
      montoTexto: formatPrice(total, company),
      transferencias: metodos
        .filter((m) => m.tipo === 'TRANSFERENCIA')
        .map((m) => ({
          id: m.id,
          nombre: m.nombre,
          titular: m.titular,
          numeroCuenta: m.numeroCuenta,
          tipoCuenta: m.tipoCuenta,
          instrucciones: m.instrucciones,
        })),
      presenciales: metodos
        .filter((m) => m.tipo === 'PRESENCIAL')
        .map((m) => ({ id: m.id, nombre: m.nombre, instrucciones: m.instrucciones })),
      sucursales,
      avisoPresencialEnviado:
        membership.metodoPago?.tipo === 'PRESENCIAL' && !membership.comprobanteUrl,
      referencia: membership.referencia,
      transferenciaDisponible: transferenciaActiva,
      tarjetaDisponible,
      tokensConfig: tokens
        ? {
            publicKey: tokens.publicKey,
            captureUrl: tokens.captureUrl,
            scriptUrl: tokens.scriptUrl,
            ambiente: tokens.ambiente,
          }
        : null,
    }
    return { ok: true, datos }
  } catch (e) {
    console.error('[membresia] cargarPagoEnHoja error:', e)
    return { ok: false, error: 'No pudimos abrir el pago. Inténtalo de nuevo.' }
  }
}
