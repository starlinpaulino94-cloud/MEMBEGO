/**
 * EXCURSIONES · Reservas — NÚCLEO PURO (sin Prisma, sin red).
 *
 * Aquí vive la aritmética del dinero y la máquina de estados de la reserva.
 * Puro a propósito: el total de una reserva y el saldo pendiente son las dos
 * cifras que después mandan sobre las comisiones, y una cifra que no se puede
 * probar sin base de datos es una cifra en la que no se puede confiar.
 *
 * Dos reglas que no se negocian:
 * - Los PRECIOS nunca vienen del navegador. Estas funciones reciben los
 *   precios que el servidor leyó del catálogo (§57).
 * - Un pago no se borra: se ANULA con un movimiento nuevo. El saldo siempre
 *   sale de sumar los movimientos vivos, jamás de un contador guardado (§99).
 */

// ── Estados ──────────────────────────────────────────────────────────────────

export const ESTADOS_RESERVA = [
  'PENDIENTE',
  'CONFIRMADA',
  'PARCIALMENTE_PAGADA',
  'PAGADA',
  'COMPLETADA',
  'CANCELADA',
  'NO_SHOW',
] as const
export type EstadoReserva = (typeof ESTADOS_RESERVA)[number]

export const ESTADO_RESERVA_LABEL: Record<EstadoReserva, string> = {
  PENDIENTE: 'Pendiente',
  CONFIRMADA: 'Confirmada',
  PARCIALMENTE_PAGADA: 'Abonada',
  PAGADA: 'Pagada',
  COMPLETADA: 'Completada',
  CANCELADA: 'Cancelada',
  NO_SHOW: 'No se presentó',
}

export const TONO_RESERVA: Record<EstadoReserva, 'success' | 'warning' | 'neutral' | 'info' | 'danger'> = {
  PENDIENTE: 'warning',
  CONFIRMADA: 'info',
  PARCIALMENTE_PAGADA: 'warning',
  PAGADA: 'success',
  COMPLETADA: 'success',
  CANCELADA: 'neutral',
  NO_SHOW: 'danger',
}

/**
 * Estados CERRADOS: la reserva ya no se mueve sola. Un pago que llegue tarde
 * no puede resucitar una reserva cancelada ni «despagar» una completada.
 */
export const ESTADOS_CERRADOS: EstadoReserva[] = ['COMPLETADA', 'CANCELADA', 'NO_SHOW']

export const METODOS_PAGO = [
  'EFECTIVO',
  'TARJETA',
  'TRANSFERENCIA',
  'DEPOSITO',
  'LINK',
] as const
export type MetodoPago = (typeof METODOS_PAGO)[number]

export const METODO_PAGO_LABEL: Record<MetodoPago, string> = {
  EFECTIVO: 'Efectivo',
  TARJETA: 'Tarjeta',
  TRANSFERENCIA: 'Transferencia',
  DEPOSITO: 'Depósito',
  LINK: 'Enlace de pago',
}

// ── Numeración ───────────────────────────────────────────────────────────────

/** EXC-2026-000184: prefijo + año + correlativo de 6 dígitos (§17). */
export function numeroReserva(prefijo: string, anio: number, n: number): string {
  const p = (prefijo || 'EXC').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'EXC'
  return `${p}-${anio}-${String(Math.max(1, Math.trunc(n))).padStart(6, '0')}`
}

// ── Dinero ───────────────────────────────────────────────────────────────────

/** Redondeo a 2 decimales, siempre en el servidor. */
export function centavos(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100
}

export interface TotalesReserva {
  subtotal: number
  descuento: number
  impuestos: number
  total: number
}

/**
 * El total de la reserva a partir de los precios del CATÁLOGO. El descuento se
 * aplica antes del impuesto (se cobra impuesto sobre lo realmente cobrado) y
 * nunca deja el total en negativo: un descuento mayor que el subtotal deja la
 * reserva en cero, no en deuda de la empresa.
 */
