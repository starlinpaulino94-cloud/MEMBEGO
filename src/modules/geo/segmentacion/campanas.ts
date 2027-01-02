import 'server-only'
import { conEmpresa, sinEmpresa } from '@/lib/tenant'
import type { CampanaCanal, CampanaDirigida, CampanaDirigidaEstado, Prisma } from '@prisma/client'
import { normalizarRaiz, type Nodo, type SegmentoRaiz } from './arbol'
import { estimarNodo, UMBRAL_MINIMO_AUDIENCIA, type Estimacion } from './estimador'
import { SegmentoServicio } from './segmentos'
import { RADIO_MAX_KM, RADIO_MIN_KM } from './campos'

/**
 * CampanaDirigidaService (docs/GEOLOCALIZACION.md §14 Fase 5 y §25-28).
 *
 * Campaña a una audiencia dirigida (segmento guardado o radio alrededor de una
 * sucursal). Es un modelo NUEVO a propósito (§3.6): no reescribe
 * MarketingCampaign (el banner "vivo en el home") ni CampanaGlobal.
 *
 * Flujo: crear (BORRADOR) → programar (PROGRAMADA, snapshot de audiencia) →
 * activar (ACTIVA + fan-out por cola). El guardrail de audiencia mínima
 * bloquea programar/activar cuando la estimación queda bajo el umbral (§32).
 */

export const CANALES_SOPORTADOS: CampanaCanal[] = ['IN_APP', 'EMAIL']

export interface CampanaInput {
  nombre: string
  mensaje: string
  canales: CampanaCanal[]
  programadaEn?: Date | null
  maxPorDia?: number | null
  maxPorSemana?: number | null
  prioridad?: number
  segmentoId?: string | null
  sucursalId?: string | null
  radioKm?: number | null
}

const LIMITE_NOMBRE = 120
const LIMITE_MENSAJE = 600

function validarInput(input: CampanaInput): Required<
  Pick<CampanaInput, 'nombre' | 'mensaje' | 'maxPorDia' | 'maxPorSemana' | 'prioridad'>
> {
  const nombre = input.nombre.trim().slice(0, LIMITE_NOMBRE)
  if (!nombre) throw new Error('El nombre de la campaña es obligatorio.')
  const mensaje = input.mensaje.trim().slice(0, LIMITE_MENSAJE)
  if (!mensaje) throw new Error('El mensaje de la campaña es obligatorio.')

  if (!input.canales || input.canales.length === 0) {
    throw new Error('Elige al menos un canal (in-app o email).')
  }
  for (const canal of input.canales) {
    if (!CANALES_SOPORTADOS.includes(canal)) {
      throw new Error(`Canal no soportado en esta versión: ${canal}.`)
    }
  }

  const tieneSegmento = Boolean(input.segmentoId)
  const tieneRadio = Boolean(input.sucursalId && input.radioKm)
  if (tieneSegmento && tieneRadio) {
    throw new Error('Elige un segmento O un radio alrededor de una sucursal, no ambos.')
  }
  if (!tieneSegmento && !tieneRadio) {
    throw new Error('La campaña necesita un segmento o un radio de sucursal.')
  }
  if (tieneRadio) {
    const km = Number(input.radioKm)
    if (!Number.isInteger(km) || km < RADIO_MIN_KM || km > RADIO_MAX_KM) {
      throw new Error(`El radio debe estar entre ${RADIO_MIN_KM} y ${RADIO_MAX_KM} km.`)
    }
  }

  const maxPorDia = input.maxPorDia ?? 1
  const maxPorSemana = input.maxPorSemana ?? 2
  if (maxPorDia < 1 || maxPorSemana < 1 || maxPorSemana < maxPorDia) {
    throw new Error('Frecuencia inválida: al menos 1 por día, 1 por semana y semana ≥ día.')
  }
  const prioridad = Math.min(10, Math.max(0, input.prioridad ?? 0))

  return { nombre, mensaje, maxPorDia, maxPorSemana, prioridad }
}

