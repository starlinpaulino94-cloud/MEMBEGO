import 'server-only'
import { appUrl } from '@/lib/site'
import { sinEmpresa } from '@/lib/tenant'
import type { SessionUser } from '@/types'
import { misClienteIds } from '@/modules/cliente/afiliacion'
import { getClientePagos } from '@/modules/cliente/queries'
import { conPrecioDeSuVehiculo, TARIFAS_DEL_PLAN, VEHICULOS_PROTEGIDOS } from '@/modules/membresia/precio'
import { precioDePlan } from '@/modules/membresia/pantalla-nueva'
import { calcularPagoCambioPlan } from '@/modules/membresia/prorrateo'
import { precioCorto } from '@/modules/home/inicio-nuevo'
import { NOTIFICACIONES_VISIBLES } from '@/modules/notificaciones/visibles'
import { misPedidos } from '@/modules/orders/cliente-queries'
import { ETIQUETA_METODO } from '@/modules/orders/formato'
import { getNovedadesInicio } from '@/modules/social/queries'
import { presentarCompra } from '@/modules/supply-v2/commerce/compras-nuevo'
import { misCompras } from '@/modules/supply-v2/commerce/queries'
import { firmarEnlaceComprobante, refDePedido, rutaComprobantePublico } from '@/modules/transacciones/enlaceComprobante'
import { misVisitas, type VisitaEnLista } from '@/modules/visitas-membego/queries'
import { formatDateTime } from '@/lib/format'
import { DIAS_DEL_ENLACE_COMPARTIDO, porFecha, sinRechazoRepetido, SUCESOS_POR_PAGINA, type PagoMio, type Suceso } from './actividad-nucleo'

/** Una lista que no se pudo leer no puede pasar por vacía: devuelve `null` y la pantalla lo dice. */
async function leer<T>(que: string, p: Promise<T>): Promise<T | null> {
  try {
    return await p
  } catch (e) {
    console.error(`[actividad] ${que}:`, e)
    return null
  }
}

const NEGOCIO = { select: { name: true, logoUrl: true, colorPrimario: true, moneda: true } } as const
const negocio = (c: { name: string; logoUrl: string | null; colorPrimario: string | null }) => ({ nombre: c.name, logo: c.logoUrl, color: c.colorPrimario })

// ── Mis visitas ─────────────────────────────────────────────────────────────

export type VisitaMia = VisitaEnLista & { readonly foto: string | null }

/** La portada del negocio de cada visita: la lectura de siempre no la trae. */
async function portadasDeVisitas(customerUserId: string, ids: readonly string[]): Promise<Map<string, string | null>> {
  if (ids.length === 0) return new Map()
  const filas = await sinEmpresa('Visitas Membego: la foto del negocio de mis visitas', (tx) =>
    tx.membegoVisit.findMany({ where: { customerUserId, id: { in: [...ids] } }, select: { id: true, company: { select: { bannerUrl: true, logoUrl: true } } } })
  )
  return new Map(filas.map((f) => [f.id, f.company.bannerUrl ?? f.company.logoUrl]))
}

export async function misVisitasConFoto(customerUserId: string): Promise<VisitaMia[]> {
  const visitas = await misVisitas(customerUserId)
  const fotos = await portadasDeVisitas(customerUserId, visitas.map((v) => v.id))
  return visitas.map((v) => ({ ...v, foto: fotos.get(v.id) ?? null }))
}

export const portadaDeMiVisita = async (customerUserId: string, id: string): Promise<string | null> => (await portadasDeVisitas(customerUserId, [id])).get(id) ?? null

// ── Pagos y comprobantes ────────────────────────────────────────────────────

const MAX_PAGOS = 50