export function calcularTotales(params: {
  adultos: number
  ninos: number
  precioAdulto: number
  precioNino: number | null
  descuento?: number
  impuestoPct?: number | null
}): TotalesReserva {
  const adultos = Math.max(0, Math.trunc(params.adultos || 0))
  const ninos = Math.max(0, Math.trunc(params.ninos || 0))
  // Sin precio de niño, el niño paga como adulto: es lo que hace el negocio
  // cuando la excursión no distingue, y cobrar 0 por descuido sería peor.
  const pNino = params.precioNino ?? params.precioAdulto

  const subtotal = centavos(adultos * params.precioAdulto + ninos * pNino)
  const descuento = Math.min(centavos(Math.max(0, params.descuento ?? 0)), subtotal)
  const base = centavos(subtotal - descuento)
  const pct = params.impuestoPct ?? 0
  const impuestos = pct > 0 ? centavos(base * (pct / 100)) : 0
  return { subtotal, descuento, impuestos, total: centavos(base + impuestos) }
}

export interface ReglaPrecioDinamico {
  diasSemana?: number[]
  horasSalida?: string[]
  precioAdulto: number
  precioNino: number | null
  precioResidente: number | null
  precioNinoResidente: number | null
}

/**
 * Resuelve el precio efectivo de una variante evaluando reglas dinámicas (ej. por día u hora).
 * Si esResidente es true, usa precios de residente cuando la regla los define;
 * si están vacíos (null), usa el precio base de la variante.
 * Retorna el precio base si ninguna regla coincide.
 */
export function calcularPrecioEfectivo(
  fecha: Date,
  hora: string | null,
  baseAdulto: number,
  baseNino: number | null,
  reglas: ReglaPrecioDinamico[] | null,
  esResidente: boolean = false,
  baseResidente: number | null = null,
  baseNinoResidente: number | null = null
): { precioAdulto: number; precioNino: number | null } {
  if (!reglas || reglas.length === 0) {
    if (esResidente && baseResidente != null) {
      return { precioAdulto: baseResidente, precioNino: baseNinoResidente != null ? baseNinoResidente : baseNino }
    }
    return { precioAdulto: baseAdulto, precioNino: baseNino }
  }

  // Mapeo ISO día semana (1=Lun...7=Dom) a JS Date (0=Dom...6=Sáb)
  const DIA_ISO_A_JS: Record<number, number> = { 1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 0 }
  const diaSemanaJS = fecha.getUTCDay()
  const diaISO = Object.entries(DIA_ISO_A_JS).find(([, v]) => v === diaSemanaJS)?.[0]
  const diaISONum = diaISO ? Number(diaISO) : null
  const horaNormalizada = hora ? hora.trim().slice(0, 5) : null

  for (const regla of reglas) {
    const cumpleDia = !regla.diasSemana || regla.diasSemana.length === 0 || (diaISONum !== null && regla.diasSemana.includes(diaISONum))
    const cumpleHora = !regla.horasSalida || regla.horasSalida.length === 0 || (horaNormalizada && regla.horasSalida.includes(horaNormalizada))

    if (cumpleDia && cumpleHora) {
      if (esResidente) {
        return {
          precioAdulto: regla.precioResidente ?? baseResidente ?? baseAdulto,
          precioNino: regla.precioNinoResidente ?? baseNinoResidente ?? regla.precioNino ?? baseNino,
        }
      }
      return {
        precioAdulto: regla.precioAdulto ?? baseAdulto,
        precioNino: regla.precioNino ?? baseNino,
      }
    }
  }

  if (esResidente && baseResidente != null) {
    return { precioAdulto: baseResidente, precioNino: baseNinoResidente != null ? baseNinoResidente : baseNino }
  }
  return { precioAdulto: baseAdulto, precioNino: baseNino }
}

export interface PagoVivo {
  monto: number
  estado: string
}

export interface SaldoReserva {
  pagado: number
  saldo: number
  /** true cuando ya no debe nada (incluye el total en cero). */
  liquidada: boolean
}

/** Suma SOLO los pagos vivos: un pago anulado deja de contar, no se borra. */
export function calcularSaldo(total: number, pagos: PagoVivo[]): SaldoReserva {
  const pagado = centavos(
    pagos.filter((p) => p.estado === 'REGISTRADO').reduce((suma, p) => suma + (p.monto || 0), 0)
  )
  const saldo = centavos(Math.max(0, total - pagado))
  return { pagado, saldo, liquidada: saldo <= 0 }
}

