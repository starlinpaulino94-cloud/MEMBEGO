import { ESTADO_CLIENTE_LABEL, type EstadoCliente } from '@/modules/riesgo/semaforo'

/** REGLAS DE «MEMBRESÍAS» Y «CLIENTES» EN EL PANEL NUEVO (docs/rediseno · fase 6, entrega 3). Puras: sin base de datos, para poder probarlas. */

export type TonoDeSello = 'warning' | 'info' | 'success' | 'destructive' | 'secondary'
export interface Sello {
  texto: string
  tono: TonoDeSello
}

const DIA = 86_400_000
/** A cuántos días de vencer se empieza a avisar: lo mismo que «Vencen esta semana». */
export const DIAS_POR_VENCER = 7

/** «1 uso», «2 usos». */
export const usos = (n: number) => (n === 1 ? '1 uso' : `${n.toLocaleString('en-US')} usos`)
export const personas = (n: number) => (n === 1 ? '1 persona' : `${n.toLocaleString('en-US')} personas`)
export const miembros = (n: number) => (n === 1 ? 'miembro' : 'miembros')

/** «al mes», «a la semana», «cada 45 días»: cada cuánto se paga, según lo que dura el plan. */
export function cadaCuanto(vigenciaDias: number): string {
  const d = Math.round(vigenciaDias)
  if (d === 1) return 'al día'
  if (d === 7) return 'a la semana'
  if (d >= 14 && d <= 16) return 'a la quincena'
  if (d >= 28 && d <= 31) return 'al mes'
  if (d >= 364 && d <= 366) return 'al año'
  return `cada ${d} días`
}

/** El descuento que da un plan por usar: «le quedan 2 usos». Los de regalo cuentan, porque también los puede gastar. */
export function loQueLeQueda(m: { esIlimitado: boolean; restantes: number; regalo?: number }): string {
  if (m.esIlimitado) return 'usos ilimitados'
  const n = Math.max(0, m.restantes) + Math.max(0, m.regalo ?? 0)
  return n === 0 ? 'no le quedan usos' : n === 1 ? 'le queda 1 uso' : `le quedan ${n.toLocaleString('en-US')} usos`
}

export const diasPara = (fecha: Date, ahora: Date) => Math.ceil((fecha.getTime() - ahora.getTime()) / DIA)
export const diasDesde = (fecha: Date, ahora: Date) => Math.max(0, Math.floor((ahora.getTime() - fecha.getTime()) / DIA))

/** El sello de una membresía. «Activa» con la fecha pasada es «Vencida»: el escáner ya la rechaza. */
export function selloDeMembresia(m: { estado: string; fechaVencimiento: Date | null }, ahora: Date): Sello {
  switch (m.estado) {
    case 'ACTIVA': {
      if (!m.fechaVencimiento) return { texto: 'Activa', tono: 'success' }
      if (m.fechaVencimiento <= ahora) return { texto: 'Vencida', tono: 'destructive' }
      return diasPara(m.fechaVencimiento, ahora) <= DIAS_POR_VENCER ? { texto: 'Por vencer', tono: 'warning' } : { texto: 'Activa', tono: 'success' }
    }
    case 'VENCIDA':
      return { texto: 'Vencida', tono: 'destructive' }
    case 'CANCELADA':
      return { texto: 'Cancelada', tono: 'secondary' }
    case 'RECHAZADA':
      return { texto: 'Pago rechazado', tono: 'destructive' }
    case 'PENDIENTE_PAGO':
      return { texto: 'Por validar', tono: 'info' }
    default:
      return { texto: 'Pendiente', tono: 'warning' }
  }
}

const TONO_DE_CLIENTE: Record<EstadoCliente, TonoDeSello> = { ACTIVO: 'success', EN_RIESGO: 'warning', DORMIDO: 'secondary', PERDIDO: 'destructive', SIN_MEMBRESIA: 'secondary' }
export const selloDeCliente = (estado: EstadoCliente): Sello => ({ texto: ESTADO_CLIENTE_LABEL[estado], tono: TONO_DE_CLIENTE[estado] })

/** El botón de la fila: lo que toca hacer con esa membresía. */
export function accionDeMiembro(m: { estado: string; fechaVencimiento: Date | null }, ahora: Date): 'activar' | 'validar' | 'renovar' | 'plan' {
  if (m.estado === 'PENDIENTE') return 'activar'
  if (m.estado === 'PENDIENTE_PAGO') return 'validar'
  return selloDeMembresia(m, ahora).texto === 'Activa' ? 'plan' : 'renovar'
}

