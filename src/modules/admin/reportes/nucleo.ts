/**
 * Las reglas puras de los reportes nuevos: qué periodo se pidió, cómo se escribe un cambio y cómo se reparten las cifras. Sin base
 * de datos ni pantalla, para poder probarlas solas.
 */
import { PRESETS, type Granularidad, type Rango } from '@/modules/reportes/rango'
import { plegarSerie } from '@/modules/reportes/serie'
import type { Kpi } from '@/modules/reportes/queries'
import type { Parametros } from '@/modules/admin/diario/nucleo'

/** Los periodos en el orden de la demo; detrás, los que la app ya ofrecía y la demo no enseña. */
const PRIMERO = ['mes', 'hoy', 'ayer', '7d', '30d', 'mes-pasado', 'ano'] as const
export const PERIODOS: readonly (readonly [string, string])[] = [
  ...PRIMERO.map((clave) => [clave, PRESETS.find((p) => p.clave === clave)!.label] as const),
  ...PRESETS.filter((p) => !(PRIMERO as readonly string[]).includes(p.clave)).map((p) => [p.clave, p.label] as const),
  ['personalizado', 'Personalizado'],
]
export const COMPARAR = [
  ['periodo', 'Periodo anterior'],
  ['ano', 'Mismo periodo del año pasado'],
  ['no', 'No comparar'],
] as const
export const AGRUPAR = [
  ['dia', 'Día'],
  ['semana', 'Semana'],
  ['mes', 'Mes'],
] as const

export const uno = (sp: Parametros, clave: string): string => {
  const v = sp[clave]
  return (Array.isArray(v) ? v[0] : v)?.trim() ?? ''
}

/** El formulario siempre manda las dos fechas: solo cuentan si se eligió «Personalizado» (o si vienen solas, de un enlace viejo). */
export function periodoPedido(sp: Parametros): Parametros {
  const rango = uno(sp, 'rango')
  return rango && rango !== 'personalizado' ? { ...sp, desde: undefined, hasta: undefined } : sp
}

/** Lo que viaja en cada enlace y en cada descarga: el periodo escrito, sin nada sobrante. */
export function paramsDelPeriodo(rango: Rango, comparar: boolean): Record<string, string> {
  return {
    ...(rango.preset === 'personalizado' ? { desde: rango.desdeDia, hasta: rango.hastaDia } : { rango: rango.preset }),
    ...(!comparar ? { comparar: 'no' } : rango.comparacion === 'ano' ? { comparar: 'ano' } : {}),
    ...(rango.granularidadPedida ? { g: rango.granularidad } : {}),
  }
}

/** «12 % más», «8 % menos», «igual». Sin base de comparación no se inventa un porcentaje. */
export function cambio(k: Kpi): string {
  if (k.variacion === null) return k.valor === 0 ? 'igual que antes' : 'antes no hubo'
  if (k.variacion === 0) return 'igual que antes'
  return `${Math.abs(k.variacion).toLocaleString('en-US')} % ${k.variacion > 0 ? 'más' : 'menos'} que antes`
}

/** La parte de cada uno, en enteros que suman 100: el resto del redondeo va a los que más perdieron. */
export function porcentajes(valores: readonly number[]): number[] {
  const total = valores.reduce((s, v) => s + Math.max(0, v), 0)
  if (total <= 0) return valores.map(() => 0)
  const exactos = valores.map((v) => (Math.max(0, v) / total) * 100)
  const enteros = exactos.map(Math.floor)
  const faltan = 100 - enteros.reduce((s, v) => s + v, 0)
  const orden = exactos.map((v, i) => [v - enteros[i], i] as const).sort((a, b) => b[0] - a[0])
  for (const [, i] of orden.slice(0, faltan)) enteros[i] += 1
  return enteros
}