/**
 * El estado que le toca a la reserva según lo que lleva pagado. No decide
 * sobre reservas cerradas (canceladas, completadas, no-show): esas solo se
 * mueven a mano, y un pago tardío no puede resucitarlas.
 */
export function estadoPorPagos(
  estadoActual: EstadoReserva,
  total: number,
  pagado: number
): EstadoReserva {
  if (ESTADOS_CERRADOS.includes(estadoActual)) return estadoActual
  if (pagado <= 0) return estadoActual === 'CONFIRMADA' ? 'CONFIRMADA' : 'PENDIENTE'
  if (centavos(pagado) >= centavos(total)) return 'PAGADA'
  return 'PARCIALMENTE_PAGADA'
}

// ── Modificación y Reembolso ────────────────────────────────────────────────

export interface PoliticaReembolso {
  permitirReduccionPasajeros: boolean
  permitirCancelacion: boolean
  anticipacionMinimaHoras: number
  anticipacionCancelacionHoras: number
  penalizacionCancelacionPct: number
  permitirReembolsoTotal: boolean
  permitirReembolsoParcial: boolean
  tipoReembolso: 'COMPLETO' | 'PARCIAL' | 'CREDITO' | 'NINGUNO'
  horasLimiteReembolso: number
}

export const POLITICAS_REEMBOLSO_DEFAULT: PoliticaReembolso = {
  permitirReduccionPasajeros: true,
  permitirCancelacion: true,
  anticipacionMinimaHoras: 24,
  anticipacionCancelacionHoras: 48,
  penalizacionCancelacionPct: 0,
  permitirReembolsoTotal: true,
  permitirReembolsoParcial: true,
  tipoReembolso: 'COMPLETO',
  horasLimiteReembolso: 24,
}

export interface ResultadoModificacion {
  permitido: boolean
  razon: string | null
  nuevoTotal: number
  montoReembolso: number
  montoCobrar: number
}

/**
 * Determina si una reserva puede ser modificada por el cliente.
 * Compara la fecha/hora de la excursión contra el cutoff de anticipación.
 */
export function esModificable(
  fechaExcursion: Date,
  horaExcursion: string | null,
  ahora: Date,
  anticipacionMinHoras: number
): { modificable: boolean; horasRestantes: number } {
  const fechaBase = new Date(fechaExcursion)
  if (horaExcursion) {
    const [hh, mm] = horaExcursion.split(':').map(Number)
    fechaBase.setUTCHours(hh, mm, 0, 0)
  } else {
    fechaBase.setUTCHours(8, 0, 0, 0)
  }
  const horasRestantes = (fechaBase.getTime() - ahora.getTime()) / (1000 * 60 * 60)
  return {
    modificable: horasRestantes >= anticipacionMinHoras,
    horasRestantes: Math.round(horasRestantes * 10) / 10,
  }
}

/**
 * Calcula el resultado de modificar pasajeros en una reserva.
 * Retorna el nuevo total, monto a reembolsar o monto adicional a cobrar.
 */
