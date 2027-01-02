import 'server-only'
import { Prisma } from '@prisma/client'
import { conEmpresa } from '@/lib/tenant'
import { limiteDiaLocal, type Rango } from '@/modules/reportes/rango'
import { FOTO, fotoDe } from '@/modules/orders/fila-empresa'
import { ultimosMeses } from '@/modules/riesgo/panel-mensual'
import { cobros } from './dinero'
import { parte } from './nucleo'

/**
 * Lo que los reportes nuevos enseñan y el motor de siempre no calculaba. Cada lectura va por su lado: la que falla devuelve `null` y
 * su tarjeta no sale, en vez de enseñar un cero que no es verdad.
 */
type Tx = Prisma.TransactionClient
type Tramo = Pick<Rango, 'desde' | 'hasta'>

const leer = <T>(companyId: string, que: string, correr: (tx: Tx) => Promise<T>): Promise<T | null> =>
  conEmpresa(companyId, correr).catch((e) => {
    console.error(`[reportes nuevos] ${que}:`, e instanceof Error ? e.message : e)
    return null
  })

/** Lo que más se vendió de la tienda en el periodo: pedidos completados y ventas del mostrador. */
export const masVendidos = (companyId: string, { desde, hasta }: Tramo, sucursalId?: string) =>
  leer(companyId, 'lo que más se vende', async (tx) => {
    const filas = await tx.$queryRaw<{ id: string; n: bigint }[]>`
      SELECT v."catalogItemId" AS id, sum(l."quantity") AS n
        FROM "membego_order_lines" l
        JOIN "membego_orders" o ON o."id" = l."orderId"
        JOIN "catalog_variants" v ON v."id" = l."catalogVariantId"
       WHERE l."companyId" = ${companyId} AND o."status"::text = 'COMPLETED'
         AND o."completedAt" >= ${desde} AND o."completedAt" < ${hasta}
         ${sucursalId ? Prisma.sql`AND o."locationId" = ${sucursalId}` : Prisma.empty}
       GROUP BY 1 ORDER BY n DESC, 1 LIMIT 3`
    const fichas = await tx.catalogItem.findMany({ where: { companyId, id: { in: filas.map((f) => f.id) } }, select: { id: true, name: true, ...FOTO } })
    return filas.flatMap((f) => {
      const ficha = fichas.find((x) => x.id === f.id)
      return ficha ? [{ id: f.id, nombre: ficha.name, foto: fotoDe(ficha), n: Number(f.n) }] : []
    })
  })

/** Quién vino más, con lo que dejó. Sin permiso de ver dinero, `compro` no se pregunta. */
export const clientesActivos = (companyId: string, { desde, hasta }: Tramo, conDinero: boolean, { orden = 'visitas', sucursalId }: { orden?: 'visitas' | 'dejo'; sucursalId?: string } = {}) =>
  leer(companyId, 'clientes más activos', async (tx) => {
    const filas = await tx.$queryRaw<{ id: string; nombre: string; visitas: bigint; operaciones: bigint; compro: unknown }[]>`
      WITH v AS (SELECT "clienteId", count(*) AS n FROM "visits" WHERE "companyId" = ${companyId} AND "revertidaAt" IS NULL AND "fechaVisita" >= ${desde} AND "fechaVisita" < ${hasta} ${sucursalId ? Prisma.sql`AND "sucursalId" = ${sucursalId}` : Prisma.empty} GROUP BY 1),
           c AS (${conDinero ? Prisma.sql`SELECT x."clienteId", count(*) AS n, sum(x.monto) AS monto FROM (${cobros(companyId, desde, hasta)}) x ${sucursalId ? Prisma.sql`WHERE x."sucursalId" = ${sucursalId}` : Prisma.empty} GROUP BY 1` : Prisma.sql`SELECT NULL::text AS "clienteId", 0::bigint AS n, 0::numeric AS monto WHERE false`})
      SELECT cl."id", cl."nombre", coalesce(v.n, 0) AS visitas, coalesce(c.n, 0) AS operaciones, coalesce(c.monto, 0) AS compro
        FROM "clientes" cl LEFT JOIN v ON v."clienteId" = cl."id" LEFT JOIN c ON c."clienteId" = cl."id"
       WHERE cl."companyId" = ${companyId} AND (v.n > 0 OR c.n > 0)
       ORDER BY ${orden === 'dejo' ? Prisma.sql`compro DESC, visitas DESC` : Prisma.sql`visitas DESC, compro DESC`}, cl."nombre" LIMIT 5`
    return filas.map((f) => ({ id: f.id, nombre: f.nombre, visitas: Number(f.visitas), operaciones: Number(f.operaciones), compro: conDinero ? Number(f.compro) : null }))
  })