/** Construye el AST de la audiencia de la campaña (segmento o radio). */
async function arbolDeCampana(
  companyId: string,
  input: CampanaInput
): Promise<Nodo> {
  if (input.segmentoId) {
    const nodo = await SegmentoServicio.arbol(companyId, input.segmentoId)
    if (!nodo) throw new Error('El segmento elegido no existe o no pertenece a esta empresa.')
    return nodo
  }
  if (input.sucursalId && input.radioKm) {
    const raiz: SegmentoRaiz = {
      operador: 'AND',
      condiciones: [
        {
          campo: 'cliente.distanciaSucursalKm',
          operador: 'lte',
          valor: { sucursalId: input.sucursalId, km: Number(input.radioKm) },
        },
      ],
      grupos: [],
    }
    return normalizarRaiz(raiz)
  }
  throw new Error('La campaña necesita un segmento o un radio de sucursal.')
}

async function crearSnapshot(
  tx: Prisma.TransactionClient,
  campanaId: string,
  est: Estimacion
): Promise<string> {
  const { id } = await tx.campanaAudienciaSnapshot.create({
    select: { id: true },
    data: {
      campanaId,
      totalElegibles: est.totalElegibles,
      totalExcluidos: est.sinConsentimiento,
      sinConsentimiento: est.sinConsentimiento,
      porCiudad: est.porCiudad as Prisma.InputJsonValue,
      porSector: est.porSector as Prisma.InputJsonValue,
      advertencias: est.advertencias as Prisma.InputJsonValue,
    },
  })
  return id
}