export function calcularModificacion(params: {
  adultosOriginales: number
  ninosOriginales: number
  adultosNuevos: number
  ninosNuevos: number
  precioAdulto: number
  precioNino: number | null
  impuestoPct: number | null
  descuentoActual: number
  pagado: number
  politica: PoliticaReembolso
  horasRestantes: number
}): ResultadoModificacion {
  const { adultosOriginales, ninosOriginales, adultosNuevos, ninosNuevos } = params
  const totalNuevos = adultosNuevos + ninosNuevos
  const totalOriginales = adultosOriginales + ninosOriginales

  if (totalNuevos > totalOriginales) {
    return {
      permitido: false,
      razon: 'No se pueden agregar pasajeros. Crea una nueva reserva para pasajeros adicionales.',
      nuevoTotal: 0,
      montoReembolso: 0,
      montoCobrar: 0,
    }
  }

  if (totalNuevos === 0) {
    if (!params.politica.permitirCancelacion) {
      return {
        permitido: false,
        razon: 'Este negocio no permite cancelaciones.',
        nuevoTotal: 0,
        montoReembolso: 0,
        montoCobrar: 0,
      }
    }
    if (params.horasRestantes < params.politica.anticipacionCancelacionHoras) {
      return {
        permitido: false,
        razon: `Las cancelaciones requieren al menos ${params.politica.anticipacionCancelacionHoras} horas de anticipación.`,
        nuevoTotal: 0,
        montoReembolso: 0,
        montoCobrar: 0,
      }
    }
  } else {
    if (!params.politica.permitirReduccionPasajeros) {
      return {
        permitido: false,
        razon: 'Este negocio no permite reducir pasajeros.',
        nuevoTotal: 0,
        montoReembolso: 0,
        montoCobrar: 0,
      }
    }
    if (params.horasRestantes < params.politica.anticipacionMinimaHoras) {
      return {
        permitido: false,
        razon: `Las modificaciones requieren al menos ${params.politica.anticipacionMinimaHoras} horas de anticipación.`,
        nuevoTotal: 0,
        montoReembolso: 0,
        montoCobrar: 0,
      }
    }
  }

  const pNino = params.precioNino ?? params.precioAdulto
  const nuevoSubtotal = centavos(
    adultosNuevos * params.precioAdulto + ninosNuevos * pNino
  )
  const base = centavos(Math.max(0, nuevoSubtotal - params.descuentoActual))
  const pct = params.impuestoPct ?? 0
  const nuevosImpuestos = pct > 0 ? centavos(base * (pct / 100)) : 0
  const nuevoTotal = centavos(base + nuevosImpuestos)

  const diferencia = centavos(params.pagado - nuevoTotal)
  const montoReembolso = diferencia > 0 ? diferencia : 0
  const montoCobrar = diferencia < 0 ? Math.abs(diferencia) : 0

  let reembolsoFinal = montoReembolso
  if (reembolsoFinal > 0 && params.politica.penalizacionCancelacionPct > 0 && totalNuevos === 0) {
    reembolsoFinal = centavos(reembolsoFinal * (1 - params.politica.penalizacionCancelacionPct / 100))
  }

  if (reembolsoFinal > 0) {
    if (params.politica.tipoReembolso === 'NINGUNO') {
      return { permitido: true, razon: null, nuevoTotal, montoReembolso: 0, montoCobrar }
    }
    if (params.politica.tipoReembolso === 'CREDITO') {
      return {
        permitido: true,
        razon: 'El reembolso se otorga como crédito para futuras reservas.',
        nuevoTotal,
        montoReembolso: reembolsoFinal,
        montoCobrar,
      }
    }
    if (params.politica.tipoReembolso === 'PARCIAL' && !params.politica.permitirReembolsoParcial) {
      return { permitido: true, razon: null, nuevoTotal, montoReembolso: 0, montoCobrar }
    }
  }

  return { permitido: true, razon: null, nuevoTotal, montoReembolso: reembolsoFinal, montoCobrar }
}

// ── Validación ───────────────────────────────────────────────────────────────

function texto(v: unknown, max: number): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : ''
}

function entero(v: unknown, max: number): number {
  const s = typeof v === 'string' ? v.trim() : String(v ?? '')
  const n = Number(s)
  return Number.isInteger(n) && n >= 0 && n <= max ? n : 0
}

const FECHA_RE = /^\d{4}-\d{2}-\d{2}$/
export function normalizarHora(v: unknown): string | null {
  const s = texto(v, 8)
  const m = s.match(/^([01]?\d|2[0-3]):([0-5]\d)$/)
  if (!m) return null
  const hh = m[1].padStart(2, '0')
  const mm = m[2]
  return `${hh}:${mm}`
}

export interface ReservaDatos {
  fecha: Date
  hora: string | null
  adultos: number
  ninos: number
  descuento: number
  notas: string | null
  canal: string | null
  voucherAgencia: string | null
  hotelRecogida: string | null
  lobbyRecogida: string | null
  horaRecogida: string | null
  habitacion: string | null
  esResidente: boolean
}

/**
 * Lo que el navegador puede decidir de una reserva: cuándo, cuántos y las
 * notas. Los precios NO: esos los pone el servidor desde el catálogo.
 */
