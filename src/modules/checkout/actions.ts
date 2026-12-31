'use server'

/**
 * MARKETPLACE CHECKOUT · acciones (Fase 8).
 *
 * `resumirCarrito` es PÚBLICA (el carrito se arma sin cuenta): solo lee lo que ya es público del catálogo de un
 * negocio publicado, con un límite por IP, y devuelve precios y existencias de HOY.
 *
 * `hacerCheckout` es del CLIENTE (sesión de cliente obligatoria). Lo que cruza al servicio sale SIEMPRE de la
 * sesión y de la base, nunca del navegador:
 *  · la EMPRESA se deduce de las variantes del carrito (todas tienen que ser del mismo negocio);
 *  · la FICHA de cliente es la de esa persona en esa empresa (se crea si no la tiene: pagar es la señal de interés);
 *  · el PRECIO sale del catálogo y la rebaja de las ofertas vivas; el navegador solo dice qué variante, cuántas y el total que
 *    la persona tenía delante (para NO crear el pedido si saldría por otro);
 *  · el CANAL solo admite los que no necesitan verificar nada (navegación, búsqueda, directo).
 */

import { revalidatePath, revalidateTag } from 'next/cache'
import { conEmpresa, sinEmpresa } from '@/lib/tenant'
import { getUser } from '@/lib/auth'
import { getRequestMeta } from '@/lib/server-utils'
import { createRateLimiter, formSubmitLimiter, getClientIdentifier } from '@/lib/rate-limit'
import { headers } from 'next/headers'
import { asegurarClienteEnEmpresa } from '@/modules/cliente/afiliacion'
import { MENSAJE_VEHICULO_SERVICIO, faltaVehiculoParaServicio } from '@/modules/elegibilidad'
import { NAV_CLIENTE_TAG } from '@/modules/cliente/cacheTags'
import { InventarioError } from '@/modules/inventory/errores'
import { avisarStockBajo } from '@/modules/inventory/avisos'
import { PedidoError } from '@/modules/orders/errores'
import { avisarPasoDelPedido } from '@/modules/orders/avisos'
import { empresaRecibePedidos } from '@/modules/orders/publico'
import type { ContextoPedido } from '@/modules/orders/service'
import { MAX_LINEAS_CARRITO, MAX_NEGOCIOS_EN_CARRITO, leerCarrito, type LineaDeCarrito } from './domain'
import { aResumenPublico, crearPedidoDelCarritoEnTx, problemaDelPedidoEnTx, resumenDelCarritoEnTx, type RenglonResumido, type ResumenPublico } from './service'
import { fichaDeQuienPregunta, haySesionDeCliente, opcionesDeCheckout, transferenciaDisponible } from './publico'
import type { TiendaParaPagar } from './carrito-nuevo'
import { empresaOfreceOfertas } from '@/modules/deals/publico'
import { OfertaError } from '@/modules/deals/errores'
import { refrescarVitrinasDeOfertas } from '@/modules/deals/vitrinas'
import { emitirEventoEstrategia } from '@/modules/estrategias/eventos'
import { AUTOMATION_EVENTS } from '@/lib/automation/domain/events'

export type Resultado<T> = ({ ok: true } & T) | { ok: false; error: string; sinSesion?: boolean; /** El total ya no es el que se vio: hay que volver a enseñarlo. */ precioCambio?: boolean; /** Falta el vehículo para un servicio del pedido. */ requiereVehiculo?: true; empresaId?: string }

// El carrito se refresca al cambiar cantidades: un límite más holgado que el de los formularios.
const limiteLecturas = createRateLimiter({ interval: 60 * 1000, maxRequests: 90, name: 'carrito' })

const limitePago = createRateLimiter({ interval: 60 * 1000, maxRequests: 90, name: 'carrito-pago' })

/** La clave del navegador va dentro de `cli:<cliente>:<clave>` y el pedido admite 120 en total: con el prefijo (≈31) cabe hasta 89. */
const MAX_CLAVE_DEL_ENVIO = 80

