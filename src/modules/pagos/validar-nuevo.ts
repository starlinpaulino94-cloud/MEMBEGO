import 'server-only'
import type { Prisma } from '@prisma/client'
import type { Tx } from '@/lib/tenant'
import type { Paginacion } from '@/lib/paginacion'
import { normalizarBusqueda } from '@/modules/busqueda/normalizar'
import { conPrecioDeSuVehiculo, TARIFAS_DEL_PLAN, VEHICULOS_PROTEGIDOS } from '@/modules/membresia/precio'
import { calcularPagoCambioPlan } from '@/modules/membresia/prorrateo'
import {
  whereCambiosDePlan,
  whereComprasEnSucursal,
  whereComprasEnValidacion,
  whereComprasSinCompletar,
  whereMembresiasEnSucursal,
  whereMembresiasSinCompletar,
  whereTransferencias,
} from './colas'
import { montoEsperado, unirSeguimiento, ventanaDe, type Cola, type FilaSeguimiento } from './colasMezcla'

/**
 * «PAGOS POR VALIDAR» DEL DISEÑO NUEVO (docs/rediseno · fase 6, entrega 2).
 *
 * Qué está por validar lo siguen diciendo los `where` de `colas.ts`, los mismos del Resumen y de la pantalla de hoy: aquí solo se
 * juntan en una lista y se pueden buscar. Lo que se cobra en un cambio de plan es la DIFERENCIA, la misma cuenta que la aprobación.
 */

/** «m»: lo que se decide sobre una membresía. «c»: sobre la compra de una promoción. */
export type ClaseDePago = 'm' | 'c'

const MEMBRESIA = {
  id: true,
  estado: true,
  clienteId: true,
  createdAt: true,
  updatedAt: true,
  referencia: true,
  comprobanteUrl: true,
  comprobanteNota: true,
  adminNota: true,
  descuentoBienvenida: true,
  fechaInicio: true,
  fechaVencimiento: true,
  planIdSolicitado: true,
  rechazadoReason: true,
  cliente: { select: { nombre: true, email: true, telefono: true, company: { select: { name: true } } } },
  plan: { select: { nombre: true, precio: true, vigenciaDias: true, preciosPorCategoria: TARIFAS_DEL_PLAN } },
  planSolicitado: { select: { nombre: true, precio: true, preciosPorCategoria: TARIFAS_DEL_PLAN } },
  vehiculos: VEHICULOS_PROTEGIDOS,
  metodoPago: { select: { nombre: true, tipo: true } },
  sucursalPago: { select: { id: true, nombre: true } },
} satisfies Prisma.MembershipSelect

const COMPRA = {
  id: true,
  estado: true,
  clienteId: true,
  createdAt: true,
  updatedAt: true,
  referencia: true,
  comprobanteUrl: true,
  comprobanteNota: true,
  transferenciaFecha: true,
  precioCongelado: true,
  rechazadoReason: true,
  cliente: { select: { nombre: true, email: true, telefono: true, company: { select: { name: true } } } },
  promocion: { select: { titulo: true, precio: true } },
  metodoPago: { select: { nombre: true, tipo: true } },
  sucursalPago: { select: { id: true, nombre: true } },
} satisfies Prisma.ProductoCompraSelect

type FilaMembresia = Prisma.MembershipGetPayload<{ select: typeof MEMBRESIA }>
type FilaCompra = Prisma.ProductoCompraGetPayload<{ select: typeof COMPRA }>

export type SituacionDePago = 'transferencia' | 'cambio' | 'compra' | 'sucursal'

export interface PagoPorValidar {
  /** «m_…» o «c_…»: lo que viaja en la dirección. */
  clave: string
  clase: ClaseDePago
  id: string
  situacion: SituacionDePago
  clienteId: string
  cliente: string
  /** «Plan mensual», «Cambio a Plan SUV», «Combo 3 lavados». */
  concepto: string
  /** Precio de lista; solo se enseña cuando no es lo mismo que se cobra. */
  precio: number
  monto: number
  metodo: string | null
  referencia: string | null
  nota: string | null
  notaInterna: string | null
  comprobante: string | null
  /** Cuándo dijo el cliente que transfirió (solo las promociones lo preguntan). */
  transferidoEl: Date | null
  solicitado: Date
  actualizado: Date
  sucursal: { id: string; nombre: string } | null
}

