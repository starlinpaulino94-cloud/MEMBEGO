import 'server-only'
import { Prisma } from '@prisma/client'
import { conEmpresa } from '@/lib/tenant'
import { leerRango, MAX_DIAS_SERIE, sumarDias, variacion, type Rango } from '@/modules/reportes/rango'
import { ESTADOS_ABIERTOS } from '@/modules/orders/domain'
import type { Kpi } from '@/modules/reportes/queries'
import type { Paginacion } from '@/lib/paginacion'
import { normalizarBusqueda } from '@/modules/busqueda/normalizar'
import type { OrdenDelDetalle } from './nucleo'

/**
 * Lo cobrado, contado UNA vez. Un cobro es un asiento del libro de ventas o, si la membresía se pagó y nadie registró su venta, la
 * membresía misma. La lista sale de una sola consulta que usan el reporte de Finanzas, su detalle, el Inicio y Miembros: por eso
 * las partes suman el total y el detalle suma la cifra. (El reporte del diseño de hoy suma dos veces la membresía cobrada en el
 * mostrador; ver `docs/REDISENO_INTERRUPTOR.md`.)
 */
type Tx = Prisma.TransactionClient
export type Origen = 'membresias' | 'promociones' | 'directas'

const COBRADOS = Prisma.sql`('APPROVED', 'APPLIED')`

/** Cada cobro del tramo: cuándo, quién, dónde, cómo, cuánto y de qué fue. */
export const cobros = (companyId: string, desde: Date, hasta: Date) => Prisma.sql`
  SELECT t."id", t."createdAt" AS fecha, t."clienteId", t."sucursalId", t."empleadoId", t."metodoCobro"::text AS metodo,
         coalesce(t."monto", 0) AS monto, regexp_replace(coalesce(t."snapshot"->>'detalle', t."snapshot"->>'servicio'), '^Plan Plan ', 'Plan ') AS que,
         CASE WHEN jsonb_typeof(t."snapshot"->'descuento') = 'string' AND t."snapshot"->>'descuento' ~ '^[0-9]+(\.[0-9]+)?$'
              THEN (t."snapshot"->>'descuento')::numeric ELSE 0 END
         -- El descuento de bienvenida vive en la membresía: se anota en su primer pago, no en cada renovación.
         + coalesce((SELECT b."descuentoBienvenida" FROM "memberships" b WHERE b."id" = t."membershipId" AND t."id" = (
             SELECT x."id" FROM "transactions" x
              WHERE x."membershipId" = b."id" AND x."tipo"::text = 'SALE' AND x."estado"::text IN ${COBRADOS}
              ORDER BY x."createdAt", x."id" LIMIT 1)), 0) AS descuento,
         CASE WHEN t."membershipId" IS NOT NULL OR t."snapshot"->>'ordenTipo' = 'MEMBRESIA' OR i."planDestinoId" IS NOT NULL THEN 'membresias'
              WHEN t."tipo"::text = 'PROMOTION_USE' OR i."compraId" IS NOT NULL OR t."snapshot"->>'ordenTipo' = 'PROMOCION'
                OR (t."snapshot"->>'ordenTipo' IS NULL AND t."snapshot"->>'detalle' LIKE 'Promoción %') THEN 'promociones'
              ELSE 'directas' END AS origen,
         true AS asiento
    FROM "transactions" t
    LEFT JOIN "pago_intentos" i ON i."id" = t."pagoIntentoId"
   WHERE t."companyId" = ${companyId} AND t."estado"::text IN ${COBRADOS} AND t."monto" > 0
     AND t."createdAt" >= ${desde} AND t."createdAt" < ${hasta}
  UNION ALL
  SELECT m."id", coalesce(m."fechaPago", m."updatedAt"), m."clienteId", m."sucursalPagoId", NULL, mp."tipo"::text,
         m."montoPagado", p."nombre", coalesce(m."descuentoBienvenida", 0), 'membresias', false
    FROM "memberships" m
    JOIN "plans" p ON p."id" = m."planId"
    LEFT JOIN "metodos_pago" mp ON mp."id" = m."metodoPagoId"
   WHERE m."companyId" = ${companyId} AND m."pagoConfirmado" AND m."montoPagado" > 0
     AND coalesce(m."fechaPago", m."updatedAt") >= ${desde} AND coalesce(m."fechaPago", m."updatedAt") < ${hasta}
     AND NOT EXISTS (
       SELECT 1 FROM "transactions" v
        WHERE v."membershipId" = m."id" AND v."tipo"::text = 'SALE' AND v."estado"::text IN ${COBRADOS}
          AND v."createdAt" >= ${desde} AND v."createdAt" < ${hasta}
     )`

