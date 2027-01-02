import 'server-only'
import type { Prisma } from '@prisma/client'
import { puedeFuncion } from '@/lib/auth/guards'
import type { Paginacion } from '@/lib/paginacion'
import { conEmpresa } from '@/lib/tenant'
import { dentroDeDias } from '@/modules/admin/filtrosComunes'
import { whereMembresias } from '@/modules/admin/membresiasFiltro'
import { normalizarBusqueda } from '@/modules/busqueda/normalizar'
import { conPrecioDeSuVehiculo, precioDelPlan, TARIFAS_DEL_PLAN } from '@/modules/membresia/precio'
import { membresiaTerminada, membresiaVigente } from '@/modules/membresia/vigencia'
import { cobradoDeMembresias } from '@/modules/admin/reportes/dinero'
import { calendarioDelResumen } from '@/modules/admin/resumen/calendario'
import { DIAS_POR_VENCER } from './nucleo'

const DE_UN_MIEMBRO = {
  id: true,
  estado: true,
  fechaInicio: true,
  fechaVencimiento: true,
  lavadosRestantes: true,
  lavadosBonoRestantes: true,
  montoPagado: true,
  pagoConfirmado: true,
  autoRenovar: true,
  canceladaAlVencimiento: true,
  rechazadoReason: true,
  comprobanteUrl: true,
  comprobanteNota: true,
  planIdSolicitado: true,
  planId: true,
  createdAt: true,
  plan: { select: { id: true, nombre: true, precio: true, esIlimitado: true, lavadosIncluidos: true, vigenciaDias: true, preciosPorCategoria: TARIFAS_DEL_PLAN } },
  planSolicitado: { select: { nombre: true, precio: true, preciosPorCategoria: TARIFAS_DEL_PLAN } },
  metodoPago: { select: { nombre: true } },
  cliente: { select: { id: true, nombre: true, telefono: true, email: true } },
  vehiculos: { select: { vehiculo: { select: { tipoVehiculoId: true, marca: true, modelo: true, placa: true } } } },
} satisfies Prisma.MembershipSelect

export type Miembro = ReturnType<typeof aMiembro>
const aMiembro = (fila: Prisma.MembershipGetPayload<{ select: typeof DE_UN_MIEMBRO }>) => conPrecioDeSuVehiculo(fila)

export async function getMiembros(companyId: string, filtros: Record<string, string | undefined>, paginacion: Paginacion, ahora = new Date()) {
  const where = whereMembresias(companyId, filtros, ahora)
  return conEmpresa(companyId, async (tx) => {
    const filas = await tx.membership.findMany({ where, select: DE_UN_MIEMBRO, orderBy: filtros.vence ? { fechaVencimiento: 'asc' } : { createdAt: 'desc' }, skip: paginacion.saltar, take: paginacion.tomar })
    return { filas: filas.map(aMiembro), total: await tx.membership.count({ where }) }
  })
}

/** Las cuatro cifras de arriba. Lo cobrado, solo para quien puede ver dinero: si no, no se pregunta. */
export async function getCifrasDeMiembros(companyId: string, conDinero: boolean, timeZone: string, ahora = new Date()) {
  const c = calendarioDelResumen(ahora, timeZone)
  return conEmpresa(companyId, async (tx) => ({
    activos: await tx.membership.count({ where: { companyId, ...membresiaVigente(ahora) } }),
    porVencer: await tx.membership.count({ where: { companyId, AND: [membresiaVigente(ahora), { fechaVencimiento: { gte: ahora, lte: dentroDeDias(DIAS_POR_VENCER, ahora) } }] } }),
    vencidos: await tx.membership.count({ where: { companyId, AND: [membresiaTerminada(ahora), { estado: { not: 'CANCELADA' } }] } }),
    cobrado: conDinero ? await cobradoDeMembresias(tx, companyId, c.inicioMes, c.finHoy) : null,
  }))
}

export async function getMiembro(companyId: string, id: string) {
  return conEmpresa(companyId, async (tx) => {
    const fila = await tx.membership.findFirst({ where: { id, companyId }, select: DE_UN_MIEMBRO })
    if (!fila) return null
    const ventas = await tx.transaction.findMany({ where: { companyId, membershipId: id, tipo: 'SALE', estado: 'APPLIED' }, orderBy: { createdAt: 'desc' }, take: 1, select: { id: true, _count: { select: { impresiones: true } } } })
    return {
      m: aMiembro(fila),
      renovaciones: await tx.membresiaEvento.count({ where: { membershipId: id, tipo: 'RENOVADA' } }),
      pagos: await tx.transaction.count({ where: { companyId, membershipId: id, tipo: 'SALE', estado: 'APPLIED' } }),
      comprobante: ventas[0] ? { id: ventas[0].id, impresiones: ventas[0]._count.impresiones } : null,
    }
  })
}