export function validarReserva(
  form: Record<string, unknown>,
  maxPasajeros: number = 500
): { ok: true; datos: ReservaDatos } | { ok: false; error: string } {
  const fechaS = texto(form.fecha, 10)
  if (!FECHA_RE.test(fechaS)) return { ok: false, error: 'Elige la fecha de la excursión.' }
  const fecha = new Date(`${fechaS}T12:00:00.000Z`)
  if (Number.isNaN(fecha.getTime())) return { ok: false, error: 'La fecha no es válida.' }

  const adultos = entero(form.adultos, maxPasajeros)
  const ninos = entero(form.ninos, maxPasajeros)
  if (adultos + ninos === 0) {
    return { ok: false, error: 'Una reserva necesita al menos un pasajero.' }
  }

  const descuento = Number(texto(form.descuento, 12) || '0')

  return {
    ok: true,
    datos: {
      fecha,
      hora: normalizarHora(form.hora),
      adultos,
      ninos,
      descuento: Number.isFinite(descuento) && descuento > 0 ? centavos(descuento) : 0,
      notas: texto(form.notas, 1000) || null,
      canal: texto(form.canal, 40) || null,
      voucherAgencia: texto(form.voucherAgencia, 60).toUpperCase() || null,
      hotelRecogida: texto(form.hotelRecogida, 120) || null,
      lobbyRecogida: texto(form.lobbyRecogida, 80) || null,
      horaRecogida: normalizarHora(form.horaRecogida),
      habitacion: texto(form.habitacion, 30) || null,
      esResidente: form.esResidente === 'true' || form.esResidente === true,
    },
  }
}

export interface PagoDatos {
  monto: number
  metodo: string
  referencia: string | null
  notas: string | null
}

/**
 * Un pago se valida contra el SALDO REAL, no contra lo que diga la pantalla.
 * Cobrar de más no es un abono: es un descuadre que después nadie sabe
 * explicar, así que se rechaza con el saldo exacto en el mensaje.
 */
export function validarPago(
  form: Record<string, unknown>,
  saldo: number
): { ok: true; datos: PagoDatos } | { ok: false; error: string } {
  const monto = centavos(Number(texto(form.monto, 12)))
  if (!Number.isFinite(monto) || monto <= 0) {
    return { ok: false, error: 'El monto del pago debe ser mayor que cero.' }
  }
  if (saldo <= 0) return { ok: false, error: 'Esta reserva ya está saldada.' }
  if (monto > centavos(saldo)) {
    return { ok: false, error: `El pago excede el saldo pendiente (${centavos(saldo)}).` }
  }
  const metodo = texto(form.metodo, 40).toUpperCase() || 'EFECTIVO'
  if (!(METODOS_PAGO as readonly string[]).includes(metodo)) {
    return { ok: false, error: `Método de pago no válido: ${metodo}. Use: ${METODOS_PAGO.join(', ')}.` }
  }
  return {
    ok: true,
    datos: {
      monto,
      metodo,
      referencia: texto(form.referencia, 120) || null,
      notas: texto(form.notas, 500) || null,
    },
  }
}

/** Mapeo ISO día semana (1=Lun...7=Dom) a JS Date (0=Dom...6=Sáb). */
export const DIA_ISO_A_JS: Record<number, number> = { 1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 0 }

export interface ExcursionParaDisponibilidad {
  capacidad: number | null
  tipoItem?: string | null
  horaSalida?: string | null
  horarios?: { id: string; diasSemana: number[]; horaSalida: string; cupo: number | null }[]
}

/**
 * Cupo que se asume cuando la excursión no declara capacidad.
 * Ver la nota en `validarDisponibilidad`: es una decisión de negocio abierta.
 */
export const CAPACIDAD_SIN_DECLARAR = 50

