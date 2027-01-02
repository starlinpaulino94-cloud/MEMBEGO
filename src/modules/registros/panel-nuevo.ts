import type { Prisma } from '@prisma/client'
import { dia, texto, type Parametros } from '@/modules/admin/diario/nucleo'
import { ESTADO_LABEL, METODO_LABEL, TIPO_LABEL, type RegistroFiltro, type RegistroItem } from './queries'

/**
 * «MOVIMIENTOS» Y «COMPROBANTES» DEL DISEÑO NUEVO (docs/rediseno · fase 6, entrega 2). Las dos leen el mismo registro de siempre:
 * aquí solo viven los filtros que salen de la dirección, los botones de encima de la lista y lo que dice cada sello.
 */

type Grupo = { clave: string; texto: string; donde?: Prisma.TransactionWhereInput }
export interface FiltrosDeRegistros extends RegistroFiltro {
  grupo: string
}

/** Un valor que no existe en su lista se ignora: la dirección la puede escribir cualquiera. */
const deLista = (valor: string, lista: Record<string, string>) => (Object.hasOwn(lista, valor) ? valor : undefined)

const ANULADAS: Prisma.TransactionWhereInput = { estado: { in: ['CANCELLED', 'REVERTED'] } }

export const GRUPOS_DE_MOVIMIENTOS: readonly Grupo[] = [
  { clave: '', texto: 'Todo' },
  { clave: 'usado', texto: 'Usado', donde: { estado: 'APPLIED', tipo: { notIn: ['SALE', 'PURCHASE'] } } },
  { clave: 'pagado', texto: 'Pagado', donde: { estado: 'APPLIED', tipo: { in: ['SALE', 'PURCHASE'] } } },
  { clave: 'cancelado', texto: 'Cancelado', donde: ANULADAS },
]

export function leerFiltrosDeMovimientos(sp: Parametros): FiltrosDeRegistros {
  const grupo = GRUPOS_DE_MOVIMIENTOS.find((g) => g.clave === texto(sp.grupo)) ?? GRUPOS_DE_MOVIMIENTOS[0]!
  return {
    q: texto(sp.q) || undefined,
    tipo: deLista(texto(sp.tipo), TIPO_LABEL),
    estado: deLista(texto(sp.estado), ESTADO_LABEL),
    metodo: deLista(texto(sp.metodo), METODO_LABEL),
    desde: dia(sp.desde),
    hasta: dia(sp.hasta),
    grupo: grupo.clave,
    ademas: grupo.donde,
  }
}

// ── Comprobantes ────────────────────────────────────────────────────────────

/** Lo que el negocio imprime: las ventas, y las entregas sin cobro. */
export const TIPOS_DE_COMPROBANTE = {
  SALE: 'Venta',
  MEMBERSHIP_REDEMPTION: 'Uso de membresía',
  PROMOTION_USE: 'Promoción',
  BENEFIT_USE: 'Beneficio',
  REWARD_REDEMPTION: 'Premio',
  COUPON_USE: 'Cupón',
  POINTS_SPEND: 'Canje de puntos',
  REFERRAL: 'Referido',
} as const satisfies Partial<Record<keyof typeof TIPO_LABEL, string>>
type TipoDeComprobante = keyof typeof TIPOS_DE_COMPROBANTE
const CON_COMPROBANTE = Object.keys(TIPOS_DE_COMPROBANTE) as TipoDeComprobante[]

/** Gratis es lo que se entregó sin cobrar; «Pagada», lo que sí entró. */
const SIN_COBRO: Prisma.TransactionWhereInput = { tipo: { not: 'SALE' }, OR: [{ monto: null }, { monto: { lte: 0 } }] }
const CON_TARJETA: Prisma.TransactionWhereInput = { tipo: 'SALE', metodoCobro: 'TARJETA' }

export const ESTADOS_DE_COMPROBANTE: readonly (Grupo & { donde: Prisma.TransactionWhereInput })[] = [
  { clave: 'pagada', texto: 'Pagada', donde: { estado: 'APPLIED', NOT: SIN_COBRO } },
  { clave: 'gratis', texto: 'Gratis', donde: { estado: 'APPLIED', ...SIN_COBRO } },
  { clave: 'revertida', texto: 'Revertida', donde: { estado: 'REVERTED' } },
  { clave: 'cancelada', texto: 'Cancelada', donde: { estado: 'CANCELLED' } },
]