/** Los planes que se pueden elegir, con lo que pagaría ESTE cliente por el vehículo que protege. */
export async function getPlanesParaElegir(companyId: string, vehiculos: Miembro['vehiculos'] = []) {
  const planes = await conEmpresa(companyId, (tx) =>
    tx.plan.findMany({ where: { companyId, activo: true }, orderBy: [{ orden: 'asc' }, { precio: 'asc' }], select: { id: true, nombre: true, precio: true, preciosPorCategoria: TARIFAS_DEL_PLAN } })
  )
  return planes.map((p) => ({ id: p.id, nombre: p.nombre, precio: precioDelPlan(p, vehiculos) }))
}

/** A quién se le puede vender: quien no tiene ninguna membresía aquí. Quien ya tuvo una la renueva o cambia de plan. */
export async function clientesSinMembresia(companyId: string, q: string) {
  const busca = normalizarBusqueda(q)
  return conEmpresa(companyId, (tx) =>
    tx.cliente.findMany({
      where: {
        companyId,
        memberships: { none: {} },
        ...(q ? { OR: [{ nombreBusqueda: { contains: busca } }, { email: { contains: q, mode: 'insensitive' as const } }, { telefono: { contains: q } }] } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
      select: { id: true, nombre: true, telefono: true, email: true },
    })
  )
}

export interface PermisosDeMembresia {
  ajustar: boolean
  plan: boolean
  renovar: boolean
  crear: boolean
  confirmar: boolean
  cancelar: boolean
}
export async function permisosDeMembresia(): Promise<PermisosDeMembresia> {
  const [ajustar, plan, renovar, crear, confirmar, cancelar] = await Promise.all([
    puedeFuncion('membresias', 'ajustar_lavados'),
    puedeFuncion('membresias', 'cambiar_plan'),
    puedeFuncion('membresias', 'renovar'),
    puedeFuncion('pagos', 'crear_membresia'),
    puedeFuncion('pagos', 'confirmar_pago'),
    puedeFuncion('pagos', 'cancelar_membresia'),
  ])
  return { ajustar, plan, renovar, crear, confirmar, cancelar }
}

// ── Ajustes de usos ─────────────────────────────────────────────────────────

export interface AjusteDeUsos {
  id: string
  cuando: Date
  delta: number
  antes: number | null
  despues: number | null
  motivo: string
  cliente: string
  plan: string | null
  quien: string
}

/** Cada ajuste queda en la auditoría con su comprobante: esa es la lista. */
const SON_AJUSTES = { entidadTipo: 'Membership', accion: 'NOTA_INTERNA', payload: { path: ['tipo'], equals: 'AJUSTE_LAVADOS' } } satisfies Prisma.AuditLogWhereInput
const DE_UN_AJUSTE = { id: true, createdAt: true, payload: true, user: { select: { name: true, email: true } } } satisfies Prisma.AuditLogSelect

function aAjuste(a: Prisma.AuditLogGetPayload<{ select: typeof DE_UN_AJUSTE }>): AjusteDeUsos {
  const p = (a.payload ?? {}) as Record<string, unknown>
  const numero = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
  const antes = numero(p.antes)
  const despues = numero(p.despues)
  return {
    id: a.id,
    cuando: a.createdAt,
    // Los que hizo la administración de Membego no guardaban la diferencia: se saca de antes y después.
    delta: numero(p.delta) ?? (antes != null && despues != null ? despues - antes : 0),
    antes,
    despues,
    motivo: typeof p.motivo === 'string' ? p.motivo : '',
    cliente: typeof p.cliente === 'string' ? p.cliente : 'Cliente',
    plan: typeof p.plan === 'string' ? p.plan : null,
    quien: a.user?.name ?? a.user?.email ?? 'Proceso automático',
  }
}

export async function getAjustes(companyId: string, { q, motivo }: { q?: string; motivo?: string }, paginacion: { saltar: number; tomar: number }) {
  const contiene = (campo: string, v: string) => ({ payload: { path: [campo], string_contains: v, mode: 'insensitive' as const } })
  const where: Prisma.AuditLogWhereInput = { companyId, AND: [SON_AJUSTES, ...(q ? [contiene('cliente', q)] : []), ...(motivo ? [contiene('motivo', motivo)] : [])] }
  return conEmpresa(companyId, async (tx) => ({
    filas: (await tx.auditLog.findMany({ where, select: DE_UN_AJUSTE, orderBy: { createdAt: 'desc' }, skip: paginacion.saltar, take: paginacion.tomar })).map(aAjuste),
    total: await tx.auditLog.count({ where }),
  }))
}

export async function getAjuste(companyId: string, id: string): Promise<AjusteDeUsos | null> {
  const a = await conEmpresa(companyId, (tx) => tx.auditLog.findFirst({ where: { id, companyId, AND: [SON_AJUSTES] }, select: DE_UN_AJUSTE }))
  return a ? aAjuste(a) : null
}
