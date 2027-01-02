import 'server-only'
import type { Prisma } from '@prisma/client'
import { conEmpresa } from '@/lib/tenant'
import { normalizarBusqueda } from '@/modules/busqueda/normalizar'
import type { Paginacion } from '@/lib/paginacion'
import type { Rango } from '@/modules/reportes/rango'
import { getCobros, METODO, VISTAS_DE_COBROS, type VistaDeCobros } from './dinero'
import { ordenar, vistaPedida, type OrdenDelDetalle } from './nucleo'

/**
 * Las filas que hay detrás de cada cifra de un reporte. Las usan la pantalla y su Excel, para que las dos listas sean la misma.
 */
export type Tono = 'success' | 'warning' | 'destructive' | 'secondary'
export type Valor = string | number | null | { texto: string; tono: Tono }
export interface Columna {
  clave: string
  encabezado: string
  /** `dinero` y `numero` van a la derecha; `fecha` y `fechaHora` se escriben con el formato del negocio. */
  tipo?: 'dinero' | 'numero' | 'fecha' | 'fechaHora'
}
export interface FilaDeDetalle {
  id: string
  cliente: { id: string; nombre: string } | null
  valores: Record<string, Valor | Date>
}
export interface Detalle {
  columnas: readonly Columna[]
  filas: FilaDeDetalle[]
  total: number
  /** La suma de la lista entera, cuando lo que se lista es dinero. */
  monto?: number
}
export interface PedidoDeDetalle {
  vista: string
  buscar: string
  orden: OrdenDelDetalle
  sucursalId?: string
  empleadoId?: string
  servicio?: string
  plan?: string
  verEmpleados: boolean
}
type Trozo = Pick<Paginacion, 'saltar' | 'tomar'>
type Lector = (companyId: string, rango: Rango, pedido: PedidoDeDetalle, trozo: Trozo) => Promise<Detalle>

const deLaPersona = (buscar: string) => (buscar ? { cliente: { nombreBusqueda: { contains: normalizarBusqueda(buscar) } } } : {})
const cliente = { select: { id: true, nombre: true } } as const
const sello = (texto: string, tono: Tono) => ({ texto, tono })
const FECHA: Columna = { clave: 'fecha', encabezado: 'Fecha', tipo: 'fechaHora' }
const CLIENTE: Columna = { clave: 'cliente', encabezado: 'Cliente' }

// ── Finanzas ───────────────────────────────────────────────────────────────
export const VISTAS_DE_FINANZAS = [
  ...VISTAS_DE_COBROS,
  ['DESHECHAS', 'Anuladas y revertidas'],
  ['INTENTOS', 'Intentos en línea'],
  ['RECHAZADOS', 'Pagos rechazados'],
  ['SIN_ENTREGAR', 'Cobrado sin entregar'],
] as const
export const ESTADO_INTENTO: Record<string, string> = { CREADO: 'Creado', REDIRIGIDO: 'Redirigido a la pasarela', EN_VALIDACION: 'En validación', APROBADO: 'Aprobado', RECHAZADO: 'Rechazado', ERROR: 'Error técnico' }
const TONO_INTENTO: Record<string, Tono> = { APROBADO: 'success', RECHAZADO: 'destructive', ERROR: 'destructive', EN_VALIDACION: 'warning' }