/** Las ventas con factura de la persona: caja, transferencias aprobadas y tarjeta. */
async function ventas(fichas: string[]): Promise<(PagoMio & { pedidoId: string | null })[]> {
  const filas = await sinEmpresa('cliente: mis pagos aprobados', (tx) =>
    tx.transaction.findMany({
      where: { clienteId: { in: fichas }, tipo: 'SALE', estado: 'APPLIED' },
      orderBy: { createdAt: 'desc' },
      take: MAX_PAGOS,
      select: { id: true, ticketNumero: true, createdAt: true, monto: true, snapshot: true, company: NEGOCIO },
    })
  )
  return filas.map((v) => {
    const s = (v.snapshot ?? {}) as Record<string, unknown>
    const texto = (k: string) => (typeof s[k] === 'string' && s[k].trim() ? s[k].trim() : null)
    const total = texto('total') ?? v.monto?.toString() ?? null
    return {
      ref: `v-${v.id}`,
      pedidoId: texto('ordenId'),
      concepto: texto('pedido') ? `Pedido ${texto('pedido')}` : texto('detalle') ?? texto('servicio') ?? 'Compra',
      negocio: negocio(v.company),
      fecha: v.createdAt,
      monto: total === null ? null : precioDePlan(Number(total), v.company.moneda),
      estado: 'APROBADO',
      con: texto('metodoCobroLabel'),
      recibo: v.ticketNumero,
      motivo: null,
      documento: { href: `/cliente/pagos/comprobante/${v.id}`, tipo: 'factura' },
      otro: null,
    }
  })
}

/** Lo que dice la bitácora y no tiene factura (pagos de antes de que existieran) y los rechazos, con su motivo. */
async function bitacora(supabaseId: string): Promise<(PagoMio & { membresiaId: string | null })[]> {
  const historial = (await getClientePagos(supabaseId)).historial.filter((p) => p.tipo === 'RECHAZADO' || !p.transaccionId)
  if (historial.length === 0) return []
  const { membresias, deCual } = await sinEmpresa('cliente: de qué negocio es cada pago de mi bitácora', async (tx) => {
    const logs = await tx.auditLog.findMany({ where: { id: { in: historial.map((h) => h.id) } }, select: { id: true, entidadId: true } })
    const ids = logs.flatMap((l) => l.entidadId ?? [])
    return { deCual: new Map(logs.map((l) => [l.id, l.entidadId])), membresias: await tx.membership.findMany({ where: { id: { in: ids } }, select: { id: true, plan: { select: { nombre: true } }, company: NEGOCIO } }) }
  })
  const porId = new Map(membresias.map((m) => [m.id, m]))
  return historial.flatMap((h) => {
    const m = porId.get(deCual.get(h.id) ?? '')
    if (!m) return []
    return [
      {
        ref: `b-${h.id}`,
        membresiaId: m.id,
        concepto: h.planNombre ?? m.plan.nombre,
        negocio: negocio(m.company),
        fecha: h.fecha,
        monto: h.monto === null ? null : precioDePlan(h.monto, m.company.moneda),
        estado: h.tipo,
        con: h.formaDePago ?? (h.tipo === 'APROBADO' ? h.metodoPagoNombre : null),
        recibo: null,
        motivo: h.motivo,
        documento: null,
        otro: null,
      },
    ]
  })
}