function deMembresia(fila: FilaMembresia): PagoPorValidar {
  const m = conPrecioDeSuVehiculo(fila)
  const esCambio = m.estado === 'ACTIVA' && !!m.planIdSolicitado
  const precio = Number((esCambio && m.planSolicitado ? m.planSolicitado : m.plan).precio)
  return {
    clave: `m_${m.id}`,
    clase: 'm',
    id: m.id,
    situacion: esCambio ? 'cambio' : m.estado === 'PENDIENTE_PAGO' ? 'transferencia' : 'sucursal',
    clienteId: m.clienteId,
    cliente: m.cliente.nombre,
    concepto: esCambio ? `Cambio a ${m.planSolicitado?.nombre ?? 'otro plan'}` : m.plan.nombre,
    precio,
    monto: esCambio
      ? calcularPagoCambioPlan({ precioNuevo: precio, precioVigente: Number(m.plan.precio), fechaVencimiento: m.fechaVencimiento, vigenciaDias: m.plan.vigenciaDias }).aPagar
      : montoEsperado(m.plan.precio, m.descuentoBienvenida, m.fechaInicio),
    metodo: m.metodoPago?.nombre ?? null,
    referencia: m.referencia,
    nota: m.comprobanteNota,
    notaInterna: m.adminNota,
    comprobante: m.comprobanteUrl,
    transferidoEl: null,
    solicitado: m.createdAt,
    actualizado: m.updatedAt,
    sucursal: m.sucursalPago,
  }
}

function deCompra(c: FilaCompra): PagoPorValidar {
  const monto = Number(c.precioCongelado ?? c.promocion?.precio ?? 0)
  return {
    clave: `c_${c.id}`,
    clase: 'c',
    id: c.id,
    situacion: c.estado === 'EN_VALIDACION' ? 'compra' : 'sucursal',
    clienteId: c.clienteId,
    cliente: c.cliente.nombre,
    concepto: c.promocion?.titulo ?? 'Promoción',
    precio: monto,
    monto,
    metodo: c.metodoPago?.nombre ?? null,
    referencia: c.referencia,
    nota: c.comprobanteNota,
    notaInterna: null,
    comprobante: c.comprobanteUrl,
    transferidoEl: c.transferenciaFecha,
    solicitado: c.createdAt,
    actualizado: c.updatedAt,
    sucursal: c.sucursalPago,
  }
}

/** Buscar por cliente, por la referencia de caja o por lo que el cliente escribió al enviar el comprobante. */
function queDice(q: string | undefined) {
  if (!q) return {}
  return {
    AND: [
      {
        OR: [
          { cliente: { nombreBusqueda: { contains: normalizarBusqueda(q) } } },
          { referencia: { contains: q, mode: 'insensitive' as const } },
          { comprobanteNota: { contains: q, mode: 'insensitive' as const } },
        ],
      },
    ],
  }
}

export interface Lista<T> {
  filas: T[]
  total: number
}

export interface PagosPorValidar {
  validar: Lista<PagoPorValidar> | null
  sucursal: Lista<PagoPorValidar> | null
  seguimiento: Lista<FilaSeguimiento> | null
}

/** Las que se enseñan de una cola cuando no es la elegida: lo demás está a un clic. */
export const MUESTRA = 10