const finanzas: Lector = async (companyId, rango, p, trozo) => {
  const columnas: Columna[] = [
    FECHA,
    CLIENTE,
    { clave: 'que', encabezado: 'Qué' },
    { clave: 'sucursal', encabezado: 'Sucursal' },
    ...(p.verEmpleados ? [{ clave: 'atendio', encabezado: 'Atendió' }] : []),
    { clave: 'metodo', encabezado: 'Método' },
    { clave: 'descuento', encabezado: 'Descuento', tipo: 'dinero' },
    { clave: 'monto', encabezado: 'Monto', tipo: 'dinero' },
    { clave: 'estado', encabezado: 'Estado' },
  ]
  const vista = vistaPedida(VISTAS_DE_FINANZAS, p.vista)
  const deCobros = VISTAS_DE_COBROS.find(([clave]) => clave === vista)?.[0] as VistaDeCobros | undefined
  if (deCobros) {
    const r = await getCobros(companyId, rango, { vista: deCobros, buscar: p.buscar, orden: p.orden, verEmpleados: p.verEmpleados, sucursalId: p.sucursalId, empleadoId: p.empleadoId }, trozo)
    return { columnas, total: r.total, monto: r.monto, filas: r.filas.map(({ id, cliente: quien, ...f }) => ({ id, cliente: quien, valores: { ...f, estado: sello('Aprobada', 'success') } })) }
  }
  const enFecha = { gte: rango.desde, lt: rango.hasta }
  if (vista === 'DESHECHAS') {
    const where: Prisma.TransactionWhereInput = {
      companyId,
      estado: { in: ['CANCELLED', 'REVERTED'] },
      createdAt: enFecha,
      ...(p.sucursalId ? { sucursalId: p.sucursalId } : {}),
      ...(p.empleadoId ? { empleadoId: p.empleadoId } : {}),
      ...deLaPersona(p.buscar),
    }
    return conEmpresa(companyId, async (tx) => {
      const filas = await tx.transaction.findMany({
        where,
        orderBy: ordenar(p.orden, (createdAt) => ({ createdAt }), (nombre) => ({ cliente: { nombre } })),
        skip: trozo.saltar,
        take: trozo.tomar,
        select: { id: true, createdAt: true, monto: true, metodoCobro: true, estado: true, snapshot: true, cliente, sucursal: { select: { nombre: true } }, empleado: { select: { name: true } } },
      })
      const todo = await tx.transaction.aggregate({ where, _sum: { monto: true }, _count: { _all: true } })
      return {
        columnas,
        total: todo._count._all,
        monto: Number(todo._sum.monto ?? 0),
        filas: filas.map((t) => {
          const s = (t.snapshot ?? {}) as { detalle?: unknown; servicio?: unknown }
          return {
            id: t.id,
            cliente: t.cliente,
            valores: {
              fecha: t.createdAt,
              que: [s.detalle, s.servicio].find((x): x is string => typeof x === 'string') ?? null,
              sucursal: t.sucursal?.nombre ?? null,
              atendio: t.empleado?.name ?? null,
              metodo: t.metodoCobro ? (METODO[t.metodoCobro] ?? t.metodoCobro) : null,
              descuento: null,
              monto: Number(t.monto ?? 0),
              estado: t.estado === 'REVERTED' ? sello('Revertida', 'warning') : sello('Anulada', 'destructive'),
            },
          }
        }),
      }
    })
  }
  // Un pago en línea no pertenece a ninguna sucursal ni lo atiende nadie: esos filtros no lo tocan.
  const where: Prisma.PagoIntentoWhereInput = {
    companyId,
    ...deLaPersona(p.buscar),
    ...(vista === 'SIN_ENTREGAR' ? { estado: 'APROBADO', fulfillmentEstado: 'PENDIENTE' } : { createdAt: enFecha, ...(vista === 'RECHAZADOS' ? { estado: 'RECHAZADO' } : {}) }),
  }
  return conEmpresa(companyId, async (tx) => {
    const filas = await tx.pagoIntento.findMany({
      where,
      orderBy: ordenar(p.orden, (createdAt) => ({ createdAt }), (nombre) => ({ cliente: { nombre } })),
      skip: trozo.saltar,
      take: trozo.tomar,
      select: {
        id: true,
        createdAt: true,
        monto: true,
        estado: true,
        motivoRechazo: true,
        fulfillmentError: true,
        cliente,
        membership: { select: { plan: { select: { nombre: true } } } },
        planDestino: { select: { nombre: true } },
        compra: { select: { promocion: { select: { titulo: true } } } },
      },
    })
    const todo = await tx.pagoIntento.aggregate({ where, _sum: { monto: true }, _count: { _all: true } })
    return {
      columnas,
      total: todo._count._all,
      monto: Number(todo._sum.monto ?? 0),
      filas: filas.map((i) => ({
        id: i.id,
        cliente: i.cliente,
        valores: {
          fecha: i.createdAt,
          que: [i.planDestino?.nombre ?? i.membership?.plan.nombre ?? i.compra?.promocion?.titulo ?? 'Pago en línea', i.motivoRechazo ?? i.fulfillmentError].filter(Boolean).join('. '),
          sucursal: 'En línea',
          atendio: null,
          metodo: 'Tarjeta',
          descuento: null,
          monto: Number(i.monto),
          estado: sello(ESTADO_INTENTO[i.estado] ?? i.estado, TONO_INTENTO[i.estado] ?? 'secondary'),
        },
      })),
    }
  })
}