/** Las membresías cuyo comprobante espera respuesta o fue rechazado. La que todavía no ha mandado nada no es un pago. */
async function membresiasPorAprobar(fichas: string[]): Promise<PagoMio[]> {
  const filas = await sinEmpresa('cliente: mis membresías con un pago en revisión o rechazado', (tx) =>
    tx.membership.findMany({
      where: { clienteId: { in: fichas }, OR: [{ estado: { in: ['PENDIENTE_PAGO', 'RECHAZADA'] } }, { estado: 'ACTIVA', planIdSolicitado: { not: null }, comprobanteUrl: { not: null } }] },
      select: {
        id: true, estado: true, updatedAt: true, referencia: true, rechazadoReason: true, montoPagado: true, fechaInicio: true, fechaVencimiento: true, descuentoBienvenida: true,
        plan: { select: { nombre: true, precio: true, vigenciaDias: true, preciosPorCategoria: TARIFAS_DEL_PLAN } },
        planSolicitado: { select: { nombre: true, precio: true, preciosPorCategoria: TARIFAS_DEL_PLAN } },
        vehiculos: VEHICULOS_PROTEGIDOS,
        metodoPago: { select: { nombre: true } },
        company: NEGOCIO,
      },
    })
  )
  return filas.map(conPrecioDeSuVehiculo).map((m) => {
    const cambio = m.estado === 'ACTIVA' ? m.planSolicitado : null
    // El mismo total que enseña la pantalla de pago de esta membresía.
    const debe = cambio
      ? calcularPagoCambioPlan({ precioNuevo: cambio.precio, precioVigente: m.plan.precio, fechaVencimiento: m.fechaVencimiento, vigenciaDias: m.plan.vigenciaDias }).aPagar
      : Math.max(0, m.plan.precio - (m.fechaInicio == null ? Number(m.descuentoBienvenida ?? 0) : 0))
    const rechazada = m.estado === 'RECHAZADA'
    return {
      ref: `m-${m.id}`,
      concepto: cambio?.nombre ?? m.plan.nombre,
      negocio: negocio(m.company),
      fecha: m.updatedAt,
      monto: precioDePlan(debe, m.company.moneda),
      estado: rechazada ? 'RECHAZADO' : 'EN_REVISION',
      con: m.metodoPago?.nombre ?? null,
      recibo: m.referencia,
      motivo: rechazada ? m.rechazadoReason : null,
      documento: null,
      otro: rechazada ? `/membresia/${m.id}` : null,
    }
  })
}

/** Lo mismo para los beneficios que se compran (promociones). */
async function beneficiosPorAprobar(fichas: string[]): Promise<PagoMio[]> {
  const filas = await sinEmpresa('cliente: mis beneficios con un pago en revisión o rechazado', (tx) =>
    tx.productoCompra.findMany({
      where: { clienteId: { in: fichas }, estado: { in: ['EN_VALIDACION', 'RECHAZADA'] } },
      orderBy: { updatedAt: 'desc' },
      take: MAX_PAGOS,
      select: { id: true, estado: true, updatedAt: true, referencia: true, rechazadoReason: true, precioCongelado: true, promocion: { select: { titulo: true } }, metodoPago: { select: { nombre: true } }, company: NEGOCIO },
    })
  )
  return filas.map((c) => ({
    ref: `c-${c.id}`,
    concepto: c.promocion?.titulo ?? 'Beneficio',
    negocio: negocio(c.company),
    fecha: c.updatedAt,
    monto: c.precioCongelado === null ? null : precioDePlan(Number(c.precioCongelado), c.company.moneda),
    estado: c.estado === 'RECHAZADA' ? 'RECHAZADO' : 'EN_REVISION',
    con: c.metodoPago?.nombre ?? null,
    recibo: c.referencia,
    motivo: c.estado === 'RECHAZADA' ? c.rechazadoReason : null,
    documento: null,
    otro: c.estado === 'RECHAZADA' ? `/cliente/mis-promociones/${c.id}?pagar=1` : null,
  }))
}