export interface FiltroDeDinero {
  sucursalId?: string
  empleadoId?: string
  /** Solo los asientos del libro de ventas. */
  soloCaja?: boolean
}
const filtrado = (f: FiltroDeDinero) => Prisma.sql`
  ${f.sucursalId ? Prisma.sql`AND c."sucursalId" = ${f.sucursalId}` : Prisma.empty}
  ${f.empleadoId ? Prisma.sql`AND c."empleadoId" = ${f.empleadoId}` : Prisma.empty}
  ${f.soloCaja ? Prisma.sql`AND c.asiento` : Prisma.empty}`

export async function cobrosEntre(tx: Tx, companyId: string, desde: Date, hasta: Date): Promise<{ monto: number; fecha: Date }[]> {
  const filas = await tx.$queryRaw<{ monto: unknown; fecha: Date }[]>`SELECT c.monto, c.fecha FROM (${cobros(companyId, desde, hasta)}) c`
  return filas.map((f) => ({ monto: Number(f.monto), fecha: f.fecha }))
}

interface Sumado {
  origen: Origen
  sucursal: string | null
  metodo: string | null
  asiento: boolean
  n: number
  monto: number
  descuento: number
}
async function sumar(tx: Tx, companyId: string, desde: Date, hasta: Date, f: FiltroDeDinero = {}): Promise<Sumado[]> {
  const filas = await tx.$queryRaw<(Omit<Sumado, 'n' | 'monto' | 'descuento'> & { n: bigint; monto: unknown; descuento: unknown })[]>`
    SELECT c.origen, s."nombre" AS sucursal, c.metodo, c.asiento, count(*) AS n, sum(c.monto) AS monto, sum(c.descuento) AS descuento
      FROM (${cobros(companyId, desde, hasta)}) c
      LEFT JOIN "sucursales" s ON s."id" = c."sucursalId"
     WHERE true ${filtrado(f)}
     GROUP BY 1, 2, 3, 4`
  return filas.map((x) => ({ ...x, n: Number(x.n), monto: Number(x.monto), descuento: Number(x.descuento) }))
}

const centavos = (n: number) => Math.round(n * 100) / 100
const suma = (filas: readonly Sumado[], cuales: (f: Sumado) => boolean = () => true) => centavos(filas.filter(cuales).reduce((s, f) => s + f.monto, 0))
const veces = (filas: readonly Sumado[]) => filas.reduce((s, f) => s + f.n, 0)

export const totalCobrado = async (tx: Tx, companyId: string, desde: Date, hasta: Date): Promise<number> => suma(await sumar(tx, companyId, desde, hasta))
/** Lo que entró por membresías: las ventas con su membresía y las que se cobraron sin registrar la venta. */
export const cobradoDeMembresias = async (tx: Tx, companyId: string, desde: Date, hasta: Date): Promise<number> => suma(await sumar(tx, companyId, desde, hasta), (f) => f.origen === 'membresias')

const agrupar = (filas: readonly Sumado[], clave: (f: Sumado) => string): { nombre: string; monto: number; n: number }[] => {
  const m = new Map<string, { nombre: string; monto: number; n: number }>()
  for (const f of filas) {
    const nombre = clave(f)
    const fila = m.get(nombre) ?? { nombre, monto: 0, n: 0 }
    fila.monto = centavos(fila.monto + f.monto)
    fila.n += f.n
    m.set(nombre, fila)
  }
  return [...m.values()].sort((a, b) => b.monto - a.monto)
}

export const METODO: Record<string, string> = { EFECTIVO: 'Efectivo', TARJETA: 'Tarjeta', TRANSFERENCIA: 'Transferencia', PRESENCIAL: 'En sucursal', OTRO: 'Otro' }
const SIN_METODO = 'Sin registrar'
const SIN_SUCURSAL = 'Sin sucursal'