/** Lee lo que la pantalla va a pintar: con «Todas», las tres listas; con una cola elegida, solo la suya. */
export async function pagosPorValidarEnTx(tx: Tx, companyId: string, { cola, q }: { cola: Cola | ''; q?: string }, paginacion: Paginacion): Promise<PagosPorValidar> {
  const dice = queDice(q)
  const quiere = (c: Cola) => !cola || cola === c
  const muestra = (c: Cola) => (cola === c ? paginacion : { saltar: 0, tomar: MUESTRA })

  const leerValidar = async (): Promise<Lista<PagoPorValidar>> => {
    const take = ventanaDe(paginacion)
    const deMembresias: Prisma.MembershipWhereInput[] = [...(quiere('transferencias') ? [whereTransferencias(companyId)] : []), ...(quiere('cambios') ? [whereCambiosDePlan(companyId)] : [])]
    const where = { ...dice, OR: deMembresias }
    const whereC = { ...whereComprasEnValidacion(companyId), ...dice }
    const membresias = deMembresias.length ? await tx.membership.findMany({ where, select: MEMBRESIA, orderBy: { updatedAt: 'desc' }, take }) : []
    const compras = quiere('compras') ? await tx.productoCompra.findMany({ where: whereC, select: COMPRA, orderBy: { updatedAt: 'desc' }, take }) : []
    const total = (deMembresias.length ? await tx.membership.count({ where }) : 0) + (quiere('compras') ? await tx.productoCompra.count({ where: whereC }) : 0)
    const filas = [...membresias.map(deMembresia), ...compras.map(deCompra)].sort((a, b) => b.actualizado.getTime() - a.actualizado.getTime())
    return { filas: filas.slice(paginacion.saltar, take), total }
  }

  const leerSucursal = async (): Promise<Lista<PagoPorValidar>> => {
    const p = muestra('sucursal')
    const take = ventanaDe(p)
    const where = { ...whereMembresiasEnSucursal(companyId), ...dice }
    const whereC = { ...whereComprasEnSucursal(companyId), ...dice }
    const membresias = await tx.membership.findMany({ where, select: MEMBRESIA, orderBy: { updatedAt: 'asc' }, take })
    const compras = await tx.productoCompra.findMany({ where: whereC, select: COMPRA, orderBy: { updatedAt: 'asc' }, take })
    const total = (await tx.membership.count({ where })) + (await tx.productoCompra.count({ where: whereC }))
    const filas = [...membresias.map(deMembresia), ...compras.map(deCompra)].sort((a, b) => a.actualizado.getTime() - b.actualizado.getTime())
    return { filas: filas.slice(p.saltar, take), total }
  }

  const leerSeguimiento = async (): Promise<Lista<FilaSeguimiento>> => {
    const p = muestra('seguimiento')
    const take = ventanaDe(p)
    const where = { ...whereMembresiasSinCompletar(companyId), ...dice }
    const whereC = { ...whereComprasSinCompletar(companyId), ...dice }
    const membresias = await tx.membership.findMany({ where, select: MEMBRESIA, orderBy: { updatedAt: 'asc' }, take })
    const compras = await tx.productoCompra.findMany({ where: whereC, select: COMPRA, orderBy: { updatedAt: 'asc' }, take })
    const total = (await tx.membership.count({ where })) + (await tx.productoCompra.count({ where: whereC }))
    return { filas: unirSeguimiento(membresias.map((m) => conPrecioDeSuVehiculo(m)), compras, p), total }
  }

  return {
    validar: cola === 'sucursal' || cola === 'seguimiento' ? null : await leerValidar(),
    sucursal: quiere('sucursal') ? await leerSucursal() : null,
    seguimiento: quiere('seguimiento') ? await leerSeguimiento() : null,
  }
}

export interface PagoDecidido {
  clave: string
  cliente: string
  concepto: string
  monto: number | null
  cuando: Date
}