// ── Membresías ─────────────────────────────────────────────────────────────
export const VISTAS_DE_MEMBRESIAS = [
  ['ACTIVADA', 'Activaciones'],
  ['RENOVADA', 'Renovaciones'],
  ['CANCELADA', 'Cancelaciones'],
  ['VENCIDA', 'Vencimientos'],
  ['CAMBIO_PLAN', 'Cambios de plan'],
  ['AJUSTADA', 'Ajustes (vigencia y lavados)'],
  ['CREADA', 'Creadas (pendientes)'],
  ['RECHAZADA', 'Pagos rechazados'],
] as const
const QUE_PASO: Record<string, string> = { ACTIVADA: 'Activada', RENOVADA: 'Renovada', CANCELADA: 'Cancelada', VENCIDA: 'Vencida', CAMBIO_PLAN: 'Cambió de plan', AJUSTADA: 'Ajustada', CREADA: 'Creada', RECHAZADA: 'Pago rechazado' }
const ORIGEN: Record<string, string> = { ADMIN: 'El negocio', CLIENTE: 'El cliente', SUPERADMIN: 'Soporte', CRON: 'Automático', API: 'Integración', RECONSTRUIDO: 'Histórico reconstruido' }

/** «Vigencia: de 2026-12-01 a 2026-12-31»: lo que dejó escrito el ajuste. */
export function queSeAjusto(payload: unknown): string | null {
  const p = (payload && typeof payload === 'object' ? payload : {}) as { ajuste?: unknown; antes?: unknown; despues?: unknown }
  const que = p.ajuste === 'VENCIMIENTO' ? 'Vigencia' : p.ajuste === 'LAVADOS' ? 'Usos' : null
  return que ? `${que}: de ${String(p.antes ?? 'nada')} a ${String(p.despues ?? 'nada')}` : null
}

const membresias: Lector = (companyId, rango, p, trozo) => {
  const tipo = vistaPedida(VISTAS_DE_MEMBRESIAS, p.vista)
  const where: Prisma.MembresiaEventoWhereInput = {
    companyId,
    tipo,
    ocurridoEn: { gte: rango.desde, lt: rango.hasta },
    ...(p.plan ? { OR: [{ planAnteriorId: p.plan }, { planNuevoId: p.plan }] } : {}),
    membership: deLaPersona(p.buscar),
  }
  return conEmpresa(companyId, async (tx) => {
    const filas = await tx.membresiaEvento.findMany({
      where,
      orderBy: ordenar(p.orden, (ocurridoEn) => ({ ocurridoEn }), (nombre) => ({ membership: { cliente: { nombre } } })),
      skip: trozo.saltar,
      take: trozo.tomar,
      select: {
        id: true,
        ocurridoEn: true,
        origen: true,
        motivo: true,
        payload: true,
        planAnteriorId: true,
        planNuevoId: true,
        membership: { select: { fechaVencimiento: true, lavadosRestantes: true, lavadosBonoRestantes: true, plan: { select: { nombre: true } }, cliente } },
      },
    })
    const total = await tx.membresiaEvento.count({ where })
    const planes = new Map((await tx.plan.findMany({ where: { companyId, id: { in: filas.flatMap((f) => [f.planAnteriorId, f.planNuevoId]).filter((x): x is string => x !== null) } }, select: { id: true, nombre: true } })).map((x) => [x.id, x.nombre]))
    return {
      columnas: [
        FECHA,
        CLIENTE,
        { clave: 'plan', encabezado: 'Plan' },
        { clave: 'que', encabezado: 'Qué cambió' },
        { clave: 'origen', encabezado: 'Origen' },
        { clave: 'vigencia', encabezado: 'Vigente hasta', tipo: 'fecha' },
        { clave: 'usos', encabezado: 'Usos hoy', tipo: 'numero' },
      ],
      total,
      filas: filas.map((f) => {
        const antes = f.planAnteriorId ? planes.get(f.planAnteriorId) : undefined
        const despues = f.planNuevoId ? planes.get(f.planNuevoId) : undefined
        const que = tipo === 'CAMBIO_PLAN' && antes && despues ? `De ${antes} a ${despues}` : (queSeAjusto(f.payload) ?? QUE_PASO[tipo])
        return {
          id: f.id,
          cliente: f.membership.cliente,
          valores: {
            fecha: f.ocurridoEn,
            plan: despues ?? antes ?? f.membership.plan.nombre,
            que: f.motivo ? `${que}. ${f.motivo}` : que,
            origen: ORIGEN[f.origen] ?? f.origen,
            vigencia: f.membership.fechaVencimiento,
            usos: f.membership.lavadosRestantes + f.membership.lavadosBonoRestantes,
          },
        }
      }),
    }
  })
}