const texto = (v: unknown) => (typeof v === 'string' ? v : '')
const esObjeto = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** Las líneas que manda el navegador, saneadas con la misma regla que lo guardado. */
function lineasLimpias(v: unknown): LineaDeCarrito[] {
  const c = leerCarrito({ v: 1, negocios: { x: Array.isArray(v) ? v : [] } })
  return (c.negocios.x ?? []).slice(0, MAX_LINEAS_CARRITO)
}

function aError(e: unknown): { ok: false; error: string; precioCambio?: boolean } {
  // Una oferta que se escapó mientras se pagaba cambia el total: se vuelve a enseñar.
  if (e instanceof OfertaError || (e instanceof PedidoError && e.codigo === 'PRECIO_CAMBIO')) return { ok: false, error: e.message, precioCambio: true }
  if (e instanceof PedidoError || e instanceof InventarioError) return { ok: false, error: e.message }
  console.error('[checkout]', e instanceof Error ? e.message : e)
  return { ok: false, error: 'No se pudo completar la operación. Intenta de nuevo.' }
}

export interface EmpresaDelCarrito {
  slug: string
  nombre: string
  sucursales: { id: string; nombre: string }[]
}

/** El carrito de un negocio con precios y existencias de hoy. Sin sesión. */
export async function resumirCarrito(entrada: { companySlug: string; sucursalId?: string | null; lineas: unknown }): Promise<Resultado<{ empresa: EmpresaDelCarrito; resumen: ResumenPublico }>> {
  try {
    if (!esObjeto(entrada)) return { ok: false, error: 'Datos no válidos.' }
    const h = await headers()
    if (!(await limiteLecturas(getClientIdentifier({ headers: h })))) return { ok: false, error: 'Demasiadas consultas. Espera un momento.' }
    const slug = texto(entrada.companySlug)
    const empresa = await sinEmpresa('checkout: empresa pública de un carrito (por slug)', (tx) =>
      tx.company.findFirst({
        where: { slug, isPublished: true, isActive: true, esDemo: false },
        select: { id: true, slug: true, name: true, sucursales: { where: { activa: true }, select: { id: true, nombre: true }, orderBy: [{ nombre: 'asc' }, { id: 'asc' }] } },
      })
    )
    // «No existe» y «no recibe pedidos» se ven igual.
    if (!empresa || !(await empresaRecibePedidos(empresa.id))) return { ok: false, error: 'Este negocio no recibe pedidos por ahora.' }
    const sucursalId = texto(entrada.sucursalId)
    const lineas = lineasLimpias(entrada.lineas)
    // La lectura es pública: la sesión (si hay) solo decide cuánto detalle de existencias se enseña, nunca si se responde.
    const conSesionDeCliente = await haySesionDeCliente()
    const ofertas = (await empresaOfreceOfertas(empresa.id)) ? { customerId: conSesionDeCliente ? await fichaDeQuienPregunta(empresa.id) : null } : undefined
    const resumen = await conEmpresa(empresa.id, (tx) => resumenDelCarritoEnTx(tx, empresa.id, lineas, empresa.sucursales.some((s) => s.id === sucursalId) ? sucursalId : null, ofertas))
    return { ok: true, empresa: { slug: empresa.slug, nombre: empresa.name, sucursales: empresa.sucursales }, resumen: aResumenPublico(resumen, { conSesionDeCliente }) }
  } catch (e) {
    return aError(e)
  }
}

/**
 * Lo que la pantalla de pago del diseño nuevo necesita de cada negocio: dónde se recoge, si recibe transferencia y si lo pedido se puede
 * recoger en esa sucursal. Si la persona no ha elegido sucursal, se propone la que más puede entregar de lo pedido. No crea ni aparta nada.
 */