/** Los pedidos que la tienda ya cobró y los que esperan que mire la transferencia. */
async function pedidosPagados(fichas: string[]): Promise<PagoMio[]> {
  const filas = await sinEmpresa('cliente: el pago de mis pedidos', (tx) =>
    tx.membegoOrder.findMany({
      where: { customerId: { in: fichas }, status: { notIn: ['CANCELLED', 'REFUNDED'] }, OR: [{ payment: { isNot: null } }, { receiptPath: { not: null } }] },
      orderBy: { createdAt: 'desc' },
      take: MAX_PAGOS,
      select: { id: true, code: true, total: true, currency: true, createdAt: true, receiptSentAt: true, payment: { select: { method: true, amount: true, recordedAt: true } }, company: NEGOCIO },
    })
  )
  return filas.map((p) => ({
    ref: `p-${p.id}`,
    concepto: `Pedido ${p.code}`,
    negocio: negocio(p.company),
    fecha: p.payment?.recordedAt ?? p.receiptSentAt ?? p.createdAt,
    monto: precioCorto((p.payment?.amount ?? p.total).toFixed(2), p.currency),
    estado: p.payment ? 'APROBADO' : 'EN_REVISION',
    con: ETIQUETA_METODO[p.payment?.method ?? 'TRANSFER'],
    recibo: p.code,
    motivo: null,
    documento: p.payment ? { href: `/cliente/pagos/comprobante/${refDePedido(p.id)}`, tipo: 'comprobante' } : null,
    otro: null,
  }))
}

const METODO_DE_COMPRA: Record<string, string> = { TRANSFER: 'Transferencia', DEPOSIT: 'Depósito', CASH: 'Efectivo' }

/** Lo comprado a Membego. Una compra rechazada queda cancelada: no se puede mandar otro comprobante, hay que comprar de nuevo. */
async function comprasMembego(customerId: string): Promise<PagoMio[]> {
  return (await misCompras(customerId)).flatMap((c): PagoMio[] => {
    const estado = c.paymentStatus === 'CONFIRMED' && c.status === 'PAID' ? 'APROBADO' : c.paymentStatus === 'SUBMITTED' ? 'EN_REVISION' : c.paymentStatus === 'REJECTED' ? 'RECHAZADO' : null
    if (!estado) return []
    const { titulo, negocio: quien } = presentarCompra(c)
    return [
      {
        ref: `s-${c.id}`,
        concepto: titulo,
        negocio: { nombre: quien, logo: null, color: null },
        fecha: c.paidAt ?? c.createdAt,
        monto: precioCorto(c.total, c.currency),
        estado,
        con: METODO_DE_COMPRA[c.paymentMethod ?? ''] ?? null,
        recibo: c.number,
        motivo: c.paymentRejectedReason,
        documento: null,
        otro: null,
      },
    ]
  })
}

/** «Tus pagos»: todo lo que la persona pagó, o dice que pagó, del más nuevo al más viejo. */
export async function misPagos(user: SessionUser): Promise<PagoMio[]> {
  const fichas = await misClienteIds(user.supabaseId)
  const [hechas, anotados, membresias, beneficios, pedidos, compras] = await Promise.all([
    ventas(fichas), bitacora(user.supabaseId), membresiasPorAprobar(fichas), beneficiosPorAprobar(fichas), pedidosPagados(fichas),
    user.metadata.dbUserId ? comprasMembego(user.metadata.dbUserId) : [],
  ])
  const rechazadas = new Set(membresias.filter((m) => m.estado === 'RECHAZADO').map((m) => m.ref.slice(2)))
  // Un pedido cobrado en la caja deja las dos cosas, el pago del pedido y la venta: es un solo pago, y la venta trae su factura.
  const enCaja = new Set(hechas.flatMap((v) => v.pedidoId ?? []))
  return porFecha([...hechas, ...sinRechazoRepetido(anotados, rechazadas), ...membresias, ...beneficios, ...pedidos.filter((p) => !enCaja.has(p.ref.slice(2))), ...compras])
}

export interface ComprobanteDePedido {
  readonly negocio: PagoMio['negocio']
  readonly numero: string
  readonly fecha: string
  readonly pago: string
  readonly metodo: string
  readonly total: string
}

