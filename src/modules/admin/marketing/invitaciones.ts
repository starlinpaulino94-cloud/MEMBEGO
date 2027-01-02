import 'server-only'
import { conEmpresa } from '@/lib/tenant'

export type PremioDeInvitacion = { tipo?: string; valor?: string; descripcion?: string; vigenciaDias?: number; promocionId?: string }

/** El programa entero del negocio: los hechos de todas sus campañas, quién participa y cuántos premios ha dado cada una. */
export const getResumenDeInvitaciones = (companyId: string) =>
  conEmpresa(companyId, async (tx) => {
    const [campanas, hechos, participantes, metas, premios] = await Promise.all([
      tx.campanaInvitacion.findMany({ where: { companyId }, orderBy: [{ estado: 'asc' }, { orden: 'asc' }, { createdAt: 'desc' }], select: { id: true, nombre: true, titulo: true, imagenUrl: true, bannerUrl: true, estado: true, metaRegistros: true, beneficioInvitante: true } }),
      tx.invitacionEvento.groupBy({ by: ['tipo'], where: { companyId }, _count: { _all: true } }),
      tx.invitacionProgreso.count({ where: { companyId } }),
      tx.invitacionProgreso.count({ where: { companyId, metaAlcanzada: true } }),
      tx.invitacionProgreso.groupBy({ by: ['campanaId'], where: { companyId, premioReclamado: true }, _count: { _all: true } }),
    ])
    const dados = new Map(premios.map((p) => [p.campanaId, p._count._all]))
    return {
      campanas: campanas.map((c) => ({ ...c, premio: (c.beneficioInvitante as PremioDeInvitacion | null)?.descripcion ?? null, premios: dados.get(c.id) ?? 0 })),
      hechos: Object.fromEntries(hechos.map((h) => [h.tipo, h._count._all])) as Record<string, number>,
      participantes,
      metas,
    }
  })

/** Una campaña, SOLO si es de esta empresa: su embudo, sus premios y quién más la comparte. */
export const getInvitacion = (companyId: string, id: string) =>
  conEmpresa(companyId, async (tx) => {
    const campana = await tx.campanaInvitacion.findFirst({ where: { id, companyId } })
    if (!campana) return null
    const [hechos, participantes, metas, premios, comparten] = await Promise.all([
      tx.invitacionEvento.groupBy({ by: ['tipo'], where: { campanaId: id, companyId }, _count: { _all: true } }),
      tx.invitacionProgreso.count({ where: { campanaId: id, companyId } }),
      tx.invitacionProgreso.count({ where: { campanaId: id, companyId, metaAlcanzada: true } }),
      tx.invitacionProgreso.count({ where: { campanaId: id, companyId, premioReclamado: true } }),
      tx.invitacionEvento.groupBy({ by: ['clienteId'], where: { campanaId: id, companyId, tipo: 'COMPARTIDA', clienteId: { not: null } }, _count: { _all: true }, orderBy: { _count: { clienteId: 'desc' } }, take: 10 }),
    ])
    const ids = comparten.flatMap((c) => (c.clienteId ? [c.clienteId] : []))
    const [clientes, registros, membresias] = ids.length
      ? await Promise.all([
          tx.cliente.findMany({ where: { id: { in: ids }, companyId }, select: { id: true, nombre: true } }),
          tx.invitacionProgreso.findMany({ where: { campanaId: id, companyId, clienteId: { in: ids } }, select: { clienteId: true, registrosCompletados: true } }),
          tx.invitacionEvento.groupBy({ by: ['clienteId'], where: { campanaId: id, companyId, tipo: 'MEMBRESIA_ADQUIRIDA', clienteId: { in: ids } }, _count: { _all: true } }),
        ])
      : [[], [], []]
    return {
      campana,
      hechos: Object.fromEntries(hechos.map((h) => [h.tipo, h._count._all])) as Record<string, number>,
      participantes,
      metas,
      premios,
      comparten: comparten.map((c) => ({
        id: c.clienteId!,
        nombre: clientes.find((x) => x.id === c.clienteId)?.nombre ?? 'Cliente',
        compartidas: c._count._all,
        registros: registros.find((x) => x.clienteId === c.clienteId)?.registrosCompletados ?? 0,
        compraron: membresias.find((x) => x.clienteId === c.clienteId)?._count._all ?? 0,
      })),
    }
  })
export type Invitacion = NonNullable<Awaited<ReturnType<typeof getInvitacion>>>

/** Las promociones que se pueden dar de premio: las activas, y las que ya tiene puestas aunque estén en pausa. */
export const getPromocionesParaPremio = (companyId: string, puestas: readonly (string | null | undefined)[] = []) =>
  conEmpresa(companyId, (tx) =>
    tx.promocion.findMany({ where: { companyId, OR: [{ activo: true, archivada: false }, { id: { in: puestas.filter((x): x is string => !!x) } }] }, select: { id: true, titulo: true }, orderBy: { titulo: 'asc' } })
  )