export async function prepararPago(tiendas: unknown): Promise<Resultado<{ tiendas: TiendaParaPagar[] }>> {
  try {
    const user = await getUser()
    if (!user) return { ok: false, error: 'Inicia sesión para hacer tu pedido.', sinSesion: true }
    if (user.metadata.role !== 'CLIENTE') return { ok: false, error: 'Los pedidos se hacen con una cuenta de cliente.' }
    if (!(await limitePago(user.supabaseId))) return { ok: false, error: 'Demasiadas consultas. Espera un momento.' }
    const pedidas = (Array.isArray(tiendas) ? tiendas : []).filter(esObjeto).slice(0, MAX_NEGOCIOS_EN_CARRITO)
    const listas = await Promise.all(
      pedidas.map(async (t): Promise<TiendaParaPagar | null> => {
        const opciones = await opcionesDeCheckout(texto(t.slug))
        const lineas = lineasLimpias(t.lineas)
        if (!opciones || lineas.length === 0) return null
        const { companyId, sucursales } = opciones
        const elegida = sucursales.find((s) => s.id === t.sucursalId)
        const enSucursal = async (sucursalId: string) => ({ sucursalId, renglones: (await conEmpresa(companyId, (tx) => resumenDelCarritoEnTx(tx, companyId, lineas, sucursalId))).renglones })
        // Cuántas de las unidades pedidas se pueden recoger ahí.
        const alcanza = (renglones: readonly RenglonResumido[]) => renglones.reduce((n, r) => n + Math.min(r.cantidad, r.problema === null ? r.cantidad : (r.existencias ?? 0)), 0)
        let mejor = await enSucursal((elegida ?? sucursales[0]!).id)
        for (const s of elegida ? [] : sucursales.slice(1)) {
          if (mejor.renglones.every((r) => r.problema === null)) break
          const otra = await enSucursal(s.id)
          if (alcanza(otra.renglones) > alcanza(mejor.renglones)) mejor = otra
        }
        return {
          slug: opciones.slug,
          nombre: opciones.nombre,
          horario: opciones.horario,
          sucursales,
          sucursalId: mejor.sucursalId,
          transferencia: opciones.transferencia,
          problemas: Object.fromEntries(mejor.renglones.flatMap((r) => (r.problema ? [[r.varianteId, r.problema]] : []))),
        }
      })
    )
    return { ok: true, tiendas: listas.filter((t) => t !== null) }
  } catch (e) {
    return aError(e)
  }
}