/** Los grupos de «Miembros»: cada uno es el filtro de siempre ya puesto. */
export const GRUPOS_DE_MIEMBROS: ReadonlyArray<{ texto: string; estado?: string; vence?: string }> = [
  { texto: 'Todo' },
  { texto: 'Activa', estado: 'ACTIVA' },
  { texto: 'Por vencer', vence: '7' },
  { texto: 'Vencida', estado: 'VENCIDA' },
  { texto: 'Pendiente', estado: 'PENDIENTE' },
]

/** «Toyota Corolla, placa A482913». Lo que no se sabe no se escribe: «Sin marca» es un relleno, no un dato. */
export function vehiculoEnTexto(v: { marca: string; modelo: string; placa: string | null }): string {
  const nombre = [v.marca, v.modelo].filter((x) => x && !/^sin /i.test(x.trim())).join(' ')
  return [nombre || 'Vehículo', v.placa ? `placa ${v.placa}` : null].filter(Boolean).join(', ')
}

// ── Mensajes de WhatsApp y correo ───────────────────────────────────────────

const soloNombre = (nombre: string) => nombre.trim().split(/\s+/)[0] || 'cliente'

export const mensajeDeVencimiento = (c: { nombre: string; empresa: string; plan: string; vence: string }) =>
  `Hola ${soloNombre(c.nombre)}, te escribimos de ${c.empresa}. Tu membresía ${c.plan} vence el ${c.vence}. ¿La renovamos?`

/** El mismo mensaje de la pantalla de hoy. */
export function mensajeDeRiesgo(c: { nombre: string; plan: string; esIlimitado: boolean; usosRestantes: number; diasParaVencer: number | null }): string {
  const cuando = c.diasParaVencer != null && c.diasParaVencer > 0 ? `, y vence en ${c.diasParaVencer === 1 ? '1 día' : `${c.diasParaVencer} días`}` : ''
  const medio = c.esIlimitado || c.usosRestantes === 0 ? 'Tu membresía está por vencer y no queremos que la pierdas.' : `Todavía te quedan ${usos(c.usosRestantes)} en tu plan ${c.plan}${cuando}.`
  return `Hola ${c.nombre}, te escribimos de parte del equipo. ${medio} ¿Te esperamos esta semana?`
}

/** «No viene hace 41 días», o que nunca vino. */
export const sinVenir = (ultima: Date | null, ahora: Date) => {
  if (!ultima) return 'Nunca ha venido'
  const d = diasDesde(ultima, ahora)
  return d === 0 ? 'Vino hoy' : `No viene hace ${d === 1 ? '1 día' : `${d} días`}`
}

// ── Origen ──────────────────────────────────────────────────────────────────

/** Los periodos del filtro de «Origen de clientes», en días del negocio (AAAA-MM-DD). */
export const PERIODOS = [
  ['mes', 'Este mes'],
  ['7', 'Los últimos 7 días'],
  ['30', 'Los últimos 30 días'],
  ['anio', 'Este año'],
] as const

export function tramoDelPeriodo(periodo: string, hoy: string): { desde?: string; hasta?: string } {
  const restar = (n: number) => new Date(Date.parse(`${hoy}T00:00:00Z`) - n * DIA).toISOString().slice(0, 10)
  if (periodo === 'mes') return { desde: `${hoy.slice(0, 8)}01`, hasta: hoy }
  if (periodo === 'anio') return { desde: `${hoy.slice(0, 4)}-01-01`, hasta: hoy }
  if (periodo === '7' || periodo === '30') return { desde: restar(Number(periodo) - 1), hasta: hoy }
  return {}
}

/** Cuántos llegaron cada una de las últimas semanas, la más vieja primero. La última es la que va corriendo. */
export function porSemana(fechas: readonly Date[], ahora: Date, semanas = 8): { dias: number; total: number }[] {
  const grupos = Array.from({ length: semanas }, (_, i) => ({ dias: (semanas - 1 - i) * 7, total: 0 }))
  for (const f of fechas) {
    const atras = Math.floor((ahora.getTime() - f.getTime()) / (7 * DIA))
    if (atras >= 0 && atras < semanas) grupos[semanas - 1 - atras].total++
  }
  return grupos
}

/** «+1 uso», «−2 usos», con el signo de verdad y no un guion. */
export const conSigno = (n: number) => `${n < 0 ? '−' : '+'}${usos(Math.abs(n))}`