// ── Operación ──────────────────────────────────────────────────────────────
export const VISTAS_DE_OPERACION = [
  ['TODOS', 'Todos los canjes'],
  ['DESCONTADOS', 'Descontaron un uso'],
  ['SIN_DESCONTAR', 'Sin descontar'],
  ['REVERTIDAS', 'Revertidas en el periodo'],
] as const

const operacion: Lector = (companyId, rango, p, trozo) => {
  const vista = vistaPedida(VISTAS_DE_OPERACION, p.vista)
  const enFecha = { gte: rango.desde, lt: rango.hasta }
  const where: Prisma.VisitWhereInput = {
    companyId,
    ...(vista === 'REVERTIDAS' ? { revertidaAt: enFecha } : { fechaVisita: enFecha, ...(vista === 'TODOS' ? {} : { descontado: vista === 'DESCONTADOS' }) }),
    ...(p.sucursalId ? { sucursalId: p.sucursalId } : {}),
    ...(p.empleadoId ? { empleadoId: p.empleadoId } : {}),
    ...deLaPersona(p.buscar),
  }
  return conEmpresa(companyId, async (tx) => {
    const filas = await tx.visit.findMany({
      where,
      orderBy: ordenar(p.orden, (d) => (vista === 'REVERTIDAS' ? { revertidaAt: d } : { fechaVisita: d }), (nombre) => ({ cliente: { nombre } })),
      skip: trozo.saltar,
      take: trozo.tomar,
      select: { id: true, fechaVisita: true, revertidaAt: true, revertidaMotivo: true, servicio: true, descontado: true, cliente, sucursal: { select: { nombre: true } }, empleado: { select: { name: true } } },
    })
    return {
      columnas: [
        FECHA,
        CLIENTE,
        { clave: 'servicio', encabezado: 'Servicio' },
        { clave: 'sucursal', encabezado: 'Sucursal' },
        ...(p.verEmpleados ? [{ clave: 'empleado', encabezado: 'Empleado' }] : []),
        { clave: 'desconto', encabezado: 'Descontó' },
      ],
      total: await tx.visit.count({ where }),
      filas: filas.map((v) => ({
        id: v.id,
        cliente: v.cliente,
        valores: {
          fecha: vista === 'REVERTIDAS' ? v.revertidaAt : v.fechaVisita,
          servicio: v.servicio,
          sucursal: v.sucursal?.nombre ?? null,
          empleado: v.empleado?.name ?? null,
          desconto: v.revertidaAt ? (v.revertidaMotivo ? `Revertida. ${v.revertidaMotivo}` : 'Revertida') : v.descontado ? 'Sí' : 'No',
        },
      })),
    }
  })
}

// ── Citas ──────────────────────────────────────────────────────────────────
export const VISTAS_DE_CITAS = [
  ['TODAS', 'Todas las citas'],
  ['POR_CONFIRMAR', 'Pendientes de confirmar'],
  ['CONFIRMADA', 'Confirmada'],
  ['COMPLETADA', 'Completada'],
  ['CANCELADA', 'Cancelada'],
  ['NO_ASISTIO', 'No asistió'],
  ['SIN_CERRAR', 'Ya pasaron sin cerrar'],
  ['RESERVADAS', 'Reservadas en el periodo'],
  ['ABIERTOS', 'Todavía abiertas'],
] as const
const ESTADO_CITA: Record<string, { texto: string; tono: Tono }> = {
  PENDIENTE: sello('Por confirmar', 'warning'),
  CONFIRMADA: sello('Confirmada', 'success'),
  COMPLETADA: sello('Completada', 'success'),
  CANCELADA: sello('Cancelada', 'destructive'),
  NO_ASISTIO: sello('No asistió', 'destructive'),
}
const ABIERTAS = ['PENDIENTE', 'CONFIRMADA'] as const