export const CampanaDirigidaService = {
  async crear(
    companyId: string,
    createdById: string,
    input: CampanaInput
  ): Promise<string> {
    const v = validarInput(input)
    await arbolDeCampana(companyId, input)
    return conEmpresa(companyId, async (tx) => {
      const campana = await tx.campanaDirigida.create({
        data: {
          companyId,
          nombre: v.nombre,
          mensaje: v.mensaje,
          canales: input.canales,
          programadaEn: input.programadaEn ?? null,
          maxPorDia: v.maxPorDia,
          maxPorSemana: v.maxPorSemana,
          prioridad: v.prioridad,
          segmentId: input.segmentoId ?? null,
          sucursalId: input.sucursalId ?? null,
          radioKm: input.sucursalId ? Number(input.radioKm) : null,
          estado: 'BORRADOR',
        },
      })
      void createdById
      return campana.id
    })
  },

  async actualizar(
    companyId: string,
    campanaId: string,
    input: CampanaInput
  ): Promise<void> {
    const v = validarInput(input)
    await arbolDeCampana(companyId, input)
    await conEmpresa(companyId, async (tx) => {
      const existente = await tx.campanaDirigida.findFirst({
        where: { id: campanaId, companyId },
        select: { estado: true },
      })
      if (!existente) throw new Error('La campaña no existe o no pertenece a esta empresa.')
      if (existente.estado !== 'BORRADOR') {
        throw new Error('Solo se edita una campaña en borrador.')
      }
      await tx.campanaDirigida.update({
        where: { id: campanaId },
        data: {
          nombre: v.nombre,
          mensaje: v.mensaje,
          canales: input.canales,
          programadaEn: input.programadaEn ?? null,
          maxPorDia: v.maxPorDia,
          maxPorSemana: v.maxPorSemana,
          prioridad: v.prioridad,
          segmentId: input.segmentoId ?? null,
          sucursalId: input.sucursalId ?? null,
          radioKm: input.sucursalId ? Number(input.radioKm) : null,
        },
      })
    })
  },

  /** «Estimar audiencia»: vuelve a contar y guarda la cifra como última instantánea. No cambia el estado ni envía nada. */
  async estimar(companyId: string, campanaId: string): Promise<Estimacion> {
    const est = await estimarCampana(companyId, await campanaPropia(companyId, campanaId))
    await conEmpresa(companyId, (tx) => crearSnapshot(tx, campanaId, est))
    return est
  },

  /**
   * Programa la campaña: recalcula la audiencia, la congela en un snapshot y
   * bloquea si queda bajo el umbral mínimo (§32). Sin `programadaEn` se queda
   * con la fecha que ya tenía guardada.
   */
  async programar(
    companyId: string,
    campanaId: string,
    programadaEn?: Date | null
  ): Promise<Estimacion> {
    const campana = await campanaPropia(companyId, campanaId)
    const cuando = programadaEn ?? campana.programadaEn
    if (!cuando) throw new Error('Elige el día y la hora en que debe salir.')
    if (cuando <= new Date()) throw new Error('Esa fecha ya pasó. Elige otra o envíala ahora.')
    return (await cambiarEstado(companyId, campana, 'PROGRAMADA', cuando)).est
  },

  /** Activa la campaña: guardrail + snapshot + fan-out por cola. */
  async activar(companyId: string, campanaId: string): Promise<Estimacion> {
    const { est, activacion } = await cambiarEstado(companyId, await campanaPropia(companyId, campanaId), 'ACTIVA')
    const { encolar } = await import('@/modules/jobs/cola')
    try {
      await encolar({ tipo: 'campana-dirigida', companyId, campanaId, desde: 0, activacion })
    } catch (e) {
      console.error('[campana-dirigida] activar', campanaId, e)
      await cambiar(companyId, campanaId, ['ACTIVA'], 'PAUSADA', '')
      throw new Error('El envío no se pudo completar y la campaña quedó en pausa. Actívala otra vez: a quien ya le llegó hoy no se le repite.')
    }
    return est
  },

  async pausar(companyId: string, campanaId: string): Promise<void> {
    await cambiar(companyId, campanaId, ['ACTIVA', 'PROGRAMADA'], 'PAUSADA', 'Solo se pausa una campaña activa o programada.')
  },

  async finalizar(companyId: string, campanaId: string): Promise<void> {
    await cambiar(companyId, campanaId, ['ACTIVA', 'PAUSADA', 'PROGRAMADA'], 'FINALIZADA', 'Esta campaña no se puede finalizar.')
  },

  async listar(companyId: string): Promise<
    {
      id: string
      nombre: string
      estado: CampanaDirigidaEstado
      canales: CampanaCanal[]
      programadaEn: Date | null
      prioridad: number
      updatedAt: Date
      audiencia: number | null
      entregas: number
    }[]
  > {
    return conEmpresa(companyId, async (tx) => {
      const campanas = await tx.campanaDirigida.findMany({
        where: { companyId },
        orderBy: { updatedAt: 'desc' },
        include: {
          _count: { select: { entregas: true } },
          snapshots: { orderBy: { calculadaAt: 'desc' }, take: 1, select: { totalElegibles: true } },
        },
      })
      return campanas.map((c) => ({
        id: c.id,
        nombre: c.nombre,
        estado: c.estado,
        canales: c.canales,
        programadaEn: c.programadaEn,
        prioridad: c.prioridad,
        updatedAt: c.updatedAt,
        audiencia: c.snapshots[0]?.totalElegibles ?? null,
        entregas: c._count.entregas,
      }))
    })
  },

  async obtener(
    companyId: string,
    campanaId: string
  ): Promise<
    | (Prisma.CampanaDirigidaGetPayload<{
        include: {
          segment: { select: { id: true; name: true } }
          sucursal: { select: { id: true; nombre: true } }
        }
      }> & {
        snapshots: { totalElegibles: number; sinConsentimiento: number; calculadaAt: Date; advertencias: Prisma.JsonValue }[]
        entregasPorEstado: { estado: string; n: number }[]
      })
    | null
  > {
    return conEmpresa(companyId, async (tx) => {
      const campana = await tx.campanaDirigida.findFirst({
        where: { id: campanaId, companyId },
        include: {
          segment: { select: { id: true, name: true } },
          sucursal: { select: { id: true, nombre: true } },
          snapshots: { orderBy: { calculadaAt: 'desc' }, take: 1 },
        },
      })
      if (!campana) return null
      const porEstado = await tx.campanaEntrega.groupBy({
        by: ['estado'],
        where: { campanaId },
        _count: { _all: true },
      })
      return {
        ...campana,
        snapshots: campana.snapshots.map((s) => ({
          totalElegibles: s.totalElegibles,
          sinConsentimiento: s.sinConsentimiento,
          calculadaAt: s.calculadaAt,
          advertencias: s.advertencias,
        })),
        entregasPorEstado: porEstado.map((g) => ({ estado: g.estado, n: g._count._all })),
      }
    })
  },
}

