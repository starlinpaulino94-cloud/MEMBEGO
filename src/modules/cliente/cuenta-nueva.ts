import { logErrorBd } from '@/lib/prisma-errors'
import { conUsuario, sinEmpresa } from '@/lib/tenant'
import type { SessionUser } from '@/types'
import { misClienteIds } from '@/modules/cliente/afiliacion'
import { fotosDeCategorias } from '@/modules/home/inicio-nuevo-datos'
import { listTicketsCliente } from '@/modules/soporte/queries'
import { getClientePerfil } from '@/modules/cliente/queries'
import { membresiaVigente } from '@/modules/membresia/vigencia'
import { getRegalosCliente as misRegalosVip } from '@/modules/ofertas/queries'
import { getRegalosCliente } from '@/modules/regalos/queries'
import { misCupones } from '@/modules/supply-v2/campaigns/queries'
import { misPuntos } from '@/modules/supply-v2/loyalty/queries'
import { misGuardados } from '@/modules/descubrir/guardados'
import { misVisitas } from '@/modules/visitas-membego/queries'
import { inicioDelAnio, pasosDeLaGuia, type AhorroPorMoneda, type PasoDeLaGuia } from './cuenta-nucleo'

/** REDISEÑO, fase 5: lo que enseñan «Cuenta», «Todas mis opciones» y «Primeros pasos». Solo lee. */

/** `null` cuando no se pudo leer: la tarjeta sale sin su línea, en vez de decir «0» y mentir. */
export interface ResumenDeCuenta {
  readonly ahorro: readonly AhorroPorMoneda[] | null
  readonly pedidos: number | null
  readonly membresias: number | null
  readonly beneficios: number | null
  readonly guardados: number | null
}

const leer = <T,>(que: string, promesa: Promise<T>): Promise<T | null> =>
  promesa.catch((e) => {
    logErrorBd(`cuenta-nueva: ${que}`, e)
    return null
  })

/**
 * Lo que la persona dejó de pagar este año: los descuentos de sus pedidos ENTREGADOS. No se suma un pedido pendiente ni cancelado,
 * ni lo que «vale» una membresía: nadie lo ha guardado como ahorro y sería inventarlo.
 */
async function ahorroDelAnio(clienteIds: readonly string[], ahora: Date): Promise<AhorroPorMoneda[]> {
  if (clienteIds.length === 0) return []
  const filas = await sinEmpresa('cuenta: descuentos de mis pedidos entregados este año (todas mis fichas)', (tx) =>
    tx.membegoOrder.groupBy({
      by: ['currency'],
      where: { customerId: { in: [...clienteIds] }, status: 'COMPLETED', completedAt: { gte: inicioDelAnio(ahora) }, discount: { gt: 0 } },
      _sum: { discount: true },
      orderBy: { _sum: { discount: 'desc' } },
    })
  )
  return filas.map((f) => ({ moneda: f.currency, monto: Number(f._sum.discount ?? 0) }))
}

export async function resumenDeCuenta(user: SessionUser, ahora = new Date()): Promise<ResumenDeCuenta> {
  const ids = await leer('mis fichas', misClienteIds(user.supabaseId))
  if (!ids) return { ahorro: null, pedidos: null, membresias: null, beneficios: null, guardados: null }
  const [ahorro, conteos, vip, guardados] = await Promise.all([
    leer('ahorro', ahorroDelAnio(ids, ahora)),
    leer(
      'conteos',
      sinEmpresa('cuenta: cuántos pedidos, membresías y beneficios tengo (todas mis fichas)', (tx) =>
        Promise.all([
          tx.membegoOrder.count({ where: { customerId: { in: ids } } }),
          tx.membership.count({ where: { clienteId: { in: ids }, ...membresiaVigente(ahora) } }),
          tx.productoCompra.count({ where: { clienteId: { in: ids }, estado: 'ACTIVA', usosRestantes: { gt: 0 } } }),
        ])
      )
    ),
    leer('regalos del negocio', misRegalosVip(ids)),
    leer('guardados', user.metadata.dbUserId ? misGuardados(user.metadata.dbUserId) : Promise.resolve([])),
  ])
  return {
    ahorro,
    pedidos: conteos?.[0] ?? null,
    membresias: conteos?.[1] ?? null,
    beneficios: conteos && vip ? conteos[2] + vip.filter((r) => r.usosPeriodo < r.usosPorPeriodo).length : null,
    guardados: guardados?.length ?? null,
  }
}

export interface PistasDeOpciones {
  /** Un saldo por programa: los puntos de un negocio no sirven en otro, así que nunca se suman. */
  readonly puntos: readonly number[]
  readonly cupones: number
  readonly regalos: number
  readonly visitas: number
}

export async function pistasDeOpciones(user: SessionUser): Promise<PistasDeOpciones> {
  const id = user.metadata.dbUserId
  const [puntos, cupones, regalos, visitas] = await Promise.all([
    id ? leer('puntos', misPuntos(id)) : null,
    id ? leer('cupones', misCupones(id)) : null,
    leer('regalos', getRegalosCliente(user.supabaseId)),
    id ? leer('visitas', misVisitas(id)) : null,
  ])
  return {
    puntos: (puntos ?? []).map((p) => p.disponibles),
    cupones: (cupones ?? []).filter((c) => c.usable).length,
    regalos: regalos?.pendientesRecibidos ?? 0,
    // La misma condición con la que «Mis visitas» pide confirmar una compra.
    visitas: (visitas ?? []).filter((v) => v.status === 'CLOSED' && Number(v.ancillaryTotal) > 0 && !v.customerConfirmedAt && v.disputasAbiertas === 0).length,
  }
}