/** De quienes compraron en el periodo, qué parte ya había comprado antes (o compró más de una vez). */
export const vuelvenAComprar = (companyId: string, { desde, hasta }: Tramo, sucursalId?: string) =>
  leer(companyId, 'vuelven a comprar', async (tx) => {
    const [f] = await tx.$queryRaw<{ todos: bigint; repiten: bigint }[]>`
      SELECT count(*) AS todos, count(*) FILTER (WHERE c.n > 1 OR EXISTS (
               SELECT 1 FROM "transactions" t WHERE t."companyId" = ${companyId} AND t."clienteId" = c."clienteId"
                  AND t."estado"::text IN ('APPROVED', 'APPLIED') AND t."monto" > 0 AND t."createdAt" < ${desde})) AS repiten
        FROM (SELECT x."clienteId", count(*) AS n FROM (${cobros(companyId, desde, hasta)}) x WHERE x."clienteId" IS NOT NULL ${sucursalId ? Prisma.sql`AND x."sucursalId" = ${sucursalId}` : Prisma.empty} GROUP BY 1) c`
    return parte(Number(f.repiten), Number(f.todos))
  })

/** El primer instante de cada uno de los últimos seis meses, y el de ahora como cierre del último. */
function seisMeses(timeZone: string, ahora: Date) {
  const meses = ultimosMeses(ahora, timeZone, 6)
  return meses.map((mes, i) => ({ mes, desde: limiteDiaLocal(`${mes}-01`, timeZone), hasta: meses[i + 1] ? limiteDiaLocal(`${meses[i + 1]}-01`, timeZone) : ahora }))
}

/**
 * Cuántas membresías estaban vigentes al cerrar cada mes (el último, hoy). Se cuenta con las fechas de hoy de cada membresía: desde su
 * primera activación hasta que venció o se canceló.
 */
export const membresiasPorMes = (companyId: string, timeZone: string, planId?: string, ahora = new Date()) =>
  leer(companyId, 'membresías por mes', async (tx) => {
    const meses = seisMeses(timeZone, ahora)
    const [f] = await tx.$queryRaw<Record<string, bigint>[]>`
      SELECT ${Prisma.join(meses.map((m, i) => Prisma.sql`count(*) FILTER (WHERE x.desde < ${m.hasta} AND (x.vence IS NULL OR x.vence >= ${m.hasta}) AND (x.baja IS NULL OR x.baja >= ${m.hasta})) AS ${Prisma.raw(`m${i}`)}`))}
        FROM (
          SELECT coalesce((SELECT min(e."ocurridoEn") FROM "membresia_eventos" e WHERE e."membershipId" = m."id" AND e."tipo"::text = 'ACTIVADA'), m."fechaInicio", m."fechaPago", m."createdAt") AS desde,
                 m."fechaVencimiento" AS vence,
                 CASE WHEN m."estado"::text = 'CANCELADA' THEN coalesce((SELECT max(e."ocurridoEn") FROM "membresia_eventos" e WHERE e."membershipId" = m."id" AND e."tipo"::text = 'CANCELADA'), m."updatedAt") END AS baja
            FROM "memberships" m
           WHERE m."companyId" = ${companyId} AND m."estado"::text IN ('ACTIVA', 'VENCIDA', 'CANCELADA') AND m."fechaInicio" IS NOT NULL
             ${planId ? Prisma.sql`AND m."planId" = ${planId}` : Prisma.empty}
        ) x`
    return meses.map((m, i) => ({ mes: m.mes, n: Number(f[`m${i}`]) }))
  })

/** Las fichas nuevas de cada mes. */
export const clientesPorMes = (companyId: string, timeZone: string, ahora = new Date()) =>
  leer(companyId, 'clientes por mes', async (tx) => {
    const out: { mes: string; n: number }[] = []
    for (const m of seisMeses(timeZone, ahora)) out.push({ mes: m.mes, n: await tx.cliente.count({ where: { companyId, createdAt: { gte: m.desde, lt: m.hasta } } }) })
    return out
  })

