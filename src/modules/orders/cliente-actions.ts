'use server'

/**
 * COMMERCE CORE · pedidos — lo que el CLIENTE hace con un pedido YA creado: confirmar
 * el monto, cancelarlo y pedir un QR nuevo. Crear pedidos es del carrito
 * (`modules/checkout`), que es el único camino desde la app.
 *
 * Sesión de cliente obligatoria, y cada acción ubica el pedido entre las fichas de la
 * persona antes de tocarlo: la EMPRESA sale de la base, nunca del navegador.
 *
 * Devuelven un resultado, no lanzan.
 */

import { revalidatePath } from 'next/cache'
import { conEmpresa, sinEmpresa } from '@/lib/tenant'
import { getUser } from '@/lib/auth'
import { getRequestMeta } from '@/lib/server-utils'
import { formSubmitLimiter } from '@/lib/rate-limit'
import { misClienteIds } from '@/modules/cliente/afiliacion'
import { InventarioError } from '@/modules/inventory/errores'
import { PedidoError } from './errores'
import { rutaValida } from '@/modules/storage/comprobantes'
import { avisarComprobante, avisarPasoDelPedido } from './avisos'
import { cancelarPedidoEnTx, confirmarMontoEnTx, recibirComprobanteEnTx, renovarQrEnTx, type ContextoPedido } from './service'

export type ResultadoCliente<T = unknown> = ({ ok: true } & T) | { ok: false; error: string; sinSesion?: boolean }

/** Sesión de CLIENTE. No se exige una ficha en ninguna empresa: cada acción busca el pedido entre las que tenga. */
async function clienteAutenticado() {
  const user = await getUser()
  if (!user || user.metadata.role !== 'CLIENTE') return null
  return user
}

/** Identificador estable de la persona para limitar la frecuencia de envíos. */
const claveDeLimite = (user: NonNullable<Awaited<ReturnType<typeof clienteAutenticado>>>): string => user.metadata.dbUserId ?? user.supabaseId

function aError(e: unknown): { ok: false; error: string } {
  if (e instanceof PedidoError || e instanceof InventarioError) return { ok: false, error: e.message }
  console.error('[pedidos-cliente]', e instanceof Error ? e.message : e)
  return { ok: false, error: 'No se pudo completar la operación. Intenta de nuevo.' }
}

const esObjeto = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const texto = (v: unknown) => (typeof v === 'string' ? v : '')

/** Revalida lo que cambia con un pedido: la lista y el detalle del cliente, y el panel de la empresa. */
function refrescar(companyId?: string) {
  revalidatePath('/cliente/pedidos', 'layout')
  if (companyId) revalidatePath('/admin/pedidos-membego', 'layout')
}

/** Ubica MI pedido (entre todas mis fichas) y devuelve su empresa y la ficha con que se hizo. */
async function ubicarMiPedido(supabaseId: string, pedidoId: string): Promise<{ companyId: string; customerId: string } | null> {
  if (!pedidoId) return null
  const ids = await misClienteIds(supabaseId)
  if (ids.length === 0) return null
  const p = await sinEmpresa('pedidos: ubicar mi pedido', (tx) => tx.membegoOrder.findFirst({ where: { id: pedidoId, customerId: { in: ids } }, select: { companyId: true, customerId: true } }))
  return p
}

async function accionSobreMiPedido<T extends object>(
  pedidoId: string,
  hacer: (companyId: string, customerId: string, ctx: ContextoPedido, tx: Parameters<Parameters<typeof conEmpresa>[1]>[0]) => Promise<T>
): Promise<ResultadoCliente<T>> {
  try {
    const user = await clienteAutenticado()
    if (!user) return { ok: false, error: 'No autorizado.' }
    if (!(await formSubmitLimiter(claveDeLimite(user)))) return { ok: false, error: 'Demasiados intentos. Intenta de nuevo en unos minutos.' }
    const mio = await ubicarMiPedido(user.supabaseId, texto(pedidoId))
    if (!mio) return { ok: false, error: 'El pedido no existe.' }
    const meta = await getRequestMeta()
    const ctx: ContextoPedido = { actor: 'CLIENTE', actorId: user.metadata.dbUserId ?? null, ...meta }
    const r = await conEmpresa(mio.companyId, (tx) => hacer(mio.companyId, mio.customerId, ctx, tx))
    refrescar(mio.companyId)
    return { ok: true, ...r }
  } catch (e) {
    return aError(e)
  }
}

/** Confirma el monto que la persona tiene en pantalla; si cambió entretanto, se rechaza. */
export async function confirmarMontoPedido(entrada: { pedidoId: string; montoVisto: string }): Promise<ResultadoCliente<{ repetido: boolean }>> {
  if (!esObjeto(entrada)) return { ok: false, error: 'Datos no válidos.' }
  return accionSobreMiPedido(texto(entrada.pedidoId), async (companyId, customerId, ctx, tx) => {
    const r = await confirmarMontoEnTx(tx, companyId, texto(entrada.pedidoId), { customerId, montoVisto: texto(entrada.montoVisto) }, ctx)
    return { repetido: r.repetido }
  })
}

/** Cancela mi pedido (solo antes de que la empresa lo acepte). */
export async function cancelarMiPedido(entrada: { pedidoId: string; motivo: string }): Promise<ResultadoCliente<{ repetido: boolean }>> {
  if (!esObjeto(entrada)) return { ok: false, error: 'Datos no válidos.' }
  const r = await accionSobreMiPedido(texto(entrada.pedidoId), async (companyId, customerId, ctx, tx) => {
    const x = await cancelarPedidoEnTx(tx, companyId, texto(entrada.pedidoId), { motivo: texto(entrada.motivo), customerId }, ctx)
    return { repetido: x.repetido, companyId }
  })
  // La empresa se entera de que el cliente canceló (y de que el stock volvió); el cliente recibe la confirmación.
  if (r.ok && !r.repetido) void avisarPasoDelPedido(r.companyId, texto(entrada.pedidoId), 'CANCELADO', 'CLIENTE')
  return r.ok ? { ok: true, repetido: r.repetido } : r
}

/** Pide un QR nuevo para mi pedido listo (el anterior deja de valer). */
export async function renovarQrDeMiPedido(pedidoId: string): Promise<ResultadoCliente> {
  return accionSobreMiPedido(texto(pedidoId), async (companyId, customerId, ctx, tx) => {
    await renovarQrEnTx(tx, companyId, texto(pedidoId), { customerId }, ctx)
    return {}
  })
}

/**
 * Entrega a la tienda el archivo que ya se subió al bucket privado (la ruta la eligió el servidor en `pedirSubidaComprobante`). La ruta tiene
 * que ser de ESTE pedido, y el pedido, de quien lo envía. No es un pago: la tienda lo revisa y lo registra.
 */
export async function enviarComprobanteDePedido(entrada: { pedidoId: string; ruta: string }): Promise<ResultadoCliente> {
  if (!esObjeto(entrada)) return { ok: false, error: 'Datos no válidos.' }
  const pedidoId = texto(entrada.pedidoId)
  const ruta = texto(entrada.ruta)
  if (ruta.length > 200 || !(await rutaValida('pedido-tienda', pedidoId, ruta))) return { ok: false, error: 'No encontramos el archivo. Súbelo otra vez.' }
  const r = await accionSobreMiPedido(pedidoId, async (companyId, customerId, ctx, tx) => {
    await recibirComprobanteEnTx(tx, companyId, pedidoId, { customerId, ruta }, ctx)
    return { companyId }
  })
  if (!r.ok) return r
  void avisarComprobante(r.companyId, pedidoId)
  return { ok: true }
}
