import type { CampanaCanal, CampanaDirigidaEstado } from '@prisma/client'
import { utcDesdeLocal, ymdEnTz } from '@/modules/citas/disponibilidad'
import type { Sello } from '@/modules/admin/clientela/nucleo'

/** REGLAS DE «MARKETING» EN EL PANEL NUEVO (docs/rediseno · fase 6, entrega 4). Puras: sin base de datos, para poder probarlas. */

// ── Campañas ────────────────────────────────────────────────────────────────

/** En una misma lista van las que se envían a un grupo de personas y las que solo agrupan promociones. */
export type EstadoDeCampana = CampanaDirigidaEstado

export const SELLO_DE_CAMPANA: Record<EstadoDeCampana, Sello> = {
  ACTIVA: { texto: 'Activa', tono: 'success' },
  PROGRAMADA: { texto: 'Programada', tono: 'warning' },
  BORRADOR: { texto: 'Borrador', tono: 'warning' },
  PAUSADA: { texto: 'Pausada', tono: 'secondary' },
  FINALIZADA: { texto: 'Finalizada', tono: 'secondary' },
}
export const ESTADOS_DE_CAMPANA = Object.entries(SELLO_DE_CAMPANA).map(([v, s]) => [v, s.texto] as const)
export const CHIPS_DE_CAMPANA: readonly (readonly [string, EstadoDeCampana | ''])[] = [
  ['Todo', ''],
  ['Activa', 'ACTIVA'],
  ['Programada', 'PROGRAMADA'],
  ['Borrador', 'BORRADOR'],
]

export const CANALES: readonly (readonly [string, string])[] = [
  ['IN_APP', 'Notificación en la app'],
  ['EMAIL', 'Correo'],
  ['IN_APP,EMAIL', 'En la app y por correo'],
]
export const canalesComoValor = (c: readonly CampanaCanal[]) => CANALES.find(([v]) => v === [...new Set(c)].sort((a) => (a === 'IN_APP' ? -1 : 1)).join(','))?.[0] ?? 'IN_APP'
/** «en la app y por correo», a mitad de una frase. */
export const canalesEnFrase = (c: readonly CampanaCanal[]) => [c.includes('IN_APP') ? 'en la app' : null, c.includes('EMAIL') ? 'por correo' : null].filter(Boolean).join(' y ')

export type PasoDeCampana = 'programar' | 'enviar' | 'pausar' | 'finalizar'
/** Qué se puede hacer desde cada estado: los mismos botones de siempre, y los mismos estados que acepta el servidor. */
export const PASOS_DE_CAMPANA: Record<EstadoDeCampana, readonly PasoDeCampana[]> = {
  BORRADOR: ['programar', 'enviar'],
  PROGRAMADA: ['programar', 'enviar', 'pausar', 'finalizar'],
  PAUSADA: ['enviar', 'finalizar'],
  ACTIVA: ['pausar', 'finalizar'],
  FINALIZADA: [],
}
/** El botón de la fila: lo primero que se querría hacer con ella. */
export const pasoPrincipal = (e: EstadoDeCampana): PasoDeCampana | null => (e === 'ACTIVA' ? 'pausar' : e === 'FINALIZADA' ? null : 'enviar')

/** «Agrupa 3 promociones y 2 publicaciones». */
export function loQueAgrupa(promociones: number, publicaciones: number): string {
  const partes = [promociones ? (promociones === 1 ? '1 promoción' : `${promociones} promociones`) : null, publicaciones ? (publicaciones === 1 ? '1 publicación' : `${publicaciones} publicaciones`) : null].filter(Boolean)
  return partes.length ? `Agrupa ${partes.join(' y ')}` : 'Todavía no agrupa nada'
}

export const vecesPor = (n: number | null, periodo: 'día' | 'semana') => (n ? `${n} ${periodo === 'día' ? 'al día' : 'a la semana'}` : null)

// ── Publicaciones ───────────────────────────────────────────────────────────