/** Las visitas que siguen en pie: las revertidas no cuentan. */
export const visitasEnPie = (companyId: string, { desde, hasta }: Tramo, sucursalId?: string, empleadoId?: string) =>
  leer(companyId, 'visitas', (tx) => tx.visit.count({ where: { companyId, revertidaAt: null, fechaVisita: { gte: desde, lt: hasta }, ...(sucursalId ? { sucursalId } : {}), ...(empleadoId ? { empleadoId } : {}) } }))

/** Cuánto tarda un carro en la fila, de que se empieza a que está listo. Solo los que tienen las dos horas marcadas. */
export const tiempoPromedio = (companyId: string, { desde, hasta }: Tramo, sucursalId?: string, empleadoId?: string) =>
  leer(companyId, 'tiempo promedio', async (tx) => {
    const [f] = await tx.$queryRaw<{ minutos: unknown }[]>`
      SELECT avg(extract(epoch FROM (coalesce("listoAt", "entregadoAt") - "inicioAt")) / 60) AS minutos FROM "cola_vehiculos"
       WHERE "companyId" = ${companyId} AND "inicioAt" >= ${desde} AND "inicioAt" < ${hasta} AND coalesce("listoAt", "entregadoAt") > "inicioAt"
         ${sucursalId ? Prisma.sql`AND "sucursalId" = ${sucursalId}` : Prisma.empty} ${empleadoId ? Prisma.sql`AND "atendidoPorId" = ${empleadoId}` : Prisma.empty}`
    return f.minutos == null ? null : Math.round(Number(f.minutos))
  })

/** Con qué beneficio se atendió: el plan de la membresía o la promoción que se canjeó. */
export const canjesPorBeneficio = (companyId: string, { desde, hasta }: Tramo, sucursalId?: string, empleadoId?: string) =>
  leer(companyId, 'canjes por beneficio', async (tx) => {
    const filtro = (t: string) => Prisma.sql`${sucursalId ? Prisma.sql`AND ${Prisma.raw(t)}."sucursalId" = ${sucursalId}` : Prisma.empty} ${empleadoId ? Prisma.sql`AND ${Prisma.raw(t)}."empleadoId" = ${empleadoId}` : Prisma.empty}`
    const filas = await tx.$queryRaw<{ nombre: string; n: bigint }[]>`
      SELECT nombre, sum(n) AS n FROM (
        SELECT p."nombre", count(*) AS n FROM "visits" v JOIN "memberships" m ON m."id" = v."membershipId" JOIN "plans" p ON p."id" = m."planId"
         WHERE v."companyId" = ${companyId} AND v."fechaVisita" >= ${desde} AND v."fechaVisita" < ${hasta} ${filtro('v')} GROUP BY 1
        UNION ALL
        SELECT regexp_replace(coalesce(t."snapshot"->>'beneficio', t."snapshot"->>'servicio', 'Promoción'), '^Transferencia enviada · ', ''), count(*) FROM "transactions" t
         WHERE t."companyId" = ${companyId} AND t."tipo"::text IN ('PROMOTION_USE', 'BENEFIT_USE', 'REWARD_REDEMPTION', 'COUPON_USE') AND t."estado"::text IN ('APPROVED', 'APPLIED')
           AND t."visitId" IS NULL AND coalesce(t."snapshot"->>'beneficio', t."snapshot"->>'servicio', '') NOT LIKE 'Consumo gift card%' AND t."createdAt" >= ${desde} AND t."createdAt" < ${hasta} ${filtro('t')} GROUP BY 1
      ) x GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 8`
    return filas.map((f) => [f.nombre, Number(f.n)] as [string, number])
  })