export interface DineroDelPeriodo {
  total: Kpi
  operaciones: Kpi
  /** Solo los asientos del libro de ventas: lo que la app llama «ingreso de caja». */
  caja: Kpi
  membresias: Kpi
  promociones: Kpi
  directas: Kpi
  descuentos: number
  porMetodo: { nombre: string; monto: number; n: number }[]
  porSucursal: { nombre: string; monto: number; n: number }[]
}

export async function getDinero(companyId: string, rango: Rango, filtro: FiltroDeDinero = {}): Promise<DineroDelPeriodo> {
  const [ahora, antes] = await conEmpresa(companyId, async (tx) => [
    await sumar(tx, companyId, rango.desde, rango.hasta, filtro),
    await sumar(tx, companyId, rango.anterior.desde, rango.anterior.hasta, filtro),
  ])
  const kpi = (valor: number, anterior: number): Kpi => ({ valor, anterior, variacion: variacion(valor, anterior) })
  const de = (origen: Origen) => kpi(suma(ahora, (f) => f.origen === origen), suma(antes, (f) => f.origen === origen))
  return {
    total: kpi(suma(ahora), suma(antes)),
    operaciones: kpi(veces(ahora), veces(antes)),
    caja: kpi(suma(ahora, (f) => f.asiento), suma(antes, (f) => f.asiento)),
    membresias: de('membresias'),
    promociones: de('promociones'),
    directas: de('directas'),
    descuentos: centavos(ahora.reduce((s, f) => s + f.descuento, 0)),
    porMetodo: agrupar(ahora, (f) => (f.metodo ? (METODO[f.metodo] ?? f.metodo) : SIN_METODO)),
    porSucursal: agrupar(ahora, (f) => f.sucursal ?? SIN_SUCURSAL),
  }
}

/** Lo cobrado cada día del tramo, con los días en cero incluidos. */
export async function getCobradoPorDia(companyId: string, tramo: Pick<Rango, 'desde' | 'hasta' | 'desdeDia' | 'dias'>, timeZone: string, filtro: FiltroDeDinero = {}): Promise<{ dia: string; monto: number; operaciones: number }[]> {
  const filas = await conEmpresa(companyId, (tx) => tx.$queryRaw<{ dia: string; monto: unknown; n: bigint }[]>`
    SELECT to_char((c.fecha AT TIME ZONE 'UTC' AT TIME ZONE ${timeZone}), 'YYYY-MM-DD') AS dia, sum(c.monto) AS monto, count(*) AS n
      FROM (${cobros(companyId, tramo.desde, tramo.hasta)}) c
     WHERE true ${filtrado(filtro)}
     GROUP BY 1`)
  const porDia = new Map(filas.map((f) => [f.dia, f]))
  return Array.from({ length: Math.min(tramo.dias, MAX_DIAS_SERIE) }, (_, i) => {
    const dia = sumarDias(tramo.desdeDia, i)
    return { dia, monto: Number(porDia.get(dia)?.monto ?? 0), operaciones: Number(porDia.get(dia)?.n ?? 0) }
  })
}

export const VISTAS_DE_COBROS = [
  ['TODO', 'Todo lo cobrado'],
  ['CAJA', 'Ingreso de caja'],
  ['MEMBRESIAS', 'Cobros de membresías'],
  ['PROMOCIONES', 'Cobros de promociones'],
  ['DIRECTAS', 'Ventas directas'],
  ['DESCUENTOS', 'Descuentos aplicados'],
] as const
export type VistaDeCobros = (typeof VISTAS_DE_COBROS)[number][0]

export interface Cobro {
  id: string
  fecha: Date
  cliente: { id: string; nombre: string } | null
  que: string | null
  sucursal: string | null
  atendio: string | null
  metodo: string | null
  descuento: number
  monto: number
}

const QUE_ENTRA: Record<VistaDeCobros, Prisma.Sql> = {
  TODO: Prisma.empty,
  CAJA: Prisma.sql`AND c.asiento`,
  MEMBRESIAS: Prisma.sql`AND c.origen = 'membresias'`,
  PROMOCIONES: Prisma.sql`AND c.origen = 'promociones'`,
  DIRECTAS: Prisma.sql`AND c.origen = 'directas'`,
  DESCUENTOS: Prisma.sql`AND c.descuento > 0`,
}
const EN_ORDEN: Record<OrdenDelDetalle, Prisma.Sql> = {
  nuevas: Prisma.sql`c.fecha DESC, c."id"`,
  viejas: Prisma.sql`c.fecha ASC, c."id"`,
  az: Prisma.sql`cl."nombre" ASC NULLS LAST, c.fecha DESC, c."id"`,
  za: Prisma.sql`cl."nombre" DESC NULLS LAST, c.fecha DESC, c."id"`,
}