/** Valida disponibilidad de cupo para una fecha/hora dada. */
export function validarDisponibilidad(
  fecha: Date,
  hora: string | null,
  pasajeros: number,
  excursion: ExcursionParaDisponibilidad
): { ok: true; cupoDisponible: number } | { ok: false; error: string } {
  // PENDIENTE DE CONFIRMAR (regla comercial): qué hacer cuando la excursión no
  // declara capacidad. Antes se rechazaba la reserva; esta rama asume este
  // cupo. Asumir de más puede sobrevender; rechazar bloquea excursiones que el
  // operador no terminó de configurar. Queda con nombre y a la vista, no
  // escondido como un número suelto dentro de una condición.
  const capacidad =
    excursion.capacidad && excursion.capacidad > 0 ? excursion.capacidad : CAPACIDAD_SIN_DECLARAR

  // 1. Fecha >= hoy
  const hoy = new Date()
  hoy.setHours(0, 0, 0, 0)
  const fechaDate = new Date(fecha)
  fechaDate.setHours(0, 0, 0, 0)
  if (fechaDate < hoy) return { ok: false, error: 'La fecha no puede ser anterior a hoy.' }

  const esPaseDia = excursion.tipoItem === 'PASE_DIA'

  // Extraer día de la semana a partir de la fecha (usar getUTCDay() si fue parseada en UTC)
  const diaSemanaJS = fecha.getUTCDay() // 0=Dom...6=Sáb
  const diaISO = Object.entries(DIA_ISO_A_JS).find(([, v]) => v === diaSemanaJS)?.[0]
  const diaISONum = diaISO ? Number(diaISO) : null

  if (esPaseDia) {
    // Para PASE_DIA: No requiere hora fija de salida
    // Si tiene horarios configurados con días de operación, validar el día
    if (excursion.horarios && excursion.horarios.length > 0) {
      const operaEnDia = excursion.horarios.some((h) => {
        const dias = Array.isArray(h.diasSemana) ? h.diasSemana.map(Number) : []
        return dias.length === 0 || (diaISONum !== null && dias.includes(diaISONum))
      })
      if (!operaEnDia) {
        return { ok: false, error: 'El pase de día no opera en el día seleccionado.' }
      }
    }
    return { ok: true, cupoDisponible: capacidad }
  }

  // 2. Hora requerida
  if (!hora) return { ok: false, error: 'Debes seleccionar una hora de salida.' }

  const horaNormalizada = hora.trim().slice(0, 5)

  // Si no hay horarios definidos pero la excursión tiene horaSalida directa:
  const effectiveHorarios =
    excursion.horarios && excursion.horarios.length > 0
      ? excursion.horarios
      : excursion.horaSalida
        ? [
            {
              id: 'default',
              diasSemana: [1, 2, 3, 4, 5, 6, 7],
              horaSalida: excursion.horaSalida,
              cupo: null,
            },
          ]
        : []

  // 3. Buscar horario que coincida con día de la semana y hora
  const horario = effectiveHorarios.find((h) => {
    const horaH = (h.horaSalida || '').trim().slice(0, 5)
    if (horaH !== horaNormalizada) return false
    const dias = Array.isArray(h.diasSemana) ? h.diasSemana.map(Number) : []
    return dias.length === 0 || (diaISONum !== null && dias.includes(diaISONum))
  })

  if (!horario && effectiveHorarios.length > 0) {
    return { ok: false, error: 'La excursión no opera en el día seleccionado o para la hora indicada.' }
  }

  // 4. Validar que la hora seleccionada no haya pasado si la fecha es hoy
  const hoyStr = hoy.toISOString().split('T')[0]
  const fechaStr = fecha.toISOString().split('T')[0]
  if (fechaStr === hoyStr) {
    const [hStr, mStr] = horaNormalizada.split(':')
    const ahora = new Date()
    const horaNum = Number(hStr || 0)
    const minNum = Number(mStr || 0)
    const salidaHoy = new Date()
    salidaHoy.setHours(horaNum, minNum, 0, 0)
    if (salidaHoy.getTime() < ahora.getTime()) {
      return { ok: false, error: 'La hora seleccionada para el día de hoy ya ha pasado.' }
    }
  }

  // 5. Cupo. OJO: esta función es PURA y no consulta la base, así que aquí no
  //    se puede saber el cupo real. El cupo de verdad —capacidad menos
  //    reservas vivas, y el `cupo` propio del horario— lo valida la acción del
  //    servidor, que sí puede contar. Ese reparto no se toca aquí.

  return { ok: true, cupoDisponible: capacidad }
}
