import type { CampanaCanal, CampanaDirigidaEstado } from '@prisma/client'
import { utcDesdeLocal, ymdEnTz } from '@/modules/citas/disponibilidad'
import { usos, type Sello } from '@/modules/admin/clientela/nucleo'
import { enFrase } from '@/modules/admin/diario/nucleo'
import { TRIGGER_LABEL } from '@/modules/growth/reglas'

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

// ── Invita y gana ──────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Los pasos del embudo, en orden y con el nombre del hecho que los anota. */
export const PASOS_DEL_ENLACE = [
  ['COMPARTIDA', 'Compartidas'],
  ['ENLACE_ABIERTO', 'Abrieron el enlace'],
  ['LANDING_VISTA', 'Vieron la página'],
  ['REGISTRO_INICIADO', 'Empezaron el registro'],
  ['REGISTRO_COMPLETADO', 'Se registraron'],
  ['PREMIO_RECLAMADO', 'Reclamaron premio'],
  ['MEMBRESIA_ADQUIRIDA', 'Adquirieron membresía'],
  ['PRIMER_CANJE', 'Primer canje'],
] as const

/** «48 %», o una raya cuando no hay de qué sacarla: 0 de 0 no es cero por ciento. */
export const tasa = (parte: number, de: number) => (de > 0 ? `${Math.round((parte / de) * 100)} %` : '—')

/** «Meta de 3 amigos, gana lavado gratis». */
export const metaDeInvitacion = (meta: number, premio?: string | null) => [`Meta de ${meta} ${meta === 1 ? 'amigo' : 'amigos'}`, premio?.trim() ? `gana ${enFrase(premio.trim())}` : null].filter(Boolean).join(', ')

const HECHOS_DEL_REFERIDO: Record<string, string> = {
  LINK: 'Creó su enlace',
  SHARE: 'Compartió su enlace',
  CLICK: 'Abrieron su enlace',
  REGISTRO_INICIADO: 'Alguien empezó el registro',
  REGISTRO: 'Logró un registro',
  VERIFICADO: 'Su invitado verificó el correo',
  MEMBRESIA: 'Su invitado activó una membresía',
  COMPRA: 'Su invitado compró',
  RECOMPENSA: 'Premio entregado',
  FRAUDE: 'Intento bloqueado',
  REGISTRO_GLOBAL: 'Logró un registro en MembeGo',
  MEMBRESIA_GLOBAL: 'Su invitado activó una membresía',
}
export const hechoDelReferido = (tipo: string) => HECHOS_DEL_REFERIDO[tipo] ?? 'Movimiento'

const CANALES_DE_COMPARTIR: Record<string, string> = { native: 'Menú de compartir', copy: 'Enlace copiado', qr: 'Código QR', whatsapp: 'WhatsApp', telegram: 'Telegram', facebook: 'Facebook', instagram: 'Instagram', x: 'X', email: 'Correo', sms: 'SMS', directo: 'Directo' }
export const canalDeCompartir = (canal: string) => CANALES_DE_COMPARTIR[canal] ?? canal

/** Los últimos 30 días seguidos, también los que no tuvieron nada: sin los ceros, un solo día parecía el mes entero. */
export function treintaDias(registros: readonly { dia: string; registros: number }[], ahora: Date): { texto: string; pie: string; n: number }[] {
  const fmt = new Intl.DateTimeFormat('es-DO', { timeZone: 'America/Santo_Domingo', day: '2-digit', month: 'short' })
  const n = new Map(registros.map((r) => [r.dia, r.registros]))
  return Array.from({ length: 30 }, (_, i) => {
    const dia = fmt.format(new Date(ahora.getTime() - (29 - i) * 86_400_000))
    // Con treinta columnas los números de abajo se montarían: se escribe uno de cada cinco, y todos están en «Ver los datos».
    return { texto: dia.replace('-', ' '), pie: i % 5 === 4 ? String(Number.parseInt(dia, 10)) : '', n: n.get(dia) ?? 0 }
  })
}

// ── Reglas de recompensa ───────────────────────────────────────────────────────────────────────────────────────────────────

