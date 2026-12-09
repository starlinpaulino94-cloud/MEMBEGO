/**
 * REGLAS DE DESBLOQUEO — parte PURA (sin base de datos).
 *
 * «Cuando el cliente [evento] la promoción A, el sistema [acción] la promoción
 * B». Aquí viven los catálogos de eventos y acciones, la validación de lo que
 * escribe el admin, la decisión de si un canje dispara una regla, y la frase
 * en lenguaje llano que se muestra en la pantalla.
 *
 * Nada de esto depende del TIPO de promoción (descuento, 2x1, regalo…): A y B
 * son promociones normales de la empresa.
 */

export const EVENTOS = ['ADQUIERE', 'PRIMER_CANJE', 'N_CANJES', 'AGOTA_USOS', 'VENCE_SIN_USAR'] as const
export type EventoDesbloqueo = (typeof EVENTOS)[number]

export const ACCIONES = ['ENTREGAR', 'HABILITAR'] as const
export type AccionDesbloqueo = (typeof ACCIONES)[number]

export const ESTADOS_DESBLOQUEO = [
  'PENDIENTE',
  'PROCESANDO',
  'ENTREGADO',
  'HABILITADO',
  'USADO',
  'VENCIDO',
  'ERROR',
] as const
export type EstadoDesbloqueo = (typeof ESTADOS_DESBLOQUEO)[number]

export const ETIQUETA_EVENTO: Record<EventoDesbloqueo, string> = {
  ADQUIERE: 'adquiere',
  PRIMER_CANJE: 'canjea por primera vez',
  N_CANJES: 'canjea varias veces',
  AGOTA_USOS: 'agota todos los usos de',
  VENCE_SIN_USAR: 'deja vencer sin usar',
}

export const ETIQUETA_ACCION: Record<AccionDesbloqueo, string> = {
  ENTREGAR: 'le entrega activa, con su QR,',
  HABILITAR: 'le habilita para que pueda adquirir',
}

/** Eventos que hoy dispara el motor. El resto se activa en una fase posterior. */
export const EVENTOS_DISPONIBLES: readonly EventoDesbloqueo[] = [
  'ADQUIERE',
  'PRIMER_CANJE',
  'N_CANJES',
  'AGOTA_USOS',
  'VENCE_SIN_USAR',
]

/** Cuántos días hacia atrás mira el barrido de «vence sin usar». */
export const DIAS_MIRADA_VENCIMIENTO = 60

/**
 * ¿Esta compra venció sin que el cliente la usara ni una vez?
 *
 * El vencimiento de las compras es PEREZOSO: solo se marca EXPIRADA cuando
 * alguien la escanea. Una compra que nadie volvió a tocar sigue ACTIVA con la
 * fecha pasada, y es justo la del cliente que no volvió, así que se decide por
 * la fecha y no por el estado.
 */
export function esVencidaSinUsar(
  compra: {
    estado: string
    fechaVencimiento: Date | null
    usosIncluidos: number
    usosRestantes: number
  },
  ahora: Date = new Date()
): boolean {
  if (compra.estado !== 'ACTIVA' && compra.estado !== 'EXPIRADA') return false
  if (compra.fechaVencimiento === null) return false
  if (compra.fechaVencimiento.getTime() >= ahora.getTime()) return false
  return compra.usosRestantes === compra.usosIncluidos
}
/** Acciones que hoy resuelve el motor. */
export const ACCIONES_DISPONIBLES: readonly AccionDesbloqueo[] = ['ENTREGAR', 'HABILITAR']

/** Visibilidad que tiene una promoción que solo se ve y se compra tras desbloquearla. */
export const VISIBILIDAD_DESBLOQUEO = 'desbloqueo'

/** ¿Sigue vigente un desbloqueo habilitado? Sin fecha de fin no vence. */
export function desbloqueoVigente(venceAt: Date | null, ahora: Date = new Date()): boolean {
  return venceAt === null || venceAt.getTime() > ahora.getTime()
}

/** Precio que paga quien desbloqueó: el especial de la regla, o el normal. */
export function precioConDesbloqueo(precioNormal: number | null, precioEspecial: number | null): number {
  return precioEspecial !== null ? precioEspecial : (precioNormal ?? 0)
}

export const MAX_RETRASO_DIAS = 365
export const MAX_PLAZO_DIAS = 3650
export const MAX_N_CANJES = 100

export interface EntradaRegla {
  nombre: string
  origenPromocionId: string
  destinoPromocionId: string
  evento: string
  eventoN?: number | null
  accion: string
  retrasoDias?: number | null
  plazoDias?: number | null
  precioEspecial?: number | null
  cupoMaximo?: number | null
}