/** El comprobante de un pedido que la tienda ya cobró. `de` = las fichas de quien lo pide; sin ellas, la firma del enlace ya probó el permiso. */
export async function comprobanteDePedido(orderId: string, de: readonly string[] | 'ENLACE_FIRMADO'): Promise<ComprobanteDePedido | null> {
  const p = await sinEmpresa('comprobante de un pedido pagado', (tx) =>
    tx.membegoOrder.findFirst({
      where: { id: orderId, payment: { isNot: null }, status: { notIn: ['CANCELLED', 'REFUNDED'] }, ...(de === 'ENLACE_FIRMADO' ? {} : { customerId: { in: [...de] } }) },
      select: { code: true, currency: true, customer: { select: { nombre: true } }, payment: { select: { method: true, amount: true, recordedAt: true } }, company: NEGOCIO },
    })
  )
  if (!p?.payment) return null
  return {
    negocio: negocio(p.company),
    numero: p.code,
    fecha: formatDateTime(p.payment.recordedAt),
    pago: p.customer.nombre,
    metodo: ETIQUETA_METODO[p.payment.method],
    total: precioCorto(p.payment.amount.toFixed(2), p.currency),
  }
}

/** El enlace que la persona copia para mandar su comprobante. Sin la llave para firmarlo no hay enlace, y no se ofrece. */
export function enlaceParaCompartir(ref: string): string | null {
  try {
    return appUrl() + rutaComprobantePublico(firmarEnlaceComprobante(ref, Date.now(), DIAS_DEL_ENLACE_COMPARTIDO * 24 * 60))
  } catch (e) {
    console.error('[actividad] enlace del comprobante:', e)
    return null
  }
}

// ── Historial ───────────────────────────────────────────────────────────────

/**
 * Lo que la persona ha hecho, lo más nuevo primero: pedidos, visitas, amigos que invitó, renovaciones y el día que creó su cuenta. Cada
 * lista trae `tope` filas: con eso las primeras `tope` del conjunto son seguras.
 */
export async function miHistorial(user: SessionUser, tope = SUCESOS_POR_PAGINA): Promise<{ sucesos: Suceso[]; hayMas: boolean; comprados: string[] }> {
  const fichas = await misClienteIds(user.supabaseId)
  const id = user.metadata.dbUserId
  const take = tope + 1
  const [pedidos, visitas, [usos, amigos, renovaciones, cuenta, retrato]] = await Promise.all([
    misPedidos(fichas),
    id ? misVisitasConFoto(id) : [],
    sinEmpresa('cliente: mi historial en todos mis negocios', (tx) =>
      Promise.all([
        tx.visit.findMany({
          where: { clienteId: { in: fichas }, revertidaAt: null },
          orderBy: { fechaVisita: 'desc' },
          take,
          select: { id: true, fechaVisita: true, membership: { select: { company: { select: { name: true, bannerUrl: true, logoUrl: true } } } } },
        }),
        tx.referido.findMany({
          where: { referenteClienteId: { in: fichas } },
          orderBy: { createdAt: 'desc' },
          take,
          select: { id: true, createdAt: true, referidoCliente: { select: { nombre: true } }, company: { select: { bannerUrl: true, logoUrl: true } } },
        }),
        tx.membresiaEvento.findMany({
          where: { clienteId: { in: fichas }, tipo: 'RENOVADA' },
          orderBy: { ocurridoEn: 'desc' },
          take,
          select: { id: true, ocurridoEn: true, monto: true, membership: { select: { plan: { select: { nombre: true, imagenUrl: true } }, company: { select: { bannerUrl: true, logoUrl: true, moneda: true } } } } },
        }),
        id ? tx.user.findUnique({ where: { id }, select: { createdAt: true } }) : null,
        tx.cliente.findFirst({ where: { id: { in: fichas }, avatarUrl: { not: null } }, select: { avatarUrl: true } }),
      ])
    ),
  ])
  const todos = porFecha<Suceso>([
    ...pedidos.map((p) => ({ id: `p-${p.id}`, fecha: p.createdAt, texto: `Pediste en ${p.empresaNombre}`, monto: precioCorto(p.total, p.currency), foto: p.imagen })),
    ...visitas.filter((v) => v.status !== 'CANCELLED').map((v) => ({ id: `s-${v.id}`, fecha: v.openedAt, texto: `Visitaste ${v.empresa}`, monto: null, foto: v.foto })),
    ...usos.map((v) => ({ id: `v-${v.id}`, fecha: v.fechaVisita, texto: `Visitaste ${v.membership.company.name}`, monto: null, foto: v.membership.company.bannerUrl ?? v.membership.company.logoUrl })),
    ...amigos.map((a) => ({ id: `a-${a.id}`, fecha: a.createdAt, texto: `Invitaste a ${a.referidoCliente.nombre}`, monto: null, foto: a.company.bannerUrl ?? a.company.logoUrl })),
    ...renovaciones.map((r) => ({
      id: `r-${r.id}`,
      fecha: r.ocurridoEn,
      texto: `Renovaste tu ${r.membership.plan.nombre}`,
      monto: r.monto === null ? null : precioDePlan(Number(r.monto), r.membership.company.moneda),
      foto: r.membership.plan.imagenUrl ?? r.membership.company.bannerUrl ?? r.membership.company.logoUrl,
    })),
    ...(cuenta ? [{ id: 'cuenta', fecha: cuenta.createdAt, texto: 'Creaste tu cuenta', monto: null, foto: retrato?.avatarUrl ?? null }] : []),
  ])
  return { sucesos: todos.slice(0, tope), hayMas: todos.length > tope, comprados: [...new Set(pedidos.flatMap((p) => p.itemIds))] }
}