const citas: Lector = (companyId, rango, p, trozo) => {
  const vista = vistaPedida(VISTAS_DE_CITAS, p.vista)
  const ahora = new Date()
  const agendada = { inicio: { gte: rango.desde, lt: rango.hasta } }
  const CUAL: Record<(typeof VISTAS_DE_CITAS)[number][0], Prisma.CitaWhereInput> = {
    TODAS: agendada,
    // Una cita sin confirmar para el jueves es un pendiente hoy, se mire el mes que se mire.
    POR_CONFIRMAR: { estado: 'PENDIENTE', inicio: { gte: ahora } },
    CONFIRMADA: { ...agendada, estado: 'CONFIRMADA' },
    COMPLETADA: { ...agendada, estado: 'COMPLETADA' },
    CANCELADA: { ...agendada, estado: 'CANCELADA' },
    NO_ASISTIO: { ...agendada, estado: 'NO_ASISTIO' },
    SIN_CERRAR: { estado: { in: [...ABIERTAS] }, inicio: { gte: rango.desde, lt: rango.hasta < ahora ? rango.hasta : ahora } },
    RESERVADAS: { createdAt: agendada.inicio },
    ABIERTOS: { ...agendada, estado: { in: [...ABIERTAS] } },
  }
  const where: Prisma.CitaWhereInput = { companyId, ...CUAL[vista], ...(p.servicio ? { servicio: p.servicio } : {}), ...(p.sucursalId ? { sucursalId: p.sucursalId } : {}), ...deLaPersona(p.buscar) }
  return conEmpresa(companyId, async (tx) => {
    const filas = await tx.cita.findMany({
      where,
      orderBy: ordenar(p.orden, (d) => (vista === 'RESERVADAS' ? { createdAt: d } : { inicio: d }), (nombre) => ({ cliente: { nombre } })),
      skip: trozo.saltar,
      take: trozo.tomar,
      select: { id: true, inicio: true, createdAt: true, servicio: true, estado: true, cliente, sucursal: { select: { nombre: true } }, atendidaPor: { select: { name: true } } },
    })
    return {
      columnas: [
        { clave: 'inicio', encabezado: 'Cuándo era', tipo: 'fechaHora' },
        { clave: 'reservada', encabezado: 'Se reservó', tipo: 'fecha' },
        CLIENTE,
        { clave: 'servicio', encabezado: 'Servicio' },
        { clave: 'sucursal', encabezado: 'Sucursal' },
        ...(p.verEmpleados ? [{ clave: 'atendio', encabezado: 'Atendió' }] : []),
        { clave: 'estado', encabezado: 'Estado hoy' },
      ],
      total: await tx.cita.count({ where }),
      filas: filas.map((c) => ({
        id: c.id,
        cliente: c.cliente,
        valores: { inicio: c.inicio, reservada: c.createdAt, servicio: c.servicio, sucursal: c.sucursal?.nombre ?? null, atendio: c.atendidaPor?.name ?? 'Sin asignar', estado: ESTADO_CITA[c.estado] ?? c.estado },
      })),
    }
  })
}

/** Cada reporte con detalle: su título, sus vistas y cómo se leen sus filas. */
export const DETALLES = {
  finanzas: { titulo: 'Detalle de finanzas', vistas: VISTAS_DE_FINANZAS, leer: finanzas },
  membresias: { titulo: 'Detalle del ciclo de vida', vistas: VISTAS_DE_MEMBRESIAS, leer: membresias },
  operacion: { titulo: 'Detalle de operación', vistas: VISTAS_DE_OPERACION, leer: operacion },
  citas: { titulo: 'Detalle de citas', vistas: VISTAS_DE_CITAS, leer: citas },
} as const satisfies Record<string, { titulo: string; vistas: readonly (readonly [string, string])[]; leer: Lector }>
export type QueDetalle = keyof typeof DETALLES