/** Los cuatro pasos de la demo, con lo que la persona ya hizo de verdad. */
export async function primerosPasos(user: SessionUser): Promise<PasoDeLaGuia[]> {
  const userId = user.metadata.dbUserId
  const ids = await misClienteIds(user.supabaseId)
  const [intereses, sigue, visitas, usados] = await sinEmpresa('primeros pasos: lo que la persona ya hizo', (tx) =>
    Promise.all([
      userId ? tx.userInteres.count({ where: { userId } }) : 0,
      userId ? tx.companyFollow.count({ where: { userId } }) : 0,
      tx.visit.count({ where: { clienteId: { in: ids } } }),
      tx.productoCompra.count({ where: { clienteId: { in: ids }, usosRestantes: { lt: tx.productoCompra.fields.usosIncluidos }, estado: { in: ['ACTIVA', 'CONSUMIDA'] } } }),
    ])
  )
  return pasosDeLaGuia({ intereses: intereses > 0, sigue: sigue > 0, uso: visitas + usados > 0 })
}

/** Cómo se llama la persona: su ficha activa manda; una cuenta sin negocio usa el nombre con que se registró. */
export async function miNombre(user: SessionUser): Promise<string> {
  const { clienteId, dbUserId } = user.metadata
  const ficha = clienteId ? await leer('mi nombre', getClientePerfil(clienteId)) : null
  const cuenta = !ficha && dbUserId ? await leer('mi nombre', conUsuario(dbUserId, (tx) => tx.user.findUnique({ where: { id: dbUserId }, select: { name: true } }))) : null
  return ficha?.nombre.trim() || cuenta?.name.trim() || user.email.split('@')[0]!
}

/** El pedido abierto más reciente, con el estado que se le dice a la persona. */
export async function miPedidoAbierto(user: SessionUser) {
  const pedido = await leer(
    'pedido abierto',
    misClienteIds(user.supabaseId).then((ids) =>
      sinEmpresa('cuenta: mi pedido abierto (todas mis fichas)', (tx) =>
        tx.membegoOrder.findFirst({
          where: { customerId: { in: ids }, status: { in: ['CREATED', 'AWAITING_MERCHANT', 'IN_PROGRESS', 'READY'] } },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          select: { id: true, status: true, company: { select: { name: true } } },
        })
      )
    )
  )
  return pedido ? { id: pedido.id, status: pedido.status, negocio: pedido.company.name } : null
}

/** Las categorías que se pueden elegir, con foto si algún producto publicado la da, y las que la persona ya eligió. */
export async function misIntereses(userId: string) {
  const { categorias, elegidas } = await sinEmpresa('intereses: son de la persona y no de ninguna empresa', async (tx) => {
    const [categorias, filas] = await Promise.all([
      tx.businessCategory.findMany({ where: { active: true }, orderBy: { order: 'asc' }, select: { id: true, name: true, slug: true } }),
      tx.userInteres.findMany({ where: { userId }, select: { categoryId: true } }),
    ])
    return { categorias, elegidas: filas.map((f) => f.categoryId) }
  })
  const fotos = (await leer('fotos de categorías', fotosDeCategorias(categorias.map((c) => c.slug)))) ?? {}
  return { categorias: categorias.map((c) => ({ ...c, foto: fotos[c.slug] ?? null })), elegidas }
}

/** Los reportes de la persona con lo último que se dijo. Las notas internas del equipo nunca salen. */
export async function misReportes(user: SessionUser) {
  const ids = await misClienteIds(user.supabaseId)
  const reportes = await listTicketsCliente(ids)
  if (reportes.length === 0) return []
  const mensajes = await sinEmpresa('ayuda: los mensajes de mis reportes (todas mis fichas)', (tx) =>
    tx.ticketMensaje.findMany({
      where: { ticketId: { in: reportes.map((r) => r.id) }, ticket: { clienteId: { in: ids } }, esNotaInterna: false, autorTipo: { not: 'SISTEMA' } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 200,
      select: { id: true, ticketId: true, autorTipo: true, cuerpo: true },
    })
  )
  return reportes.map((r) => ({
    id: r.id,
    asunto: r.asunto,
    estado: r.estado,
    negocio: r.company.name,
    // Los dos últimos, en el orden en que se escribieron.
    mensajes: mensajes.filter((m) => m.ticketId === r.id).slice(0, 2).reverse().map((m) => ({ id: m.id, cuerpo: m.cuerpo, mio: m.autorTipo === 'CLIENTE' })),
  }))
}

/**
 * En qué negocio se registra un vehículo desde «Mis vehículos»: el de la sesión si tiene categorías; si no, el primero de los suyos
 * que las tenga. Cada negocio le pone su categoría y su tarifa, por eso hace falta uno.
 */
export async function negocioParaMiVehiculo(user: SessionUser) {
  const fichas = await sinEmpresa('vehículo: mis negocios activos con categorías de vehículo', (tx) =>
    tx.cliente.findMany({
      where: { supabaseId: user.supabaseId, company: { isActive: true, tipoVehiculos: { some: { activo: true } } } },
      orderBy: { createdAt: 'asc' },
      select: {
        company: { select: { id: true, name: true, tipoVehiculos: { where: { activo: true }, orderBy: { orden: 'asc' }, select: { id: true, nombre: true } } } },
      },
    })
  )
  const empresas = fichas.map((f) => f.company)
  return empresas.find((e) => e.id === user.metadata.companyId) ?? empresas[0] ?? null
}
