/**
 * REDISEÑO · LO QUE LA PERSONA HA GANADO. Reglas puras de «Mis beneficios», regalos, puntos, ruleta e invitaciones.
 * Sin base de datos ni React: se prueban en `tests/rediseno-ganado.test.ts`.
 */

export type Tono = 'bien' | 'espera' | 'va' | 'mal'
export interface Estado {
  readonly texto: string
  readonly tono?: Tono
}

/** Cómo se dice el estado de un beneficio. Los nombres internos (EN_VALIDACION…) no se enseñan nunca. */
export function estadoDelBeneficio(estado: string): Estado {
  switch (estado) {
    case 'ACTIVA':
      return { texto: 'Activo', tono: 'bien' }
    case 'SOLICITADA':
    case 'PENDIENTE_PAGO':
      return { texto: 'Pendiente de pago', tono: 'espera' }
    case 'EN_VALIDACION':
      return { texto: 'En revisión', tono: 'va' }
    case 'APROBADA':
      return { texto: 'Aprobado', tono: 'va' }
    case 'RECHAZADA':
      return { texto: 'Pago rechazado', tono: 'mal' }
    case 'CONSUMIDA':
      return { texto: 'Usado' }
    case 'EXPIRADA':
      return { texto: 'Vencido' }
    case 'CANCELADA':
      return { texto: 'Cancelado' }
    default:
      return { texto: 'No disponible' }
  }
}

/** El que puede usarse va primero; después lo que está en camino y al final lo que ya pasó o ya no tiene usos. */
export const ordenDelBeneficio = (estado: string, usos = 1): number => (estado === 'ACTIVA' ? (usos > 0 ? 0 : 2) : ['CONSUMIDA', 'EXPIRADA', 'CANCELADA'].includes(estado) ? 2 : 1)

export const teQuedan = (n: number): string => (n <= 0 ? 'Sin usos' : n === 1 ? 'Te queda 1' : `Te quedan ${n}`)
export const teQuedanDe = (n: number, total: number): string => (total > 1 ? `${teQuedan(n)} de ${total}` : teQuedan(n))

/**
 * Lo que alguien regaló, en una frase. «3 lavados del plan» ya trae su cantidad, y una membresía no se cuenta en usos:
 * decir «0 usos de Membresía Oro» es ruido.
 */
export function cosaRegalada(r: { tipo: string; usos: number; beneficio: string }): string {
  if (r.tipo === 'REGALO_MEMBRESIA' || r.usos <= 0 || /^\d/.test(r.beneficio)) return r.beneficio
  return r.usos === 1 ? r.beneficio : `${r.usos} usos de ${r.beneficio}`
}

export function estadoDelRegalo(r: { estado: string; espera: 'RESPUESTA' | 'PAGO' | null }): Estado {
  if (r.estado === 'PENDIENTE') return r.espera === 'PAGO' ? { texto: 'Falta el pago', tono: 'espera' } : { texto: 'Sin aceptar', tono: 'va' }
  if (r.estado === 'ACEPTADO') return { texto: 'Aceptado', tono: 'bien' }
  if (r.estado === 'RECHAZADO') return { texto: 'Rechazado', tono: 'mal' }
  if (r.estado === 'EXPIRADO') return { texto: 'Venció sin aceptarse' }
  return { texto: 'Cancelado' }
}

export function estadoDeTarjetaRegalo(estado: string): Estado {
  if (estado === 'PENDIENTE_PAGO') return { texto: 'Falta el pago', tono: 'espera' }
  if (estado === 'ACTIVA') return { texto: 'Activa', tono: 'bien' }
  if (estado === 'AGOTADA') return { texto: 'Usada' }
  return { texto: 'Cancelada' }
}

/** Los montos que la demo ofrece de un toque, si el negocio los acepta. Los demás se escriben en «Otro monto». */
export const montosDeUnToque = (min: number, max: number): number[] => [500, 1000].filter((m) => m >= min && m <= max)

/** Un teléfono o un correo completos: lo único que sirve para regalarle a quien todavía no tiene cuenta. */
export function contactoValido(texto: string): boolean {
  const t = texto.trim()
  if (t.includes('@') && !t.startsWith('@')) return /^\S+@\S+\.\S+$/.test(t)
  return /^[\d\s()+.-]+$/.test(t) && (t.match(/\d/g)?.length ?? 0) >= 7
}

