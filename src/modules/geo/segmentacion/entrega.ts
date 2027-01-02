import 'server-only'
import { sinEmpresa } from '@/lib/tenant'
import type { CampanaCanal, Prisma } from '@prisma/client'
import { enviarPushNotificaciones, type NotificacionPush } from '@/modules/notificaciones/push'
import { normalizarRaiz, type Nodo, type SegmentoRaiz } from './arbol'
import { leerArbolTx } from './segmentos'
import { dondeAudiencia } from './audiencia-sql'

/**
 * FAN-OUT DE CAMPAÑA DIRIGIDA (docs/GEOLOCALIZACION.md §28 y §31).
 *
 * Trabajo de la cola: procesa UN lote de clientes elegibles (los mismos que
 * cuenta el AudienceEstimator, incluido el consentimiento), aplica los
 * controles de frecuencia (maxPorDia/maxPorSemana de la campaña), registra la
 * entrega y despacha los canales. Si el lote quedó lleno, se encadena el
 * siguiente. El orden por `id` es estable: sin él, dos lotes encadenados se
 * solapan o se saltan gente (el mismo razonamiento que `notificarLote`).
 *
 * IDEMPOTENTE POR ACTIVACIÓN. `activacion` es la instantánea de audiencia que
 * se tomó al activar: lo ya entregado desde entonces no se repite aunque la
 * cola entregue el mismo lote dos veces, y volver a activar la campaña otro
 * día sí vuelve a avisar. Lo que sale de la casa (correo, push, siguiente
 * lote) se hace DESPUÉS de guardar: dentro de la transacción, un fallo al
 * final deshacía el registro de correos que ya habían salido.
 */

export const TAMANO_LOTE_CAMPANA = 1000

/** Por qué alguien de la audiencia no recibió un canal. */
export const MOTIVOS_DE_ENTREGA = {
  SIN_CUENTA: 'Todavía no tiene cuenta en la app',
  SIN_CORREO: 'No tiene correo',
  CORREO_SIN_CONFIGURAR: 'El correo de la plataforma no está configurado',
  ERROR_AL_ENVIAR: 'No se pudo enviar',
} as const
type Motivo = keyof typeof MOTIVOS_DE_ENTREGA

export interface ResultadoLote {
  procesados: number
  excludos: number
  continua: boolean
}

const NADA: ResultadoLote = { procesados: 0, excludos: 0, continua: false }