export const visitasRevertidas = (companyId: string, { desde, hasta }: Tramo, conEmpleado: boolean, filtro: { sucursalId?: string; empleadoId?: string } = {}) =>
  leer(companyId, 'visitas revertidas', async (tx) => {
    const filas = await tx.visit.findMany({
      where: { companyId, revertidaAt: { gte: desde, lt: hasta }, ...(filtro.sucursalId ? { sucursalId: filtro.sucursalId } : {}), ...(filtro.empleadoId ? { empleadoId: filtro.empleadoId } : {}) },
      orderBy: { revertidaAt: 'desc' },
      take: 5,
      select: { id: true, servicio: true, revertidaAt: true, revertidaPorSistema: true, cliente: { select: { id: true, nombre: true } }, revertidaPor: { select: { name: true } } },
    })
    return filas.map((v) => ({ id: v.id, cliente: v.cliente, servicio: v.servicio, cuando: v.revertidaAt!, quien: conEmpleado ? (v.revertidaPor?.name ?? (v.revertidaPorSistema ? 'el sistema' : null)) : null }))
  })

/** Cuántas veces vino cada persona en el periodo. Solo los números: de quién es cada uno no sale de aquí. */
export const visitasPorPersona = (companyId: string, { desde, hasta }: Tramo) =>
  leer(companyId, 'veces al mes', async (tx) => {
    const filas = await tx.visit.groupBy({ by: ['clienteId'], where: { companyId, revertidaAt: null, fechaVisita: { gte: desde, lt: hasta } }, _count: { _all: true } })
    return filas.map((f) => f._count._all)
  })

/** De quienes vinieron hace entre 30 y 60 días, cuántos volvieron dentro de los 30 días siguientes. */
export const vuelvenEn30Dias = (companyId: string, ahora = new Date()) =>
  leer(companyId, 'vuelven en 30 días', async (tx) => {
    const hace = (d: number) => new Date(ahora.getTime() - d * 86_400_000)
    const [f] = await tx.$queryRaw<{ todos: bigint; vuelven: bigint }[]>`
      SELECT count(*) AS todos, count(*) FILTER (WHERE EXISTS (
               SELECT 1 FROM "visits" w WHERE w."companyId" = ${companyId} AND w."clienteId" = u."clienteId" AND w."revertidaAt" IS NULL
                  AND w."fechaVisita" > u.ultima AND w."fechaVisita" <= u.ultima + interval '30 days')) AS vuelven
        FROM (SELECT "clienteId", max("fechaVisita") AS ultima FROM "visits" WHERE "companyId" = ${companyId} AND "revertidaAt" IS NULL AND "fechaVisita" >= ${hace(60)} AND "fechaVisita" < ${hace(30)} GROUP BY 1) u`
    return parte(Number(f.vuelven), Number(f.todos))
  })

export const seguidoresYReferidos = (companyId: string) =>
  leer(companyId, 'seguidores', async (tx) => ({
    seguidores: await tx.companyFollow.count({ where: { companyId } }),
    referidos: await tx.referido.count({ where: { companyId, sospechoso: false } }),
  }))

/** Quién trae más gente, con lo que pasó en cada paso. Lleva nombres: solo con permiso de datos personales. */
export const quienTraeMas = (companyId: string, { desde, hasta }: Tramo) =>
  leer(companyId, 'quién trae más gente', async (tx) => {
    const filas = await tx.$queryRaw<{ id: string; nombre: string; clics: bigint; registros: bigint; membresias: bigint }[]>`
      SELECT c."id", c."nombre", count(*) FILTER (WHERE e."tipo"::text = 'CLICK') AS clics, count(*) FILTER (WHERE e."tipo"::text = 'REGISTRO') AS registros,
             count(*) FILTER (WHERE e."tipo"::text = 'MEMBRESIA') AS membresias
        FROM "referral_events" e JOIN "clientes" c ON c."id" = e."clienteId"
       WHERE e."companyId" = ${companyId} AND e."tipo"::text IN ('CLICK', 'REGISTRO', 'MEMBRESIA') AND e."createdAt" >= ${desde} AND e."createdAt" < ${hasta}
       GROUP BY 1, 2 ORDER BY registros DESC, clics DESC, 2 LIMIT 10`
    return filas.map((f) => ({ id: f.id, nombre: f.nombre, clics: Number(f.clics), registros: Number(f.registros), membresias: Number(f.membresias) }))
  })