const PARA_QUIEN: Record<string, string> = { REFERENTE: 'para quien invita', REFERIDO: 'para el invitado', AMBOS: 'para ambos' }
const cantidad = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 })
function premioDicho(tipo: string, valor: number, promocion?: string | null): string {
  switch (tipo) {
    case 'PUNTOS':
      return `${cantidad(valor)} ${valor === 1 ? 'punto' : 'puntos'}`
    case 'CREDITOS':
      return `RD$${cantidad(valor)} de crédito`
    case 'BENEFICIO':
      return promocion ?? 'un beneficio digital'
    case 'LAVADOS_GRATIS':
      return `${cantidad(valor)} ${valor === 1 ? 'uso gratis' : 'usos gratis'}`
    case 'DESCUENTO_PORCENTAJE':
      return `${cantidad(valor)} % de descuento`
    default:
      return `RD$${cantidad(valor)} de descuento`
  }
}
/** «Se registra: 50 puntos para el invitado». */
export function reglaDicha(r: { trigger: string; valorCondicion: number; beneficiario: string; recompensaTipo: string; recompensaValor: number; recompensaPromocion?: string | null }): string {
  const cuando = r.trigger === 'N_REFERIDOS' ? `Trae ${r.valorCondicion} ${r.valorCondicion === 1 ? 'referido' : 'referidos'}` : (TRIGGER_LABEL[r.trigger as keyof typeof TRIGGER_LABEL] ?? r.trigger)
  return `${cuando}: ${premioDicho(r.recompensaTipo, r.recompensaValor, r.recompensaPromocion)} ${PARA_QUIEN[r.beneficiario] ?? ''}`.trim()
}
export const premioPorCantidadDicho = (r: { valorCondicion: number; tipoRecompensa: string; valorRecompensa: number }) => `Cada ${r.valorCondicion} ${r.valorCondicion === 1 ? 'referido' : 'referidos'}: ${premioDicho(r.tipoRecompensa, r.valorRecompensa)}`
export const selloActiva = (activa: boolean): Sello => (activa ? { texto: 'Activa', tono: 'success' } : { texto: 'Pausada', tono: 'secondary' })

// ── Ruleta ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** «Sale 7 de cada 100 veces»: su peso entre los de todos los premios encendidos, que es como sortea el servidor. */
export function cuantoSale(peso: number, encendido: boolean, total: number): string {
  if (!encendido) return 'No sale: está apagado'
  const de100 = (peso / Math.max(total, 1)) * 100
  return de100 > 0 && de100 < 1 ? 'Sale menos de 1 de cada 100 veces' : `Sale ${Math.round(de100)} de cada 100 veces`
}

// ── Regalos ────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export const TIPOS_DE_REGALO = [
  ['TRANSFERENCIA_USOS', 'Transferencia de usos'],
  ['REGALO_COMPRA', 'Promoción regalada'],
  ['REGALO_MEMBRESIA', 'Membresía regalada'],
] as const
const SELLO_DE_REGALO: Record<string, Sello> = {
  PENDIENTE: { texto: 'Pendiente', tono: 'warning' },
  ACEPTADO: { texto: 'Aceptado', tono: 'success' },
  RECHAZADO: { texto: 'Rechazado', tono: 'destructive' },
  EXPIRADO: { texto: 'Expirado', tono: 'secondary' },
  CANCELADO: { texto: 'Cancelado', tono: 'destructive' },
}
export const ESTADOS_DE_REGALO = Object.entries(SELLO_DE_REGALO).map(([v, s]) => [v, s.texto] as const)
/** «Pendiente» a secas no dice si falta cobrar o que la otra persona responda: lo primero es trabajo del negocio. */
export const selloDeRegalo = (estado: string, espera: 'PAGO' | 'RESPUESTA' | null): Sello => (estado === 'PENDIENTE' && espera === 'PAGO' ? { texto: 'Por cobrar', tono: 'warning' } : (SELLO_DE_REGALO[estado] ?? { texto: estado, tono: 'secondary' }))
export const queSeRegalo = (r: { tipo: string; usos: number; beneficio: string }) => (r.tipo === 'TRANSFERENCIA_USOS' ? `Transfirió ${usos(r.usos)} de ${r.beneficio}` : `Regaló ${r.beneficio}`)
export const SELLO_DE_GIFT_CARD: Record<string, Sello> = {
  PENDIENTE_PAGO: { texto: 'Por pagar', tono: 'warning' },
  ACTIVA: { texto: 'Activa', tono: 'success' },
  AGOTADA: { texto: 'Agotada', tono: 'secondary' },
  CANCELADA: { texto: 'Cancelada', tono: 'destructive' },
}