export const TIPOS_DE_PUBLICACION = [
  ['NOTICIA', 'Noticia'],
  ['EVENTO', 'Evento'],
  ['BENEFICIO', 'Beneficio'],
] as const
export type TipoDePublicacion = (typeof TIPOS_DE_PUBLICACION)[number][0]
export const nombreDelTipo = (t: string) => TIPOS_DE_PUBLICACION.find(([v]) => v === t)?.[1] ?? 'Noticia'
/** En qué parte de la página del negocio sale cada tipo. */
const ANCLA: Record<string, string> = { EVENTO: 'eventos', NOTICIA: 'noticias', BENEFICIO: 'beneficios' }
export const rutaPublicaDe = (slug: string, tipo: string) => `/empresas/${slug}#${ANCLA[tipo] ?? 'informacion'}`
export const selloDePublicacion = (activo: boolean): Sello => (activo ? { texto: 'Publicada', tono: 'success' } : { texto: 'Oculta', tono: 'warning' })

// ── Automatizaciones ────────────────────────────────────────────────────────

/** Las tres que trae toda empresa. Corren solas a diario; hoy no se encienden ni se apagan por separado. */
export const REGLAS_FIJAS = [
  { clave: 'cumpleanos', nombre: 'Cumpleaños', detalle: 'Le felicita el día de su cumpleaños', cuando: 'el día del cumpleaños del cliente', hace: 'le felicita y le invita a ver tus promociones, una vez al año', canal: 'aviso en la app' },
  { clave: 'por-vencer', nombre: 'Membresía por vencer', detalle: 'Aviso cuando le quedan 7 días o menos', cuando: 'faltan 7 días o menos para que venza', hace: 'le recuerda renovar, una vez por vencimiento', canal: 'aviso en la app y correo' },
  { clave: 'inactivo', nombre: 'Cliente inactivo', detalle: 'Con membresía activa y sin venir', cuando: 'un cliente con membresía activa deja de venir', hace: 'le invita a volver, una vez al mes como máximo', canal: 'aviso en la app' },
] as const
export type ReglaFija = (typeof REGLAS_FIJAS)[number]
export type ClaveDeRegla = ReglaFija['clave']
export const reglaFija = (v: unknown) => REGLAS_FIJAS.find((r) => r.clave === v)

export const SELLO_DE_AUTOMATIZACION: Record<string, Sello> = {
  PUBLISHED: { texto: 'Activa', tono: 'success' },
  PAUSED: { texto: 'Pausada', tono: 'secondary' },
  DRAFT: { texto: 'Sin activar', tono: 'warning' },
  DISPONIBLE: { texto: 'Disponible', tono: 'warning' },
}
/** Las instaladas y sin activar se buscan junto a las pausadas: ninguna de las dos está trabajando. */
export const esDelEstado = (estado: string, filtro: string | undefined) => !filtro || estado === filtro || (filtro === 'PAUSED' && estado === 'DRAFT')

/** «Se enviaron 12 avisos: 3 de cumpleaños…», o que no había nada que enviar. */
export function resultadoDeEjecutar(r: { cumpleanos: number; porVencer: number; inactivos: number; vigilancia: number }): string {
  const partes = [
    [r.cumpleanos, 'de cumpleaños'],
    [r.porVencer, 'de membresía por vencer'],
    [r.inactivos, 'de cliente inactivo'],
    [r.vigilancia, 'a tu equipo'],
  ] as const
  const total = partes.reduce((n, [x]) => n + x, 0)
  if (!total) return 'Todo al día: no había avisos nuevos que enviar.'
  return `${total === 1 ? 'Se envió 1 aviso' : `Se enviaron ${total} avisos`}: ${partes.filter(([n]) => n).map(([n, t]) => `${n} ${t}`).join(', ')}.`
}

/** El primer instante del mes, con la hora del negocio. */
export const inicioDelMes = (ahora: Date, zona: string) => utcDesdeLocal(`${ymdEnTz(ahora, zona).slice(0, 7)}-01`, '00:00', zona)