export interface ReglaNormalizada {
  nombre: string
  origenPromocionId: string
  destinoPromocionId: string
  evento: EventoDesbloqueo
  eventoN: number
  accion: AccionDesbloqueo
  retrasoDias: number
  plazoDias: number | null
  precioEspecial: number | null
  cupoMaximo: number | null
}

function entero(v: number | null | undefined): number | null {
  if (v === null || v === undefined || Number.isNaN(v)) return null
  return Math.trunc(v)
}

/** Valida y normaliza lo que llega del formulario. Devuelve el primer error. */
export function normalizarRegla(
  e: EntradaRegla
): { ok: true; regla: ReglaNormalizada } | { ok: false; error: string } {
  const nombre = e.nombre.trim()
  if (nombre.length < 3) return { ok: false, error: 'Ponle un nombre de al menos 3 letras.' }
  if (nombre.length > 120) return { ok: false, error: 'El nombre es demasiado largo.' }

  if (!e.origenPromocionId) return { ok: false, error: 'Elige la promoción de origen.' }
  if (!e.destinoPromocionId) return { ok: false, error: 'Elige la promoción que se desbloquea.' }
  if (e.origenPromocionId === e.destinoPromocionId) {
    return { ok: false, error: 'La promoción que se desbloquea no puede ser la misma de origen.' }
  }

  if (!(EVENTOS as readonly string[]).includes(e.evento)) {
    return { ok: false, error: 'Elige cuándo se dispara la regla.' }
  }
  if (!(ACCIONES as readonly string[]).includes(e.accion)) {
    return { ok: false, error: 'Elige qué hace la regla.' }
  }
  const evento = e.evento as EventoDesbloqueo
  const accion = e.accion as AccionDesbloqueo
  if (!EVENTOS_DISPONIBLES.includes(evento)) {
    return { ok: false, error: 'Ese disparador todavía no está disponible.' }
  }
  if (!ACCIONES_DISPONIBLES.includes(accion)) {
    return { ok: false, error: 'Esa acción todavía no está disponible.' }
  }

  let eventoN = entero(e.eventoN) ?? 1
  if (evento === 'N_CANJES') {
    if (eventoN < 2 || eventoN > MAX_N_CANJES) {
      return { ok: false, error: `Indica cuántos canjes disparan la regla (de 2 a ${MAX_N_CANJES}).` }
    }
  } else {
    eventoN = 1
  }

  const retrasoDias = entero(e.retrasoDias) ?? 0
  if (retrasoDias < 0 || retrasoDias > MAX_RETRASO_DIAS) {
    return { ok: false, error: `La espera debe estar entre 0 y ${MAX_RETRASO_DIAS} días.` }
  }

  const plazoDias = entero(e.plazoDias)
  if (plazoDias !== null && (plazoDias < 1 || plazoDias > MAX_PLAZO_DIAS)) {
    return { ok: false, error: `El plazo debe estar entre 1 y ${MAX_PLAZO_DIAS} días.` }
  }

  const cupoMaximo = entero(e.cupoMaximo)
  if (cupoMaximo !== null && cupoMaximo < 1) {
    return { ok: false, error: 'El tope de clientes debe ser de al menos 1.' }
  }

  let precioEspecial: number | null = null
  if (e.precioEspecial !== null && e.precioEspecial !== undefined) {
    if (!Number.isFinite(e.precioEspecial) || e.precioEspecial < 0) {
      return { ok: false, error: 'El precio especial no es válido.' }
    }
    precioEspecial = Math.round(e.precioEspecial * 100) / 100
  }
  // El precio especial solo tiene sentido cuando la promoción se compra.
  if (accion === 'ENTREGAR') precioEspecial = null

  return {
    ok: true,
    regla: {
      nombre,
      origenPromocionId: e.origenPromocionId,
      destinoPromocionId: e.destinoPromocionId,
      evento,
      eventoN,
      accion,
      retrasoDias,
      plazoDias,
      precioEspecial,
      cupoMaximo,
    },
  }
}

/**
 * ¿Este canje dispara una regla con este evento?
 *
 * `usados` = canjes ya hechos de la compra (incluye el que acaba de ocurrir);
 * `restantes` = usos que quedan.
 */
export function eventoCoincide(
  regla: { evento: string; eventoN: number },
  situacion: { usados: number; restantes: number }
): boolean {
  switch (regla.evento) {
    case 'PRIMER_CANJE':
      return situacion.usados === 1
    case 'N_CANJES':
      return situacion.usados === regla.eventoN
    case 'AGOTA_USOS':
      return situacion.restantes <= 0
    default:
      return false
  }
}