/** Una programada que nadie pudo enviar a tiempo no sale semanas después sin avisar: pasado este margen espera a que la activen a mano. */
const DIAS_DE_MARGEN = 2

/** Activa campañas programadas cuya fecha ya llegó, desde el cron de campañas (cada media hora) y el diario. */
export async function activarCampanasProgramadas(): Promise<{
  activadas: number
  bloqueadas: number
}> {
  const ahora = new Date()
  const pendientes = await sinEmpresa('cron: campañas dirigidas programadas', (tx) =>
    tx.campanaDirigida.findMany({
      where: { estado: 'PROGRAMADA', programadaEn: { lte: ahora, gte: new Date(ahora.getTime() - DIAS_DE_MARGEN * 24 * 60 * 60 * 1000) } },
      select: { id: true, companyId: true },
      orderBy: [{ prioridad: 'desc' }, { id: 'asc' }],
    })
  )

  let activadas = 0
  let bloqueadas = 0
  for (const campana of pendientes) {
    try {
      await CampanaDirigidaService.activar(campana.companyId, campana.id)
      activadas++
    } catch (error) {
      // Una audiencia bajo el umbral queda PROGRAMADA para revisión manual.
      bloqueadas++
      console.error('[cron-campanas-dirigidas]', campana.id, error)
    }
  }
  return { activadas, bloqueadas }
}

/** Desde qué estados se puede pasar a cada uno: los mismos que ofrecen los botones. */
const DESDE = { PROGRAMADA: ['BORRADOR', 'PROGRAMADA'], ACTIVA: ['BORRADOR', 'PROGRAMADA', 'PAUSADA'] } satisfies Record<string, CampanaDirigidaEstado[]>

async function campanaPropia(companyId: string, campanaId: string): Promise<CampanaDirigida> {
  const campana = await conEmpresa(companyId, (tx) => tx.campanaDirigida.findFirst({ where: { id: campanaId, companyId } }))
  if (!campana) throw new Error('La campaña no existe o no pertenece a esta empresa.')
  return campana
}

async function estimarCampana(companyId: string, campana: CampanaDirigida): Promise<Estimacion> {
  const nodo = await arbolDeCampana(companyId, { segmentoId: campana.segmentId, sucursalId: campana.sucursalId, radioKm: campana.radioKm, nombre: '', mensaje: '', canales: [] })
  return estimarNodo(companyId, nodo)
}

/** Cambia el estado solo si la campaña sigue en uno de los de partida: dos pulsaciones a la vez no la envían dos veces. */
async function cambiar(companyId: string, campanaId: string, desde: CampanaDirigidaEstado[], estado: CampanaDirigidaEstado, error: string): Promise<void> {
  const { count } = await conEmpresa(companyId, (tx) => tx.campanaDirigida.updateMany({ where: { id: campanaId, companyId, estado: { in: desde } }, data: { estado } }))
  if (count === 0 && error) throw new Error(error)
}

async function cambiarEstado(companyId: string, campana: CampanaDirigida, estado: 'PROGRAMADA' | 'ACTIVA', programadaEn?: Date): Promise<{ est: Estimacion; activacion: string }> {
  const est = await estimarCampana(companyId, campana)
  if (est.bajoUmbral) {
    throw new Error(`La audiencia (${est.totalElegibles}) está por debajo del mínimo de ${UMBRAL_MINIMO_AUDIENCIA} personas. Elige un grupo más grande.`)
  }
  const activacion = await conEmpresa(companyId, async (tx) => {
    const { count } = await tx.campanaDirigida.updateMany({
      where: { id: campana.id, companyId, estado: { in: DESDE[estado] } },
      data: { estado, ...(programadaEn ? { programadaEn } : {}) },
    })
    if (count === 0) throw new Error(estado === 'ACTIVA' ? 'Esta campaña ya está activa o terminada.' : 'Solo se programa una campaña en borrador o ya programada.')
    return crearSnapshot(tx, campana.id, est)
  })
  return { est, activacion }
}