/** La lista detrás de las cifras: los mismos cobros, uno por uno. `verEmpleados` decide si sale quién atendió. */
export async function getCobros(
  companyId: string,
  tramo: { desde: Date; hasta: Date },
  { vista = 'TODO', buscar = '', orden = 'nuevas', verEmpleados, ...filtro }: FiltroDeDinero & { vista?: VistaDeCobros; buscar?: string; orden?: OrdenDelDetalle; verEmpleados: boolean },
  paginacion: Pick<Paginacion, 'saltar' | 'tomar'>
): Promise<{ filas: Cobro[]; total: number; monto: number }> {
  const desde = Prisma.sql`
      FROM (${cobros(companyId, tramo.desde, tramo.hasta)}) c
      LEFT JOIN "clientes" cl ON cl."id" = c."clienteId"
     WHERE true ${QUE_ENTRA[vista]} ${filtrado(filtro)}
       ${buscar ? Prisma.sql`AND cl."nombreBusqueda" LIKE ${`%${normalizarBusqueda(buscar).replace(/[\\%_]/g, '\\$&')}%`}` : Prisma.empty}`
  return conEmpresa(companyId, async (tx) => {
    const filas = await tx.$queryRaw<(Omit<Cobro, 'cliente' | 'monto' | 'descuento'> & { clienteId: string | null; cliente: string | null; monto: unknown; descuento: unknown })[]>`
      SELECT c."id", c.fecha, c."clienteId", cl."nombre" AS cliente, c.que, c.metodo, c.descuento, c.monto,
             (SELECT s."nombre" FROM "sucursales" s WHERE s."id" = c."sucursalId") AS sucursal,
             ${verEmpleados ? Prisma.sql`(SELECT u."name" FROM "users" u WHERE u."id" = c."empleadoId")` : Prisma.sql`NULL`} AS atendio
      ${desde}
      ORDER BY ${EN_ORDEN[orden]}
      LIMIT ${paginacion.tomar} OFFSET ${paginacion.saltar}`
    const [agg] = await tx.$queryRaw<{ n: bigint; monto: unknown; descuento: unknown }[]>`SELECT count(*) AS n, coalesce(sum(c.monto), 0) AS monto, coalesce(sum(c.descuento), 0) AS descuento ${desde}`
    return {
      total: Number(agg.n),
      monto: Number(vista === 'DESCUENTOS' ? agg.descuento : agg.monto),
      filas: filas.map(({ clienteId, cliente, ...f }) => ({
        ...f,
        metodo: f.metodo ? (METODO[f.metodo] ?? f.metodo) : null,
        cliente: clienteId && cliente ? { id: clienteId, nombre: cliente } : null,
        monto: Number(f.monto),
        descuento: Number(f.descuento),
      })),
    }
  })
}

/** Lo que el negocio cobró de sus pedidos de la app este mes (los entregados) y lo que le falta por cobrar (los que siguen abiertos). */
export async function dineroDePedidos(tx: Tx, companyId: string, timeZone: string) {
  const mes = leerRango({ rango: 'mes' }, timeZone)
  const [cobrado, abiertos, ultimos] = [
    await tx.membegoOrder.aggregate({ where: { companyId, status: 'COMPLETED', completedAt: { gte: mes.desde, lt: mes.hasta } }, _sum: { total: true } }),
    await tx.membegoOrder.aggregate({ where: { companyId, status: { in: [...ESTADOS_ABIERTOS] } }, _sum: { total: true } }),
    await tx.membegoOrder.findMany({ where: { companyId, status: 'COMPLETED' }, orderBy: { completedAt: 'desc' }, take: 5, select: { id: true, code: true, total: true, paymentMethod: true, customer: { select: { nombre: true } } } }),
  ]
  return {
    cobrado: Number(cobrado._sum.total ?? 0),
    porCobrar: Number(abiertos._sum.total ?? 0),
    ultimos: ultimos.map((p) => ({ id: p.id, codigo: p.code, total: Number(p.total), metodo: p.paymentMethod, cliente: p.customer.nombre })),
  }
}