/** Cuándo toca resolver un desbloqueo, dado el retraso de la regla. */
export function programarPara(ahora: Date, retrasoDias: number): Date {
  return new Date(ahora.getTime() + retrasoDias * 24 * 60 * 60 * 1000)
}

/** Fin del plazo para usar lo desbloqueado, o null si no hay plazo. */
export function vencimientoDesbloqueo(desde: Date, plazoDias: number | null): Date | null {
  if (plazoDias === null) return null
  return new Date(desde.getTime() + plazoDias * 24 * 60 * 60 * 1000)
}

/**
 * Minutos tras los cuales un desbloqueo en PROCESANDO se da por caído. Quien lo
 * reclama lo resuelve en segundos (el cron entero tiene 60 s), así que pasado
 * este margen nadie lo está entregando: se cayó a mitad.
 */
export const MINUTOS_PROCESANDO_ATASCADO = 15

/** Los PROCESANDO tocados por última vez ANTES de este instante están caídos. */
export function limiteProcesandoAtascado(ahora: Date): Date {
  return new Date(ahora.getTime() - MINUTOS_PROCESANDO_ATASCADO * 60 * 1000)
}

/**
 * Qué hacer con la compra de una ENTREGA al resolver un desbloqueo, que puede
 * ser un reintento de uno que se cayó a mitad:
 *  · CREAR   — nunca llegó a crearse la compra.
 *  · ACTIVAR — se creó pero quedó SOLICITADA: falta activarla.
 *  · CERRAR  — el cliente YA la tiene (activa, o incluso usada o vencida desde
 *              entonces): solo falta anotar el desbloqueo como entregado.
 *              Volver a crearla sería regalar dos veces.
 *  · FALLAR  — la compra terminó cancelada o rechazada: no se entregó.
 */
export function decidirEntregaRetomada(
  estadoCompra: string | null
): 'CREAR' | 'ACTIVAR' | 'CERRAR' | 'FALLAR' {
  if (estadoCompra === null) return 'CREAR'
  if (estadoCompra === 'SOLICITADA') return 'ACTIVAR'
  if (estadoCompra === 'ACTIVA' || estadoCompra === 'CONSUMIDA' || estadoCompra === 'EXPIRADA') {
    return 'CERRAR'
  }
  return 'FALLAR'
}

/** La frase en lenguaje llano que resume una regla. */
export function describirRegla(r: {
  origenTitulo: string
  destinoTitulo: string
  evento: string
  eventoN: number
  accion: string
  retrasoDias: number
  plazoDias: number | null
  precioEspecial?: number | null
}): string {
  const ev =
    r.evento === 'N_CANJES'
      ? `canjea ${r.eventoN} veces`
      : (ETIQUETA_EVENTO[r.evento as EventoDesbloqueo] ?? r.evento)
  const ac = ETIQUETA_ACCION[r.accion as AccionDesbloqueo] ?? r.accion
  const cuando =
    r.retrasoDias === 0
      ? 'de inmediato'
      : `${r.retrasoDias} ${r.retrasoDias === 1 ? 'día' : 'días'} después`
  const dias = r.plazoDias === null ? '' : `${r.plazoDias} ${r.plazoDias === 1 ? 'día' : 'días'}`
  const habilita = r.accion === 'HABILITAR'
  const plazo =
    r.plazoDias === null ? '' : `, con ${dias} para ${habilita ? 'adquirirla' : 'usarla'}`
  const precio =
    habilita && r.precioEspecial != null ? ` a RD$${r.precioEspecial.toLocaleString('es-DO')}` : ''
  return `Cuando el cliente ${ev} «${r.origenTitulo}», ${cuando} el sistema ${ac} «${r.destinoTitulo}»${precio}${plazo}.`
}

/**
 * ¿Agregar una regla origen→destino cierra un ciclo con las existentes?
 * Un ciclo (A→B y B→A) no es infinito —cada regla dispara una vez por cliente—,
 * pero casi siempre es un error de configuración, así que se avisa.
 */
export function cierraCiclo(
  existentes: ReadonlyArray<{ origen: string; destino: string }>,
  nueva: { origen: string; destino: string }
): boolean {
  const vistos = new Set<string>()
  const pila = [nueva.destino]
  while (pila.length) {
    const actual = pila.pop() as string
    if (actual === nueva.origen) return true
    if (vistos.has(actual)) continue
    vistos.add(actual)
    for (const r of existentes) if (r.origen === actual) pila.push(r.destino)
  }
  return false
}