// ── Avisos y novedades ──────────────────────────────────────────────────────

const MAX_AVISOS = 40

/** Los avisos de la persona que siguen a la vista. `null` = no se pudieron leer, que no es lo mismo que no tener. */
export const misAvisos = (userId: string) =>
  leer(
    'avisos',
    sinEmpresa('cliente: sus avisos (cruzan empresas)', (tx) =>
      tx.notificacion.findMany({ where: { userId, ...NOTIFICACIONES_VISIBLES }, orderBy: { createdAt: 'desc' }, take: MAX_AVISOS, select: { id: true, titulo: true, mensaje: true, href: true, leida: true, createdAt: true } })
    )
  )

export interface NovedadConFoto {
  readonly id: string
  readonly href: string
  readonly foto: string | null
  readonly titulo: string
  readonly texto: string | null
  /** Cuándo es, si es un evento. */
  readonly cuando: string | null
  readonly negocio: PagoMio['negocio']
}

/** Lo publicado, con su foto o la portada del negocio, y el cuadrito del negocio. `null` = no se pudo leer. */
export const misNovedades = (userId: string) => leer('novedades', novedadesDe(userId))

async function novedadesDe(userId: string): Promise<NovedadConFoto[]> {
  const novedades = await getNovedadesInicio(userId, 12)
  if (novedades.length === 0) return []
  const [negocios, fotos] = await sinEmpresa('cliente: la foto de cada novedad y su negocio', (tx) =>
    Promise.all([
      tx.company.findMany({ where: { slug: { in: [...new Set(novedades.map((n) => n.companySlug))] } }, select: { slug: true, name: true, logoUrl: true, bannerUrl: true, colorPrimario: true } }),
      tx.companyPost.findMany({ where: { id: { in: novedades.map((n) => n.id) } }, select: { id: true, imagenUrl: true } }),
    ])
  )
  const deQuien = new Map(negocios.map((c) => [c.slug, c]))
  const foto = new Map(fotos.map((f) => [f.id, f.imagenUrl]))
  return novedades.map((n) => {
    const c = deQuien.get(n.companySlug)
    return {
      id: n.id,
      href: n.href,
      foto: n.imagenUrl ?? foto.get(n.id) ?? c?.bannerUrl ?? null,
      titulo: n.titulo,
      texto: n.resumen,
      cuando: n.tipo === 'EVENTO' ? formatDateTime(n.fecha) : null,
      negocio: c ? negocio(c) : { nombre: n.companyName, logo: null, color: null },
    }
  })
}
