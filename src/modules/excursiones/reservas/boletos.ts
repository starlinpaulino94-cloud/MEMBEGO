import 'server-only'
import { conEmpresa, sinEmpresa } from '@/lib/tenant'
import { getExcursionesConfig } from '@/modules/excursiones/config'
import type { ReservaParaCambiar } from './cambio-pasajeros'
import { calcularPrecioEfectivo, calcularSaldo, esModificable, ESTADOS_CERRADOS, type EstadoReserva, type ReglaPrecioDinamico } from './nucleo'

/** Los boletos de la persona en todos sus negocios: lo que lee el diseño nuevo. Siempre se busca con SU identidad. */
const misFichas = (supabaseId: string) =>
  sinEmpresa('boletos: mis fichas en todas las empresas', (tx) => tx.cliente.findMany({ where: { supabaseId }, select: { id: true, companyId: true } }))

export interface BoletoDeLista {
  readonly id: string
  readonly estado: string
  readonly fecha: Date
  readonly hora: string | null
  readonly personas: number
  readonly nombre: string
  readonly foto: string | null
}

export async function misBoletos(supabaseId: string): Promise<BoletoDeLista[]> {
  const fichas = await misFichas(supabaseId)
  if (fichas.length === 0) return []
  const reservas = await sinEmpresa('boletos: mis reservas, acotadas a MIS fichas (cruzan empresas)', (tx) =>
    tx.reservaExc.findMany({
      where: { clienteId: { in: fichas.map((f) => f.id) } },
      orderBy: { fecha: 'desc' },
      select: { id: true, estado: true, fecha: true, hora: true, adultos: true, ninos: true, excursionId: true },
    })
  )
  const excursiones = await sinEmpresa('boletos: nombre y foto de mis excursiones', (tx) =>
    tx.excursion.findMany({ where: { id: { in: [...new Set(reservas.map((r) => r.excursionId))] } }, select: { id: true, nombre: true, portadaUrl: true } })
  )
  const porId = new Map(excursiones.map((e) => [e.id, e]))
  const hoy = new Date().toISOString().slice(0, 10)
  const lista = reservas.map((r) => ({ id: r.id, estado: r.estado, fecha: r.fecha, hora: r.hora, personas: r.adultos + r.ninos, nombre: porId.get(r.excursionId)?.nombre ?? 'Excursión', foto: porId.get(r.excursionId)?.portadaUrl ?? null }))
  // Lo que viene, primero y en orden; lo pasado y lo cancelado, después.
  const viene = (b: BoletoDeLista) => b.fecha.toISOString().slice(0, 10) >= hoy && !ESTADOS_CERRADOS.includes(b.estado as EstadoReserva)
  return [...lista.filter(viene).reverse(), ...lista.filter((b) => !viene(b))]
}

export interface BoletoParaCambiar {
  readonly id: string
  readonly companyId: string
  readonly excursionId: string
  readonly estado: string
  readonly moneda: string
  readonly actualizada: Date
  readonly modificable: boolean
  /** Por qué no se puede, si la persona tiene que saberlo. */
  readonly porQueNo: string | null
  readonly reserva: ReservaParaCambiar
}

/** Lo que hace falta para quitar personas de un boleto: lo que reservó, lo que pagó y la política del negocio. */
export async function boletoParaCambiar(supabaseId: string, reservaId: string): Promise<BoletoParaCambiar | null> {
  const fichas = await misFichas(supabaseId)
  const r = await sinEmpresa('boletos: una reserva mía, acotada a MIS fichas', (tx) =>
    tx.reservaExc.findFirst({ where: { id: reservaId, clienteId: { in: fichas.map((f) => f.id) } }, include: { pagos: { select: { monto: true, estado: true } } } })
  )
  if (!r) return null
  const [variante, config] = await Promise.all([
    r.varianteId
      ? conEmpresa(r.companyId, (tx) =>
          tx.excursionVariante.findUnique({ where: { id: r.varianteId! }, select: { precioAdulto: true, precioNino: true, precioResidente: true, precioNinoResidente: true, preciosDinamicos: true } })
        )
      : null,
    getExcursionesConfig(r.companyId),
  ])
  const n = (d: { toString(): string } | null | undefined) => (d === null || d === undefined ? null : Number(d))
  const precio = variante
    ? calcularPrecioEfectivo(r.fecha, r.hora, Number(variante.precioAdulto), n(variante.precioNino), (variante.preciosDinamicos as unknown as ReglaPrecioDinamico[] | null) ?? null, r.esResidente, n(variante.precioResidente), n(variante.precioNinoResidente))
    : { precioAdulto: 1, precioNino: 1 }
  const { modificable: aTiempo, horasRestantes } = esModificable(r.fecha, r.hora, new Date(), config.politica.anticipacionMinimaHoras)
  const abierta = !ESTADOS_CERRADOS.includes(r.estado as EstadoReserva) && !r.checkinAt
  const permite = config.politica.permitirReduccionPasajeros && r.adultos + r.ninos > 1
  return {
    id: r.id,
    companyId: r.companyId,
    excursionId: r.excursionId,
    estado: r.estado,
    moneda: r.moneda,
    actualizada: r.updatedAt,
    modificable: abierta && permite && aTiempo,
    porQueNo: abierta && permite && !aTiempo ? `Los pasajeros se cambian hasta ${config.politica.anticipacionMinimaHoras} horas antes de la salida.` : null,
    reserva: {
      adultos: r.adultos,
      ninos: r.ninos,
      precioAdulto: precio.precioAdulto,
      precioNino: precio.precioNino ?? precio.precioAdulto,
      subtotal: Number(r.subtotal),
      descuento: Number(r.descuento),
      impuestos: Number(r.impuestos),
      total: Number(r.total),
      pagado: calcularSaldo(Number(r.total), r.pagos.map((p) => ({ monto: Number(p.monto), estado: p.estado }))).pagado,
      politica: config.politica,
      horasRestantes,
    },
  }
}