/** Paga el carrito de UN negocio: crea el pedido esperando a la empresa y aparta las existencias. */
export async function hacerCheckout(entrada: {
  lineas: unknown
  sucursalId: string
  metodo: string
  notas?: string
  origen?: string
  clave: string
  /** El total que la persona tenía delante. */
  montoVisto?: string
}): Promise<Resultado<{ pedidoId: string; code: string; total: string; repetido: boolean }>> {
  try {
    const user = await getUser()
    if (!user) return { ok: false, error: 'Inicia sesión para hacer tu pedido.', sinSesion: true }
    if (user.metadata.role !== 'CLIENTE') return { ok: false, error: 'Los pedidos se hacen con una cuenta de cliente.' }
    if (!esObjeto(entrada)) return { ok: false, error: 'Datos no válidos.' }
    if (!(await formSubmitLimiter(user.metadata.dbUserId ?? user.supabaseId))) return { ok: false, error: 'Demasiados intentos. Intenta de nuevo en unos minutos.' }

    const lineas = lineasLimpias(entrada.lineas)
    if (lineas.length === 0) return { ok: false, error: 'Tu carrito está vacío.' }
    const sucursalId = texto(entrada.sucursalId)
    if (!sucursalId) return { ok: false, error: 'Elige la sucursal donde recogerás tu pedido.' }
    const clave = texto(entrada.clave)
    if (clave === '' || clave.length > MAX_CLAVE_DEL_ENVIO) return { ok: false, error: 'Recarga la página e inténtalo de nuevo.' }

    // La empresa sale de las variantes: todas del mismo negocio, publicado y que recibe pedidos.
    const variantes = await sinEmpresa('checkout: empresa de las variantes del carrito', (tx) =>
      tx.catalogVariant.findMany({
        where: { id: { in: lineas.map((l) => l.varianteId) } },
        select: { id: true, companyId: true, item: { select: { company: { select: { isPublished: true, isActive: true, esDemo: true } } } } },
      })
    )
    const empresas = new Set(variantes.map((v) => v.companyId))
    if (variantes.length !== new Set(lineas.map((l) => l.varianteId)).size || empresas.size !== 1) return { ok: false, error: 'Algunos productos del carrito ya no están disponibles. Revisa tu carrito.' }
    const companyId = [...empresas][0]
    const e = variantes[0].item.company
    if (!e.isPublished || !e.isActive || e.esDemo || !(await empresaRecibePedidos(companyId))) return { ok: false, error: 'Este negocio no recibe pedidos por ahora.' }

    // La transferencia solo se acepta si el negocio la tiene encendida y dice adónde transferir.
    if (entrada.metodo === 'TRANSFERENCIA' && !(await transferenciaDisponible(companyId))) return { ok: false, error: 'Este negocio no acepta transferencias por ahora. Elige pagar al recoger.' }

    // Afiliar a alguien (ficha, seguimiento, regalo de bienvenida) es un efecto: no se hace por un pedido que ya se sabe que
    // va a fallar. Quien ya es cliente de ese negocio sigue su camino (su ficha existe y no se crea nada).
    const previa = await conEmpresa(companyId, async (tx) => ({
      tieneFicha: (await tx.cliente.findFirst({ where: { companyId, supabaseId: user.supabaseId }, select: { id: true } })) !== null,
      problema: await problemaDelPedidoEnTx(tx, companyId, { lineas, locationId: sucursalId, metodo: entrada.metodo }),
    }))
    if (!previa.tieneFicha && previa.problema) return { ok: false, error: previa.problema }
    // VEHÍCULO (solo si el pedido lleva un servicio). Antes de afiliar: rechazar no deja ficha.
    if (!previa.problema && (await faltaVehiculoParaServicio({ companyId, supabaseId: user.supabaseId, varianteIds: lineas.map((l) => l.varianteId) }))) {
      return { ok: false, error: MENSAJE_VEHICULO_SERVICIO, requiereVehiculo: true, empresaId: companyId }
    }

    const ficha = await asegurarClienteEnEmpresa(user.supabaseId, user.email, companyId)
    if ('error' in ficha) return { ok: false, error: ficha.error }

    const meta = await getRequestMeta()
    const ctx: ContextoPedido = { actor: 'CLIENTE', actorId: user.metadata.dbUserId ?? null, ...meta }
    const conOfertas = await empresaOfreceOfertas(companyId)
    const montoVisto = texto(entrada.montoVisto) || undefined
    const { ofertasUsadas, ...r } = await conEmpresa(companyId, (tx) =>
      crearPedidoDelCarritoEnTx(tx, companyId, { customerId: ficha.clienteId, locationId: sucursalId, lineas, metodo: entrada.metodo, notas: entrada.notas, canal: entrada.origen, clave, ofertas: conOfertas, montoVisto }, ctx)
    )
    if (ofertasUsadas.length > 0) {
      // Cambiaron cupos y presupuesto: las vitrinas y el panel de ofertas se vuelven a leer.
      revalidatePath('/admin/deals', 'layout')
      refrescarVitrinasDeOfertas()
    }
    revalidatePath('/cliente/pedidos', 'layout')
    revalidatePath('/admin/pedidos-membego', 'layout')
    revalidateTag(NAV_CLIENTE_TAG, 'max')
    if (!r.repetido) {
      // Best-effort: un aviso no puede tumbar el pedido. Empresa («Nuevo pedido»), cliente
      // («Pedido recibido»), bus `pedido.creado` y stock bajo si lo apartado lo dejó así.
      void (async () => {
        await avisarPasoDelPedido(companyId, r.pedidoId, 'RECIBIDO', 'CLIENTE')
        await avisarStockBajo(companyId, lineas.map((l) => l.varianteId))
        // Para las automatizaciones, usar una oferta desde el carrito es lo mismo que obtenerla.
        await Promise.allSettled(ofertasUsadas.map((o) => emitirEventoEstrategia({ companyId, type: AUTOMATION_EVENTS.DEAL_CLAIMED, subjectId: o.dealId, payload: { oferta: o.dealId, pedido: r.pedidoId, ahorro: o.ahorro } })))
      })()
    }
    return { ok: true, ...r }
  } catch (e) {
    return aError(e)
  }
}