/** Lo que el equipo aprobó y rechazó desde `desde`. Un cobro automático de tarjeta no lo decidió nadie y no cuenta. */
export async function decididosEnTx(tx: Tx, companyId: string, desde: Date): Promise<{ aprobados: PagoDecidido[]; rechazados: number }> {
  const asientos = await tx.auditLog.findMany({
    where: { companyId, accion: { in: ['PAGO_APROBADO', 'PAGO_RECHAZADO', 'NOTA_INTERNA'] }, createdAt: { gte: desde }, userId: { not: null }, entidadTipo: { in: ['Membership', 'ProductoCompra'] } },
    orderBy: { createdAt: 'desc' },
    take: 500,
    select: { accion: true, entidadTipo: true, entidadId: true, payload: true, createdAt: true },
  })
  const dato = (p: Prisma.JsonValue) => (p && typeof p === 'object' && !Array.isArray(p) ? (p as Record<string, unknown>) : {})
  // Pedir otra foto también se anota como rechazo, pero el pago sigue vivo.
  const rechazos = asientos.filter((a) => (a.accion === 'PAGO_RECHAZADO' && dato(a.payload).tipo !== 'solicitud_nueva_evidencia') || (a.accion === 'NOTA_INTERNA' && dato(a.payload).tipo === 'CAMBIO_PLAN_RECHAZADO'))
  const buenos = [...new Map(asientos.filter((a) => a.accion === 'PAGO_APROBADO').map((a) => [`${a.entidadTipo}${a.entidadId}`, a])).values()]

  const idsM = buenos.filter((a) => a.entidadTipo === 'Membership').map((a) => a.entidadId)
  const idsC = buenos.filter((a) => a.entidadTipo === 'ProductoCompra').map((a) => a.entidadId)
  const membresias = idsM.length ? await tx.membership.findMany({ where: { id: { in: idsM }, companyId }, select: { id: true, cliente: { select: { nombre: true } }, plan: { select: { nombre: true } } } }) : []
  const compras = idsC.length ? await tx.productoCompra.findMany({ where: { id: { in: idsC }, companyId }, select: { id: true, cliente: { select: { nombre: true } }, promocion: { select: { titulo: true } } } }) : []
  // Lo que de verdad entró es lo que dice la venta: el asiento de una membresía guarda el precio de lista.
  const ventas = idsM.length ? await tx.transaction.groupBy({ by: ['membershipId'], where: { companyId, tipo: 'SALE', estado: 'APPLIED', membershipId: { in: idsM }, createdAt: { gte: desde } }, _sum: { monto: true } }) : []

  const aprobados = buenos.flatMap((a): PagoDecidido[] => {
    const m = a.entidadTipo === 'Membership' ? membresias.find((x) => x.id === a.entidadId) : undefined
    const c = a.entidadTipo === 'ProductoCompra' ? compras.find((x) => x.id === a.entidadId) : undefined
    const fila = m ?? c
    if (!fila) return []
    const cobrado = m ? ventas.find((v) => v.membershipId === m.id)?._sum.monto : undefined
    const anotado = dato(a.payload).monto
    return [{ clave: a.entidadId, cliente: fila.cliente.nombre, concepto: m ? m.plan.nombre : (c?.promocion?.titulo ?? 'Promoción'), monto: cobrado != null ? Number(cobrado) : typeof anotado === 'number' ? anotado : null, cuando: a.createdAt }]
  })
  return { aprobados, rechazados: rechazos.length }
}

/** Un pago que TODAVÍA espera decisión, o nada: ya aprobado o rechazado, la ficha no tiene qué ofrecer. */
export async function pagoPorValidarEnTx(tx: Tx, companyId: string, clave: string): Promise<PagoPorValidar | null> {
  const [clase, id] = [clave.slice(0, 2), clave.slice(2)]
  if (!id) return null
  if (clase === 'm_') {
    const m = await tx.membership.findFirst({ where: { id, OR: [whereTransferencias(companyId), whereCambiosDePlan(companyId), whereMembresiasEnSucursal(companyId)] }, select: MEMBRESIA })
    return m ? deMembresia(m) : null
  }
  if (clase === 'c_') {
    const c = await tx.productoCompra.findFirst({ where: { id, OR: [whereComprasEnValidacion(companyId), whereComprasEnSucursal(companyId)] }, select: COMPRA })
    return c ? deCompra(c) : null
  }
  return null
}

/** La caja abierta en la sucursal que eligió el cliente; si no eligió, la única que haya abierta. */
export async function cajaParaCobrarEnTx(tx: Tx, companyId: string, sucursalId: string | null): Promise<{ id: string; sucursal: string } | null> {
  const abiertas = await tx.cajaSesion.findMany({ where: { companyId, estado: 'ABIERTA', ...(sucursalId ? { sucursalId } : {}) }, select: { id: true, sucursal: { select: { nombre: true } } }, take: 2 })
  return abiertas.length === 1 ? { id: abiertas[0]!.id, sucursal: abiertas[0]!.sucursal.nombre } : null
}