export const parte = (n: number, total: number): number | null => (total > 0 ? Math.round((n / total) * 100) : null)
/** «80 %», o una raya cuando no hay de qué sacar el porcentaje. */
export const enPorcentaje = (n: number | null): string => (n === null ? '—' : `${n.toLocaleString('en-US')} %`)
export const cuantos = (n: number): string => n.toLocaleString('en-US')

/** «Ingresos del mes» solo cuando se mira un mes; si no, del periodo. */
export const ingresosDel = (rango: Pick<Rango, 'preset'>): string => (rango.preset === 'mes' || rango.preset === 'mes-pasado' ? 'Ingresos del mes' : 'Ingresos del periodo')

const DIA = new Intl.DateTimeFormat('es-DO', { weekday: 'short', timeZone: 'UTC' })
const FECHA = new Intl.DateTimeFormat('es-DO', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).replace('.', '')
/** «Vie», desde «2027-01-01». */
export const diaDeSemana = (dia: string): string => mayuscula(DIA.format(new Date(`${dia}T12:00:00Z`)))
/** «1 ene», desde «2027-01-01». */
export const diaCorto = (dia: string): string => FECHA.format(new Date(`${dia}T12:00:00Z`)).replace('.', '')
/** «Ene», desde «2027-01». */
export const mesCorto = (mes: string): string => mayuscula(new Intl.DateTimeFormat('es-DO', { month: 'short', timeZone: 'UTC' }).format(new Date(`${mes}-15T12:00:00Z`)))

export const DIAS_DE_LA_SEMANA = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'] as const
/** Suma los días de la serie por día de la semana. El domingo solo sale si hubo algo. */
export function porDiaDeSemana(serie: readonly { dia: string; n: number }[]): { texto: string; n: number }[] {
  const suma = Array<number>(7).fill(0)
  for (const p of serie) suma[(new Date(`${p.dia}T12:00:00Z`).getUTCDay() + 6) % 7] += p.n
  return DIAS_DE_LA_SEMANA.map((texto, i) => ({ texto, n: suma[i] })).filter((d, i) => i < 6 || d.n > 0)
}

/** De cada persona se sabe cuántas veces vino en el periodo: se lleva a «veces al mes» para que 90 días no parezcan más fieles. */
export function vecesAlMes(visitasPorPersona: readonly number[], dias: number): [string, number][] {
  const grupos = [0, 0, 0, 0]
  for (const n of visitasPorPersona) if (n > 0) grupos[Math.min(4, Math.max(1, Math.round((n * 30) / Math.max(dias, 30)))) - 1] += 1
  return [
    ['1 vez', grupos[0]],
    ['2 veces', grupos[1]],
    ['3 veces', grupos[2]],
    ['4 o más', grupos[3]],
  ]
}

export const ORDENES = [
  ['nuevas', 'Más recientes'],
  ['viejas', 'Más antiguas'],
  ['az', 'A a la Z'],
  ['za', 'Z a la A'],
] as const
export type OrdenDelDetalle = (typeof ORDENES)[number][0]
export const ordenPedido = (sp: Parametros): OrdenDelDetalle => ORDENES.find(([clave]) => clave === uno(sp, 'orden'))?.[0] ?? 'nuevas'
/** El orden para Prisma: por la fecha de la lista o por el nombre de la persona, que puede estar dentro de otra tabla. */
export function ordenar<C, P>(orden: OrdenDelDetalle, porFecha: (d: 'asc' | 'desc') => C, porNombre: (d: 'asc' | 'desc') => P): (C | P)[] {
  if (orden === 'nuevas') return [porFecha('desc')]
  if (orden === 'viejas') return [porFecha('asc')]
  return [porNombre(orden === 'az' ? 'asc' : 'desc'), porFecha('desc')]
}
/** La vista pedida, o la primera: una dirección vieja o mal escrita nunca deja la pantalla vacía. */
export const vistaPedida = <V extends string>(vistas: readonly (readonly [V, string])[], pedida: string): V => vistas.find(([clave]) => clave === pedida)?.[0] ?? vistas[0][0]