/** Las claves son las de la pantalla de hoy (`?ver=ventas`), para que un enlace guardado siga abriendo lo mismo. */
export const GRUPOS_DE_COMPROBANTES: readonly Grupo[] = [
  { clave: '', texto: 'Todo' },
  { clave: 'ventas', texto: 'Ventas', donde: { tipo: 'SALE' } },
  { clave: 'entregas', texto: 'Gratis o canjes', donde: { tipo: { not: 'SALE' } } },
  { clave: 'tarjeta', texto: 'Con tarjeta', donde: CON_TARJETA },
]

export const SOLO_COMPROBANTES: Prisma.TransactionWhereInput = { tipo: { in: CON_COMPROBANTE } }
export const COBRADAS_CON_TARJETA: Prisma.TransactionWhereInput = CON_TARJETA

export function leerFiltrosDeComprobantes(sp: Parametros): FiltrosDeRegistros & { situacion?: string } {
  const elegido = texto(sp.grupo) || texto(sp.ver)
  const grupo = GRUPOS_DE_COMPROBANTES.find((g) => g.clave === elegido) ?? GRUPOS_DE_COMPROBANTES[0]!
  const estado = ESTADOS_DE_COMPROBANTE.find((e) => e.clave === texto(sp.estado))
  return {
    q: texto(sp.q) || undefined,
    tipo: deLista(texto(sp.tipo), TIPOS_DE_COMPROBANTE),
    desde: dia(sp.desde),
    hasta: dia(sp.hasta),
    grupo: grupo.clave,
    situacion: estado?.clave,
    ademas: { AND: [SOLO_COMPROBANTES, grupo.donde ?? {}, estado?.donde ?? {}] },
  }
}

// ── Lo que dice cada fila ───────────────────────────────────────────────────

type Sello = { texto: string; tono: 'success' | 'warning' | 'destructive' | 'secondary' }
const esVenta = (r: Pick<RegistroItem, 'tipo'>) => r.tipo === 'SALE' || r.tipo === 'PURCHASE'
const seCobro = (r: Pick<RegistroItem, 'monto'>) => r.monto != null && r.monto > 0

export function selloDeMovimiento(r: Pick<RegistroItem, 'tipo' | 'estado' | 'estadoLabel'>): Sello {
  if (r.estado === 'APPLIED') return { texto: esVenta(r) ? 'Pagado' : 'Usado', tono: 'success' }
  if (r.estado === 'CANCELLED' || r.estado === 'ERROR') return { texto: r.estado === 'ERROR' ? 'Error' : 'Cancelado', tono: 'destructive' }
  if (r.estado === 'REVERTED') return { texto: 'Revertido', tono: 'warning' }
  return { texto: r.estadoLabel, tono: 'secondary' }
}

export function selloDeComprobante(r: Pick<RegistroItem, 'tipo' | 'estado' | 'estadoLabel' | 'monto'>): Sello {
  if (r.estado === 'APPLIED') return { texto: r.tipo === 'SALE' || seCobro(r) ? 'Pagada' : 'Gratis', tono: 'success' }
  if (r.estado === 'CANCELLED') return { texto: 'Cancelada', tono: 'destructive' }
  if (r.estado === 'REVERTED') return { texto: 'Revertida', tono: 'warning' }
  return { texto: r.estadoLabel, tono: 'secondary' }
}

/** «Marta Pérez, atendió Pedro Mota, Bávaro». */
export const quienYDonde = (r: Pick<RegistroItem, 'cliente' | 'empleado' | 'sucursal'>) => [r.cliente ?? 'Cliente sin cuenta', r.empleado ? `atendió ${r.empleado}` : null, r.sucursal].filter(Boolean).join(', ')

/** «Sin costo» en una entrega; en una venta sin monto no se inventa un cero. */
export function importeDe(r: Pick<RegistroItem, 'tipo' | 'monto'>, dinero: (n: number) => string): string {
  return r.monto != null && seCobro(r) ? dinero(r.monto) : r.tipo === 'SALE' ? 'Sin monto' : 'Sin costo'
}