export async function procesarLoteCampana(campanaId: string, desde: number, activacion?: string): Promise<ResultadoLote> {
  const lote = await sinEmpresa('campaña dirigida: fan-out por lotes (cross-tenant)', async (tx) => {
    // El candado hace cola a dos entregas del mismo lote: la segunda ya ve lo que guardó la primera.
    await tx.$queryRaw`SELECT id FROM campanas_dirigidas WHERE id = ${campanaId} FOR UPDATE`
    const campana = await tx.campanaDirigida.findUnique({
      where: { id: campanaId },
      include: { company: { select: { slug: true } }, snapshots: { ...(activacion ? { where: { id: activacion } } : {}), orderBy: { calculadaAt: 'desc' }, take: 1 } },
    })
    const inicio = campana?.snapshots[0]
    if (!campana || campana.estado !== 'ACTIVA' || !inicio) return null

    const nodo = await nodoDeCampana(tx, campana)
    const donde = await dondeAudiencia(tx, campana.companyId, nodo)
    const personas = await tx.$queryRaw<{ id: string; supabaseId: string; email: string | null }[]>`
      SELECT c.id, c."supabaseId", c.email
      FROM clientes c
      WHERE ${donde}
      ORDER BY c.id ASC
      LIMIT ${TAMANO_LOTE_CAMPANA} OFFSET ${desde}`
    if (personas.length === 0) return null

    const ids = personas.map((c) => c.id)
    const [users, hechas, limites] = await Promise.all([
      // ids de usuario para el canal in-app (un cliente puede ser varias empresas).
      tx.user.findMany({ where: { supabaseId: { in: personas.map((c) => c.supabaseId) } }, select: { id: true, supabaseId: true } }),
      tx.campanaEntrega.findMany({ where: { campanaId, clienteId: { in: ids }, createdAt: { gte: inicio.calculadaAt } }, select: { clienteId: true, canal: true } }),
      limitesPorCliente(tx, campanaId, ids, inicio.calculadaAt),
    ])
    const usuarioDe = new Map(users.map((u) => [u.supabaseId, u.id]))
    const yaHecha = new Set(hechas.map((e) => `${e.clienteId}|${e.canal}`))

    const ahora = new Date()
    let procesados = 0
    let excludos = 0
    const avisos: Prisma.NotificacionCreateManyInput[] = []
    const entregas: Prisma.CampanaEntregaCreateManyInput[] = []
    const anotar = (clienteId: string, canal: CampanaCanal, estado: string, motivo?: Motivo) =>
      entregas.push({ campanaId, clienteId, canal, estado, motivoExclusion: motivo ?? null, enviadaAt: estado === 'ENVIADA' ? ahora : null, createdAt: ahora })

    for (const cliente of personas) {
      const limite = limites.get(cliente.id)
      if (limite && (limite.dia >= (campana.maxPorDia ?? 1) || limite.semana >= (campana.maxPorSemana ?? 2))) {
        excludos++
        continue
      }
      for (const canal of campana.canales) {
        if (yaHecha.has(`${cliente.id}|${canal}`)) continue
        if (canal === 'IN_APP') {
          const userId = usuarioDe.get(cliente.supabaseId)
          if (!userId) {
            anotar(cliente.id, canal, 'EXCLUIDA', 'SIN_CUENTA')
            continue
          }
          avisos.push({
            userId,
            tipo: 'PROMOCION_NUEVA',
            titulo: campana.nombre,
            mensaje: campana.mensaje.slice(0, 280),
            href: `/cliente/empresas/${campana.company.slug}`,
            dedupeKey: `campana:${campanaId}:${inicio.id}`,
          })
          anotar(cliente.id, canal, 'ENVIADA')
        } else if (canal === 'EMAIL') {
          // Sale pendiente: «enviada» se escribe cuando el correo está de verdad en la cola.
          if (!cliente.email) anotar(cliente.id, canal, 'EXCLUIDA', 'SIN_CORREO')
          else if (!process.env.RESEND_API_KEY) anotar(cliente.id, canal, 'FALLIDA', 'CORREO_SIN_CONFIGURAR')
          else anotar(cliente.id, canal, 'PENDIENTE')
        }
      }
      procesados++
    }

    const push: NotificacionPush[] =
      avisos.length > 0
        ? await tx.notificacion.createManyAndReturn({ data: avisos, skipDuplicates: true, select: { id: true, userId: true, titulo: true, mensaje: true, href: true } })
        : []
    if (entregas.length > 0) await tx.campanaEntrega.createMany({ data: entregas })

    // Los pendientes de ESTA activación, también los de un intento anterior que se cortó a mitad.
    const correos = await tx.campanaEntrega.findMany({
      where: { campanaId, clienteId: { in: ids }, canal: 'EMAIL', estado: 'PENDIENTE', createdAt: { gte: inicio.calculadaAt } },
      select: { id: true, clienteId: true },
    })
    return { campana, activacion: inicio.id, personas, push, correos, procesados, excludos }
  })
  if (!lote) return NADA

  const { campana } = lote
  const { encolar } = await import('@/modules/jobs/cola')
  await enviarPushNotificaciones(lote.push).catch((e) => console.error('[campana-dirigida] push', campanaId, e))

  const correoDe = new Map(lote.personas.map((p) => [p.id, p.email]))
  for (const entrega of lote.correos) {
    const salio = await encolar({ tipo: 'email', to: correoDe.get(entrega.clienteId)!, subject: campana.nombre, text: campana.mensaje, companyId: campana.companyId }).then(
      () => true,
      (e) => {
        console.error('[campana-dirigida] correo', campanaId, e)
        return false
      }
    )
    await sinEmpresa('campaña dirigida: resultado de un correo', (tx) =>
      tx.campanaEntrega.update({ where: { id: entrega.id }, data: salio ? { estado: 'ENVIADA', enviadaAt: new Date() } : { estado: 'FALLIDA', motivoExclusion: 'ERROR_AL_ENVIAR' } })
    )
  }

  const continua = lote.personas.length === TAMANO_LOTE_CAMPANA
  if (continua) await encolar({ tipo: 'campana-dirigida', companyId: campana.companyId, campanaId, desde: desde + TAMANO_LOTE_CAMPANA, activacion: lote.activacion })
  return { procesados: lote.procesados, excludos: lote.excludos, continua }
}

/** AST de la audiencia de la campaña (segmento guardado o radio de sucursal). */
async function nodoDeCampana(
  tx: Prisma.TransactionClient,
  campana: {
    segmentId: string | null
    sucursalId: string | null
    radioKm: number | null
  }
): Promise<Nodo> {
  if (campana.segmentId) {
    return leerArbolTx(tx, campana.segmentId)
  }
  if (campana.sucursalId && campana.radioKm) {
    const raiz: SegmentoRaiz = {
      operador: 'AND',
      condiciones: [
        {
          campo: 'cliente.distanciaSucursalKm',
          operador: 'lte',
          valor: { sucursalId: campana.sucursalId, km: campana.radioKm },
        },
      ],
      grupos: [],
    }
    return normalizarRaiz(raiz)
  }
  throw new Error('La campaña no tiene audiencia definida.')
}

/**
 * Cuántas veces le llegó ya esta campaña a cada persona, en el último día y en la última semana. Cuenta VECES, no canales: el
 * aviso y el correo de una misma activación se guardan con la misma hora y son una. Lo de la activación en curso no cuenta: si el lote se repite, «ya le
 * llegó hoy» dejaría sin correo a quien solo había recibido el aviso.
 */
async function limitesPorCliente(tx: Prisma.TransactionClient, campanaId: string, ids: string[], inicio: Date): Promise<Map<string, { dia: number; semana: number }>> {
  const hace = (dias: number) => new Date(Date.now() - dias * 24 * 60 * 60 * 1000)
  const filas = await tx.$queryRaw<{ clienteId: string; dia: number; semana: number }[]>`
    SELECT "clienteId", COUNT(DISTINCT "createdAt") FILTER (WHERE "createdAt" >= ${hace(1)})::int AS dia, COUNT(DISTINCT "createdAt")::int AS semana
    FROM campana_entregas
    WHERE "campanaId" = ${campanaId} AND estado = 'ENVIADA' AND "createdAt" >= ${hace(7)} AND "createdAt" < ${inicio} AND "clienteId" = ANY(${ids})
    GROUP BY "clienteId"`
  return new Map(filas.map((f) => [f.clienteId, { dia: f.dia, semana: f.semana }]))
}