/** Cuántas columnas caben con su número encima sin que unas pisen a otras. */
const CON_NUMERO = 12
export interface ColumnaDeSerie {
  texto: string
  pie: string
  n: number
  arriba?: string
  detalle: string
}
/**
 * Las columnas de un «día a día»: se pliega a semanas o meses cuando el periodo es largo, y cuando hay muchas solo la más alta lleva
 * su número y el pie sale salteado. Todos los valores están en «Ver los datos».
 */
export function columnasDeSerie<T extends { dia: string }>(
  serie: readonly T[],
  granularidad: Granularidad,
  valor: (p: T) => number,
  escrito: (n: number) => string,
  detalle: (p: T) => string = (p) => escrito(valor(p))
): ColumnaDeSerie[] {
  const puntos = plegarSerie([...serie], granularidad)
  const salto = Math.ceil(puntos.length / CON_NUMERO)
  const mayor = Math.max(...puntos.map(valor), 0)
  const primeraMayor = puntos.findIndex((p) => valor(p) === mayor)
  return puntos.map((p, i) => {
    const n = valor(p)
    return {
      texto: granularidad === 'mes' ? `${mesCorto(p.dia.slice(0, 7))} ${p.dia.slice(0, 4)}` : granularidad === 'semana' ? `Semana del ${diaCorto(p.dia)}` : diaCorto(p.dia),
      pie: (puntos.length - 1 - i) % salto !== 0 ? '' : granularidad === 'mes' ? mesCorto(p.dia.slice(0, 7)) : String(Number(p.dia.slice(8, 10))),
      n,
      arriba: n > 0 && (salto === 1 || i === primeraMayor) ? escrito(n) : '',
      detalle: detalle(p),
    }
  })
}
/** Los miles, con un decimal: «21.8». Va con la nota «En miles de pesos». */
export const enMiles = (n: number): string => (n / 1000).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
/** Cómo se escriben las columnas de dinero: en miles cuando hace falta, para que quepan. */
export function dineroEnColumnas(valores: readonly number[], dinero: (n: number) => string): { escrito: (n: number) => string; nota?: string } {
  return Math.max(...valores, 0) >= 1000 ? { escrito: enMiles, nota: 'En miles de pesos.' } : { escrito: dinero }
}

/** En qué se va el trabajo, con los nombres de la demo: premios, cupones y beneficios van juntos. */
const TRABAJO: Record<string, string> = { MEMBERSHIP_REDEMPTION: 'Uso de membresía', SALE: 'Venta', PROMOTION_USE: 'Promoción', REWARD_REDEMPTION: 'Premio o cupón', COUPON_USE: 'Premio o cupón', BENEFIT_USE: 'Premio o cupón', POINTS_SPEND: 'Canje de puntos' }
export function trabajoPorTipo(porTipo: readonly { tipo: string; operaciones: number }[]): [string, number][] {
  const suma = new Map<string, number>()
  for (const t of porTipo) suma.set(TRABAJO[t.tipo] ?? 'Otro', (suma.get(TRABAJO[t.tipo] ?? 'Otro') ?? 0) + t.operaciones)
  return [...suma].sort((a, b) => b[1] - a[1])
}

/** Las comprobaciones de la conciliación, agrupadas como en la demo. `claves` son las de `conciliar`. */
export const COMPROBACIONES: readonly { titulo: string; bien: string; claves: readonly string[] }[] = [
  { titulo: 'Cobros contra comprobantes', bien: 'Cada cobro tiene su comprobante y se entregó', claves: ['cobro-sin-transaccion', 'cobrado-sin-entregar', 'entrega-sin-registrar', 'cobro-sin-producto', 'renovacion-dudosa', 'cobro-web-en-duda'] },
  { titulo: 'Canjes contra usos', bien: 'Cada visita dejó su registro', claves: ['visita-sin-transaccion', 'transaccion-atascada'] },
  { titulo: 'Caja contra ventas', bien: 'Ninguna caja quedó abierta ni con faltante', claves: ['caja-abierta', 'caja-descuadrada'] },
]

