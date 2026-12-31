/**
 * REDISEÑO · «ACTIVIDAD Y DINERO». Reglas puras de Mis visitas, Pagos y comprobantes, Historial y Avisos.
 * Sin base de datos ni React: se prueban en `tests/rediseno-actividad.test.ts`.
 */
import { TZ_PLATAFORMA } from '@/lib/format'
import { fechaCorta } from '@/modules/membresia/pantalla-nueva'
import type { TicketPayload } from '@/modules/transacciones/ticket'
import type { Estado } from './ganado-nucleo'

const DIA_MS = 86_400_000
const ymd = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: TZ_PLATAFORMA })

/** «Hoy», «Ayer» o «27 dic», en hora dominicana. */
export function cuandoFue(d: Date, ahora: Date): string {
  const dias = Math.round((Date.parse(ymd(ahora)) - Date.parse(ymd(d))) / DIA_MS)
  return dias === 0 ? 'Hoy' : dias === 1 ? 'Ayer' : fechaCorta(d, ahora)
}

/** Lo de hoy, con su hora: «Hoy, 9:40 a. m.». */
export function cuandoFueConHora(d: Date, ahora: Date): string {
  const dia = cuandoFue(d, ahora)
  return dia === 'Hoy' ? `Hoy, ${d.toLocaleTimeString('es-DO', { hour: 'numeric', minute: '2-digit', timeZone: TZ_PLATAFORMA })}` : dia
}

// ── Mis visitas ─────────────────────────────────────────────────────────────

export interface VisitaPorDecir {
  readonly status: string
  readonly ancillaryTotal: string
  readonly customerConfirmedAt: Date | null
  readonly disputasAbiertas: number
}

/** El negocio anotó una compra y la persona todavía no ha dicho si es correcta. */
export const visitaPorConfirmar = (v: VisitaPorDecir): boolean => v.status === 'CLOSED' && Number(v.ancillaryTotal) > 0 && !v.customerConfirmedAt && v.disputasAbiertas === 0

export function estadoDeVisita(v: VisitaPorDecir): Estado {
  if (v.status === 'CANCELLED') return { texto: 'Cancelada', tono: 'mal' }
  if (v.disputasAbiertas > 0) return { texto: 'Reportada', tono: 'mal' }
  if (v.customerConfirmedAt) return { texto: 'Confirmada', tono: 'bien' }
  return visitaPorConfirmar(v) ? { texto: 'Por confirmar', tono: 'espera' } : { texto: 'Registrada', tono: 'va' }
}

// ── Pagos y comprobantes ────────────────────────────────────────────────────

export type EstadoDePago = 'APROBADO' | 'EN_REVISION' | 'RECHAZADO'

export const SELLO_DE_PAGO: Record<EstadoDePago, Estado> = {
  APROBADO: { texto: 'Aprobado', tono: 'bien' },
  EN_REVISION: { texto: 'En revisión', tono: 'espera' },
  RECHAZADO: { texto: 'Rechazado', tono: 'mal' },
}

export interface PagoMio {
  /** Único entre todos: es lo que va en la dirección de su detalle. */
  readonly ref: string
  readonly concepto: string
  readonly negocio: { readonly nombre: string; readonly logo: string | null; readonly color: string | null }
  readonly fecha: Date
  /** Ya con su moneda. `null` = no quedó anotado, y no se inventa. */
  readonly monto: string | null
  readonly estado: EstadoDePago
  readonly con: string | null
  readonly recibo: string | null
  /** Por qué se rechazó. */
  readonly motivo: string | null
  /** El documento que se abre: la factura de la venta o el comprobante del pedido. */
  readonly documento: { readonly href: string; readonly tipo: 'factura' | 'comprobante' } | null
  /** Dónde se manda otro comprobante, cuando de verdad se puede. */
  readonly otro: string | null
}

export const porFecha = <T extends { readonly fecha: Date }>(filas: readonly T[]): T[] => [...filas].sort((a, b) => b.fecha.getTime() - a.fecha.getTime())

/**
 * Un rechazo queda en dos sitios: en la bitácora y en la membresía, mientras siga rechazada. Es un solo pago: se enseña el de la
 * membresía, que es el que se puede corregir, y se quita el más nuevo de la bitácora. Los rechazos de antes se quedan.
 */
export function sinRechazoRepetido<T extends { readonly membresiaId: string | null; readonly estado: EstadoDePago; readonly fecha: Date }>(bitacora: readonly T[], rechazadas: ReadonlySet<string>): T[] {
  const quitar = new Set<T>()
  for (const id of rechazadas) {
    const [ultimo] = porFecha(bitacora.filter((p) => p.membresiaId === id && p.estado === 'RECHAZADO'))
    if (ultimo) quitar.add(ultimo)
  }
  return bitacora.filter((p) => !quitar.has(p))
}

/** La fila abre su detalle; el pago de un pedido va directo a su comprobante, como en la demo. */
export const destinoDelPago = (p: Pick<PagoMio, 'ref' | 'documento'>): string => (p.documento?.tipo === 'comprobante' ? p.documento.href : `/cliente/pagos/${p.ref}`)

/** El enlace que la persona copia para mandar su comprobante. Con los 20 minutos del de la app llegaría muerto. */
export const DIAS_DEL_ENLACE_COMPARTIDO = 30

export interface LineaDeFactura {
  readonly descripcion: string
  readonly cantidad: number
  readonly importe: number
}

/** Los números de la factura, con la misma cuenta de la hoja que se imprime (`FacturaSheet`): en pantalla y en papel dicen lo mismo. */
export function cuentaDeFactura(ticket: Pick<TicketPayload, 'lineas' | 'transaccion'>): { lineas: LineaDeFactura[]; subtotal: number; descuentos: number; total: number } {
  const t = ticket.transaccion
  const total = Number(t.total ?? 0)
  const lineas = ticket.lineas.length > 0 ? ticket.lineas : [{ descripcion: t.servicio ?? t.promocion ?? t.plan ?? 'Servicio', cantidad: 1, precioUnitario: total, descuento: 0, total }]
  const suma = (de: (l: (typeof lineas)[number]) => number) => lineas.reduce((a, l) => a + de(l), 0)
  return {
    lineas: lineas.map((l) => ({ descripcion: l.descripcion, cantidad: l.cantidad, importe: l.precioUnitario * l.cantidad })),
    subtotal: suma((l) => l.precioUnitario * l.cantidad),
    descuentos: suma((l) => l.descuento),
    total: suma((l) => l.total),
  }
}

// ── Historial ───────────────────────────────────────────────────────────────

export interface Suceso {
  readonly id: string
  readonly fecha: Date
  readonly texto: string
  /** Lo que costó, si costó algo. */
  readonly monto: string | null
  readonly foto: string | null
}

export const SUCESOS_POR_PAGINA = 30

/** Cuántos se enseñan: 30, y 30 más cada vez que se pide. */
export function topeDeSucesos(pedido: string | undefined): number {
  const n = Number(pedido)
  return Number.isInteger(n) && n > SUCESOS_POR_PAGINA ? Math.min(n, 600) : SUCESOS_POR_PAGINA
}

export const lineaDelSuceso = (s: Pick<Suceso, 'fecha' | 'monto'>, ahora: Date): string => [cuandoFueConHora(s.fecha, ahora), s.monto].filter(Boolean).join(', ')