/** Lo que tarda en volver un regalo que nadie acepta, en palabras. */
export function plazoDelRegalo(horas: number): string {
  if (horas % 24 === 0) return horas === 24 ? '1 día' : `${horas / 24} días`
  return horas === 1 ? '1 hora' : `${horas} horas`
}

/** Cómo va un amigo invitado. El premio lo da el negocio de la campaña cuando se cumple su condición, no por compartir. */
export function estadoDelAmigo(a: { estado: string; premiado: boolean }): Estado {
  if (a.premiado) return { texto: 'Ganaste', tono: 'bien' }
  return a.estado === 'COMPLETADO' ? { texto: 'Ya es cliente', tono: 'va' } : { texto: 'Se registró', tono: 'va' }
}

/** La barrita por amigos de la demo, partida en tantos trozos como pide la campaña (con tope para que se distingan). */
export function segmentosDeLaMeta(hechos: number, meta: number): boolean[] {
  const trozos = Math.min(Math.max(meta, 1), 10)
  const llenos = meta <= trozos ? Math.min(hechos, trozos) : Math.floor((Math.min(hechos, meta) / meta) * trozos)
  return Array.from({ length: trozos }, (_, i) => i < llenos)
}

const LETRA = { clara: 'var(--gan-letra-clara)', oscura: 'var(--gan-letra-oscura)' } as const

/** Los colores de la rueda de la demo (en la hoja de estilos), para los premios a los que el negocio no les puso uno. El primero es claro. */
const COLORES_DE_LA_RUEDA = 6

/** Con qué color se pinta un premio y cuál letra se lee encima. Un color mal escrito no rompe la rueda: toma el que le toca. */
export function pintaDelPremio(color: string | null, i: number): { fondo: string; letra: string } {
  if (color && /^#[0-9a-f]{6}$/i.test(color)) return { fondo: color, letra: letraSobre(color) }
  const k = i % COLORES_DE_LA_RUEDA
  return { fondo: `var(--gan-gajo-${k + 1})`, letra: k === 0 ? LETRA.oscura : LETRA.clara }
}

/** Blanco o tinta: el que más se lee sobre ese color (contraste WCAG). */
export function letraSobre(hex: string): string {
  const canal = (i: number) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  const luz = 0.2126 * canal(1) + 0.7152 * canal(3) + 0.0722 * canal(5)
  return 1.05 / (luz + 0.05) >= (luz + 0.05) / (0.0072 + 0.05) ? LETRA.clara : LETRA.oscura
}

/** Hasta dónde gira la rueda para que el premio `i` de `n` quede bajo la flecha, desde donde está. Siempre hacia delante. */
export function giroHasta(desde: number, i: number, n: number, vueltas: number): number {
  const gajo = 360 / n
  const meta = 360 - (i * gajo + gajo / 2)
  const ahora = ((desde % 360) + 360) % 360
  return desde + vueltas * 360 + ((meta - ahora + 360) % 360)
}

/**
 * La cuenta de puntos que se abre. Son de negocios distintos y no se suman: se ve una a la vez, la pedida o la primera que ya se
 * sabe que tiene algo que cambiar (los puntos por usar un negocio se leen al abrirlo, así que ahí no se conocen todavía).
 */
export function cuentaElegida<T extends { readonly id: string; readonly puntos?: number }>(cuentas: readonly T[], pedida: string | undefined): T | null {
  return cuentas.find((c) => c.id === pedida) ?? cuentas.find((c) => (c.puntos ?? 0) > 0) ?? cuentas.find((c) => c.puntos === undefined) ?? cuentas[0] ?? null
}

/** «09:30» como se dice: «9:30 a. m.». */
export function horaDicha(hm: string): string {
  const [h, m] = hm.split(':').map(Number)
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'a. m.' : 'p. m.'}`
}

/** El día en una ficha corta: «Hoy», «Mañana» o «2 ene». El mes no lleva punto. */
export function diaDicho(ymd: string, hoy: string, etiqueta: string): string {
  const lejos = Math.round((Date.parse(`${ymd}T00:00:00Z`) - Date.parse(`${hoy}T00:00:00Z`)) / 86_400_000)
  return lejos === 0 ? 'Hoy' : lejos === 1 ? 'Mañana' : etiqueta.replaceAll('.', '')
}

/** Lo que pide la campaña para dar el premio a quien invita, dicho como es: cuentan los que se registran, no los clics. */
export const metaDeAmigos = (meta: number, premio: string | null): string => `Con ${meta === 1 ? '1 amigo registrado' : `${meta} amigos registrados`} ganas ${premio ?? 'tu premio'}`