/** Cómo le cobra Membego a ESTA empresa, en una frase y con su tarifa guardada. */
export function comoSeCobra(modelo: string, porcentaje: number, porPedido: string): string {
  if (modelo === 'PERCENTAGE') return `Pagas ${porcentaje} % de lo que vendes por la app.`
  if (modelo === 'HYBRID') return `Pagas ${porPedido} por cada pedido de la app, o ${porcentaje} % si el pago está verificado.`
  return `Pagas ${porPedido} por cada pedido de la app.`
}

/** «(sin asignar)» → «Sin asignar». */
export const sinParentesis = (s: string): string => (/^\(.*\)$/.test(s) ? mayuscula(s.slice(1, -1)) : s)
/** «activacion_membresia» → «Activacion membresia»: un detalle guardado como código no se enseña como código. */
export const enClaro = (s: string): string => (/^[a-z0-9]+(_[a-z0-9]+)+$/.test(s) ? mayuscula(s.replaceAll('_', ' ')) : s)

/** «Karina abrió la caja»: cada acción en pasado, para leer la actividad como una historia. */
const HIZO: Record<string, string> = {
  VISITA_CONFIRMADA: 'confirmó una visita',
  VISITA_REVERTIDA: 'revirtió una visita',
  PAGO_APROBADO: 'aprobó un pago',
  PAGO_RECHAZADO: 'rechazó un pago',
  MEMBRESIA_CANCELADA: 'canceló una membresía',
  MEMBRESIA_DESACTIVADA: 'desactivó una membresía',
  MEMBRESIA_RENOVADA: 'renovó una membresía',
  MEMBRESIA_ELIMINADA: 'eliminó una membresía',
  QR_GENERADO: 'generó un QR',
  QR_USADO: 'usó un QR',
  QR_COMPARTIDO: 'compartió un QR',
  CAJA_ABIERTA: 'abrió la caja',
  CAJA_CERRADA: 'cerró la caja',
  CAJA_MOVIMIENTO: 'registró un movimiento de caja',
  COBRO_REGISTRADO: 'registró un cobro',
  COMPROBANTE_IMPRESO: 'imprimió un comprobante',
  TRANSACCION_ANULADA: 'anuló una venta',
  REFERIDO_COMPLETADO: 'completó un referido',
  RECOMPENSA_OTORGADA: 'otorgó una recompensa',
  NOTA_INTERNA: 'dejó una nota',
  PLANTILLA_RECIBO_ACTUALIZADA: 'cambió la plantilla del recibo',
  CUENTA_ELIMINADA: 'eliminó una cuenta',
  ENTRAR_COMO_USADO: 'entró como otro usuario',
  CAPACIDADES_ACTUALIZADAS: 'cambió los módulos de la empresa',
  PLAN_CREADO: 'creó un plan',
  PLAN_ACTUALIZADO: 'cambió un plan',
  PLAN_PAUSADO: 'pausó un plan',
  PLAN_REANUDADO: 'reanudó un plan',
  PLAN_ELIMINADO: 'eliminó un plan',
  PROMOCION_CREADA: 'creó una promoción',
  UBICACION_GUARDADA: 'guardó una ubicación',
  UBICACION_ELIMINADA: 'eliminó una ubicación',
  SUCURSAL_UBICACION_GUARDADA: 'guardó la ubicación de una sucursal',
  SUCURSAL_UBICACION_VERIFICADA: 'verificó la ubicación de una sucursal',
}
/** Las que no tienen frase propia se leen igual, con su nombre de siempre detrás de dos puntos. */
export const queHizo = (quien: string, accion: string, etiqueta: string): string => (Object.hasOwn(HIZO, accion) ? `${quien} ${HIZO[accion]}` : `${quien}: ${etiqueta}`)