/** Los premios del periodo, sin los rechazados: cuántos fueron para quien invita y cuántos para quien llegó invitado. */
export const recompensasOtorgadas = (companyId: string, { desde, hasta }: Tramo) =>
  leer(companyId, 'recompensas', async (tx) => {
    const [f] = await tx.$queryRaw<{ invita: bigint; invitado: bigint }[]>`
      SELECT (SELECT count(*) FROM "referral_recompensas" x WHERE x."companyId" = ${companyId} AND x."estado"::text <> 'RECHAZADA' AND x."createdAt" >= ${desde} AND x."createdAt" < ${hasta})
               + count(*) FILTER (WHERE l."clienteId" IS NULL OR l."clienteId" = g."clienteId") AS invita,
             count(*) FILTER (WHERE l."clienteId" <> g."clienteId") AS invitado
        FROM "growth_rewards" g LEFT JOIN "growth_links" l ON l."id" = g."growthLinkId"
       WHERE g."companyId" = ${companyId} AND g."estado"::text <> 'RECHAZADA' AND g."createdAt" >= ${desde} AND g."createdAt" < ${hasta}`
    return { invita: Number(f.invita), invitado: Number(f.invitado) }
  })

/** Las promociones publicadas que más se obtuvieron, con su foto, sus vistas de siempre y lo que dejaron en el periodo. */
export const promocionesDelPeriodo = (companyId: string, { desde, hasta }: Tramo, conDinero: boolean, ahora = new Date()) =>
  leer(companyId, 'promociones del periodo', async (tx) => {
    const filas = await tx.$queryRaw<{ id: string; titulo: string; foto: string | null; vistas: number; viva: boolean; obtenidas: bigint; usadas: bigint; dinero: unknown }[]>`
      SELECT p."id", p."titulo", p."imagenUrl" AS foto, p."viewCount" AS vistas,
             (p."activo" AND NOT p."archivada" AND (p."vigenciaHasta" IS NULL OR p."vigenciaHasta" >= ${ahora})) AS viva,
             coalesce(c.obtenidas, 0) AS obtenidas, coalesce(c.usadas, 0) AS usadas, coalesce(c.dinero, 0) AS dinero
        FROM "promociones" p
        LEFT JOIN (
          SELECT "promocionId", count(*) AS obtenidas, count(*) FILTER (WHERE "usosRestantes" < "usosIncluidos") AS usadas,
                 sum("montoPagado") FILTER (WHERE "pagoConfirmado") AS dinero
            FROM "producto_compras" WHERE "companyId" = ${companyId} AND "createdAt" >= ${desde} AND "createdAt" < ${hasta} AND "estado"::text NOT IN ('CANCELADA', 'RECHAZADA') GROUP BY 1
        ) c ON c."promocionId" = p."id"
       WHERE p."companyId" = ${companyId} AND (c.obtenidas > 0 OR (p."activo" AND NOT p."archivada"))
       ORDER BY obtenidas DESC, p."viewCount" DESC, p."titulo" LIMIT 8`
    return filas.map((f) => ({ ...f, vistas: Number(f.vistas), obtenidas: Number(f.obtenidas), usadas: Number(f.usadas), dinero: conDinero ? Number(f.dinero) : null }))
  })

/** Las gift cards del negocio, las más nuevas primero. */
export const tarjetasDeRegalo = (companyId: string, estado: '' | 'ACTIVA' | 'AGOTADA', verNombres: boolean) =>
  leer(companyId, 'gift cards', async (tx) => {
    const filas = await tx.giftCard.findMany({
      where: { companyId, estado: estado || { in: ['ACTIVA', 'AGOTADA'] } },
      orderBy: { createdAt: 'desc' },
      take: 20,
      select: { id: true, codigo: true, estado: true, saldo: true, compradorClienteId: true, destinatarioClienteId: true },
    })
    const ids = verNombres ? [...new Set(filas.flatMap((f) => [f.compradorClienteId, f.destinatarioClienteId]).filter((x): x is string => x !== null))] : []
    const nombres = new Map((await tx.cliente.findMany({ where: { id: { in: ids }, companyId }, select: { id: true, nombre: true } })).map((c) => [c.id, c.nombre.split(' ')[0]]))
    return filas.map((f) => ({
      id: f.id,
      codigo: f.codigo,
      activa: f.estado === 'ACTIVA',
      saldo: Number(f.saldo),
      de: nombres.get(f.compradorClienteId) ?? null,
      para: (f.destinatarioClienteId && nombres.get(f.destinatarioClienteId)) || null,
    }))
  })
