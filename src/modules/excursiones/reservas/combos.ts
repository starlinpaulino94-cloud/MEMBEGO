/**
 * EXCURSIONES · Combos e itinerarios — NÚCLEO PURO (sin Prisma, sin red).
 *
 * Qué días coinciden, en qué orden caben las actividades y si un combo tiene
 * sitio. Vive aparte de `nucleo.ts` porque solo lo necesitan las pantallas que
 * arman un combo: así las demás (carrito, boletos, liquidaciones…) no lo
 * descargan.
 */

import { CAPACIDAD_SIN_DECLARAR, DIA_ISO_A_JS, validarDisponibilidad, type ExcursionParaDisponibilidad } from './nucleo'

/** Convierte una hora en formato "HH:mm" a minutos desde las 00:00 */
export function minutosDesdeMedianoche(hora: string): number {
  if (!hora || !hora.includes(':')) return 0
  const [h, m] = hora.trim().slice(0, 5).split(':').map((x) => parseInt(x, 10) || 0)
  return h * 60 + m
}

/** Convierte minutos desde las 00:00 a formato "HH:mm" */
export function formatoMinutosAHora(minutos: number): string {
  const norm = ((minutos % 1440) + 1440) % 1440
  const h = Math.floor(norm / 60)
  const m = norm % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

/**
 * Calcula la intersección estricta de días de la semana (1..7) entre múltiples actividades.
 * Todas las actividades del combo deben operar en esos días.
 */
export function diasComunesCombo(
  actividades: {
    horarios?: { diasSemana: number[] }[]
    horaSalida?: string | null
  }[]
): number[] {
  if (!actividades || actividades.length === 0) return [1, 2, 3, 4, 5, 6, 7]

  const setsDeDias: Set<number>[] = actividades.map((act) => {
    const conjunto = new Set<number>()
    if (act.horarios && act.horarios.length > 0) {
      for (const h of act.horarios) {
        const dias = Array.isArray(h.diasSemana) ? h.diasSemana : []
        if (dias.length === 0) {
          ;[1, 2, 3, 4, 5, 6, 7].forEach((d) => conjunto.add(d))
        } else {
          dias.forEach((d) => conjunto.add(Number(d)))
        }
      }
    } else {
      // Si no tiene horarios pero existe la actividad, asumimos todos los días
      ;[1, 2, 3, 4, 5, 6, 7].forEach((d) => conjunto.add(d))
    }
    return conjunto
  })

  // Intersección de todos los conjuntos
  const primerSet = setsDeDias[0] || new Set([1, 2, 3, 4, 5, 6, 7])
  const comunes = Array.from(primerSet).filter((dia) =>
    setsDeDias.every((s) => s.has(dia))
  )

  return comunes.sort((a, b) => a - b)
}

export interface ActividadParaItinerario {
  id?: string
  nombre: string
  tipoItem?: string | null
  horaSalida?: string | null
  duracionMin?: number | null
  horaRegreso?: string | null
  horarios?: { id?: string; horaSalida: string; cupo?: number | null; diasSemana?: number[] }[]
  permitirSolapamiento?: boolean
  horarioFijo?: string[] | null
}

export interface BloqueItinerario {
  id?: string
  nombre: string
  inicio: string
  fin: string
  duracionMin: number
  permitirSolapamiento?: boolean
}

/**
 * Valida que las actividades del combo no se solapen en sus horas dentro del mismo día.
 * Las actividades de tipo PASE_DIA (acceso libre) no generan conflicto de solapamiento.
 * Ordena cronológicamente las actividades y verifica que inicio(i+1) >= fin(i).
 */
export function validarItinerarioCombo(
  actividades: ActividadParaItinerario[]
): { ok: boolean; itinerario: BloqueItinerario[]; error?: string } {
  if (actividades.length === 0) {
    return { ok: true, itinerario: [] }
  }

  // Filtrar exclusivamente las actividades que tienen horario/turnos programados
  const actividadesConHorario = actividades.filter((a) => a.tipoItem !== 'PASE_DIA')

  // Si no hay actividades con horario, no hay solapamiento de horas
  if (actividadesConHorario.length === 0) {
    return { ok: true, itinerario: [] }
  }

  if (actividadesConHorario.length === 1) {
    const a = actividadesConHorario[0]
    const inicio = (a.horaSalida || '09:00').trim().slice(0, 5)
    const duracion = a.duracionMin && a.duracionMin > 0 ? a.duracionMin : 120
    const fin =
      a.horaRegreso?.trim().slice(0, 5) ||
      formatoMinutosAHora(minutosDesdeMedianoche(inicio) + duracion)
    return {
      ok: true,
      itinerario: [
        {
          id: a.id,
          nombre: a.nombre,
          inicio,
          fin,
          duracionMin: duracion,
        },
      ],
    }
  }

  // Mapear con horas y minutos normalizados (calculando el fin dinámicamente según inicio + duración)
  const bloques: BloqueItinerario[] = actividadesConHorario.map((a) => {
    const inicio = (a.horaSalida || '09:00').trim().slice(0, 5)
    const duracion = a.duracionMin && a.duracionMin > 0 ? a.duracionMin : 120
    const fin = formatoMinutosAHora(minutosDesdeMedianoche(inicio) + duracion)

    return {
      id: a.id,
      nombre: a.nombre,
      inicio,
      fin,
      duracionMin: duracion,
      permitirSolapamiento: a.permitirSolapamiento,
    }
  })

  // Ordenar cronológicamente por hora de inicio
  bloques.sort((a, b) => minutosDesdeMedianoche(a.inicio) - minutosDesdeMedianoche(b.inicio))

  // Verificar solapamientos entre actividades consecutivas
  for (let i = 0; i < bloques.length - 1; i++) {
    const actual = bloques[i]
    const siguiente = bloques[i + 1]

    const finActualMin = minutosDesdeMedianoche(actual.fin)
    const inicioSiguienteMin = minutosDesdeMedianoche(siguiente.inicio)

    if (inicioSiguienteMin < finActualMin) {
      // Si cualquiera de los dos permite solapamiento, no es error
      if (actual.permitirSolapamiento || siguiente.permitirSolapamiento) {
        continue
      }
      return {
        ok: false,
        error: `Conflicto de horario: "${actual.nombre}" termina a las ${actual.fin} y "${siguiente.nombre}" inicia a las ${siguiente.inicio}. Las actividades del mismo día no deben solaparse.`,
        itinerario: bloques,
      }
    }
  }

  return { ok: true, itinerario: bloques }
}

export interface AutoResolucionItinerarioResult {
  ok: boolean
  horariosAsignados: Record<string, string>
  itinerario: BloqueItinerario[]
  ajustes: string[]
  error?: string
}

/**
 * Auto-resuelve y sincroniza automáticamente los horarios de las actividades de un combo
 * para eliminar solapamientos, eligiendo el horario disponible más cercano compatible.
 */
export function autoResolverItinerarioCombo(
  actividades: ActividadParaItinerario[],
  // Se recibe y NO se usa: la resolución automática reordena el itinerario
  // entero, sin anclar la actividad que el usuario acabara de tocar. El guion
  // bajo lo dice en el nombre en vez de dejar creer que se respeta.
  _actividadModificadaId?: string
): AutoResolucionItinerarioResult {
  if (actividades.length === 0) {
    return { ok: true, horariosAsignados: {}, itinerario: [], ajustes: [] }
  }

  const horariosAsignados: Record<string, string> = {}
  const ajustes: string[] = []

  // Inicializar con la horaSalida actual o el primer horario disponible de cada actividad
  for (const act of actividades) {
    const actId = act.id || act.nombre
    const horaActual =
      act.horaSalida ||
      (act.horarios && act.horarios.length > 0 ? act.horarios[0].horaSalida : '09:00')
    horariosAsignados[actId] = horaActual.trim().slice(0, 5)
  }

  // Si solo hay una actividad, no hay cruces
  if (actividades.length === 1) {
    const valid = validarItinerarioCombo(
      actividades.map((a) => ({
        ...a,
        horaSalida: horariosAsignados[a.id || a.nombre],
      }))
    )
    return {
      ok: valid.ok,
      horariosAsignados,
      itinerario: valid.itinerario,
      ajustes: [],
      error: valid.ok ? undefined : valid.error,
    }
  }

  // Intentar validar primero con la configuración actual
  const actualValidation = validarItinerarioCombo(
    actividades.map((a) => ({
      ...a,
      horaSalida: horariosAsignados[a.id || a.nombre],
    }))
  )

  if (actualValidation.ok) {
    return {
      ok: true,
      horariosAsignados,
      itinerario: actualValidation.itinerario,
      ajustes: [],
    }
  }

  // Si hay solapamiento, ordenar las actividades por la hora deseada actual
  const actsOrdenadas = [...actividades].sort((a, b) => {
    const hA = minutosDesdeMedianoche(horariosAsignados[a.id || a.nombre] || '09:00')
    const hB = minutosDesdeMedianoche(horariosAsignados[b.id || b.nombre] || '09:00')
    return hA - hB
  })

  // Recorrer secuencialmente y ajustar hacia adelante
  let prevFinMin = 0
  let prevNombre = ''

  for (let i = 0; i < actsOrdenadas.length; i++) {
    const act = actsOrdenadas[i]
    const actId = act.id || act.nombre

    if (act.tipoItem === 'PASE_DIA') {
      horariosAsignados[actId] = ''
      continue
    }

    // Actividades con solapamiento permitido no se reordenan — se mantienen en su posición
    if (act.permitirSolapamiento) {
      continue
    }

    const duracion = act.duracionMin && act.duracionMin > 0 ? act.duracionMin : 120
    const horaActual = horariosAsignados[actId] || '09:00'
    const inicioActualMin = minutosDesdeMedianoche(horaActual)

    const horariosDisponibles = (
      act.horarios && act.horarios.length > 0
        ? act.horarios.map((h) => h.horaSalida.trim().slice(0, 5))
        : [horaActual]
    ).sort((a, b) => minutosDesdeMedianoche(a) - minutosDesdeMedianoche(b))

    // Si es la primera actividad con horario, respetamos su horario o el más temprano
    if (prevFinMin === 0) {
      prevFinMin = inicioActualMin + duracion
      prevNombre = act.nombre
      continue
    }

    // Para actividades subsiguientes, verificar si la hora actual choca con la anterior
    if (inicioActualMin < prevFinMin) {
      // Buscar el horario disponible más cercano que sea >= prevFinMin
      const horarioCompatible = horariosDisponibles.find(
        (h) => minutosDesdeMedianoche(h) >= prevFinMin
      )

      if (horarioCompatible) {
        const horaAnteriorStr = horariosAsignados[actId]
        horariosAsignados[actId] = horarioCompatible
        ajustes.push(
          `"${act.nombre}" se ajustó automáticamente de ${horaAnteriorStr} a las ${horarioCompatible} para iniciar después de "${prevNombre}" (finaliza a las ${formatoMinutosAHora(
            prevFinMin
          )}).`
        )
        const nuevoInicioMin = minutosDesdeMedianoche(horarioCompatible)
        prevFinMin = nuevoInicioMin + duracion
      } else {
        // No hay horario posterior disponible en la secuencia actual.
        // Probar si esta actividad puede ir ANTES de la primera actividad
        const finActConHorario = inicioActualMin + duracion
        const primeraAct = actsOrdenadas[0]
        const primeraActId = primeraAct.id || primeraAct.nombre
        const inicioPrimeraMin = minutosDesdeMedianoche(horariosAsignados[primeraActId])

        if (finActConHorario <= inicioPrimeraMin) {
          // Cabe antes
          ajustes.push(
            `"${act.nombre}" se colocó antes de "${primeraAct.nombre}" (${horaActual} → ${primeraAct.horaSalida}).`
          )
        }
      }
    } else {
      prevFinMin = inicioActualMin + duracion
    }

    prevNombre = act.nombre
  }

  // Re-validar el itinerario con los horarios asignados
  const resFinal = validarItinerarioCombo(
    actividades.map((a) => ({
      ...a,
      horaSalida: horariosAsignados[a.id || a.nombre],
    }))
  )

  if (resFinal.ok) {
    return {
      ok: true,
      horariosAsignados,
      itinerario: resFinal.itinerario,
      ajustes,
    }
  }

  // Si aún no es válido, intentar optimización exhaustiva de combinaciones
  const opt = optimizarItinerarioCombo(actividades)
  if (opt.ok) {
    return {
      ok: true,
      horariosAsignados: opt.horariosAsignados,
      itinerario: opt.itinerario,
      ajustes: [
        'Se reordenaron y sincronizaron los turnos para encontrar la combinación óptima sin solapamiento.',
      ],
    }
  }

  return {
    ok: false,
    horariosAsignados,
    itinerario: resFinal.itinerario,
    ajustes,
    error: resFinal.error || 'No se encontró una combinación de horarios sin solapamiento para este combo.',
  }
}

/**
 * Encuentra la combinación óptima y más fluida de horarios para las actividades de un combo,
 * minimizando los tiempos de espera y garantizando cero solapamiento.
 */
export function optimizarItinerarioCombo(
  actividades: ActividadParaItinerario[]
): {
  ok: boolean
  horariosAsignados: Record<string, string>
  itinerario: BloqueItinerario[]
  error?: string
} {
  if (actividades.length === 0) {
    return { ok: true, horariosAsignados: {}, itinerario: [] }
  }

  if (actividades.length === 1) {
    const act = actividades[0]
    const h =
      act.horaSalida ||
      (act.horarios && act.horarios.length > 0 ? act.horarios[0].horaSalida : '09:00')
    const v = validarItinerarioCombo([{ ...act, horaSalida: h }])
    return {
      ok: v.ok,
      horariosAsignados: { [act.id || act.nombre]: h },
      itinerario: v.itinerario,
    }
  }

  // Generar listas de horarios disponibles por actividad
  // Las actividades con permitirSolapamiento se fijan en su slot actual y no participan del combinador
  const slotsPorActividad: { id: string; act: ActividadParaItinerario; slots: string[] }[] =
    actividades
      .filter((a) => !a.permitirSolapamiento)
      .map((act) => {
        const id = act.id || act.nombre
        const slots =
          act.horarios && act.horarios.length > 0
            ? Array.from(new Set(act.horarios.map((h) => h.horaSalida.trim().slice(0, 5)))).sort(
                (a, b) => minutosDesdeMedianoche(a) - minutosDesdeMedianoche(b)
              )
            : [act.horaSalida ? act.horaSalida.trim().slice(0, 5) : '09:00']
        return { id, act, slots }
      })

  const actividadesFijas = actividades.filter((a) => a.permitirSolapamiento)

  // Función recursiva para buscar combinaciones válidas
  let mejorCombinacion: Record<string, string> | null = null
  let menorSpan = Infinity
  let menorInicioMin = Infinity
  let mejorItinerario: BloqueItinerario[] = []

  function probarCombinacion(
    index: number,
    asignacionActual: Record<string, string>
  ) {
    if (index >= slotsPorActividad.length) {
      // Agregar actividades fijas (solapamiento permitido) a la asignación
      const asignacionCompleta = { ...asignacionActual }
      for (const fija of actividadesFijas) {
        const fid = fija.id || fija.nombre
        asignacionCompleta[fid] =
          fija.horaSalida ||
          (fija.horarios && fija.horarios.length > 0 ? fija.horarios[0].horaSalida : '09:00')
      }

      const actsConHorario = actividades.map((a) => ({
        ...a,
        horaSalida: asignacionCompleta[a.id || a.nombre],
      }))
      const v = validarItinerarioCombo(actsConHorario)
      if (v.ok && v.itinerario.length > 0) {
        const inicioMin = minutosDesdeMedianoche(v.itinerario[0].inicio)
        const finMin = minutosDesdeMedianoche(v.itinerario[v.itinerario.length - 1].fin)
        const span = finMin - inicioMin
        if (span < menorSpan || (span === menorSpan && inicioMin < menorInicioMin)) {
          menorSpan = span
          menorInicioMin = inicioMin
          mejorCombinacion = { ...asignacionCompleta }
          mejorItinerario = v.itinerario
        }
      }
      return
    }

    const { id, slots } = slotsPorActividad[index]
    for (const slot of slots) {
      probarCombinacion(index + 1, { ...asignacionActual, [id]: slot })
    }
  }

  probarCombinacion(0, {})

  if (mejorCombinacion && mejorItinerario.length > 0) {
    return {
      ok: true,
      horariosAsignados: mejorCombinacion,
      itinerario: mejorItinerario,
    }
  }

  return {
    ok: false,
    horariosAsignados: {},
    itinerario: [],
    error:
      'Las actividades seleccionadas no disponen de horarios compatibles que permitan realizar el combo el mismo día sin solaparse.',
  }
}

export interface CombinacionItinerarioCombo {
  id: string
  nombre: string
  horaInicio: string
  horaFin: string
  duracionTotalMin: number
  horariosAsignados: Record<string, string>
  itinerario: BloqueItinerario[]
  resumenTexto: string
}

function horaAmPm(h24: string): string {
  if (!h24 || !h24.includes(':')) return h24
  const [hStr, mStr] = h24.split(':')
  const h = parseInt(hStr, 10)
  const ampm = h >= 12 ? 'PM' : 'AM'
  const h12 = h % 12 || 12
  return `${h12}:${mStr} ${ampm}`
}

/**
 * Genera exhaustivamente TODAS las combinaciones válidas de horarios
 * sin solapamientos entre las actividades del combo.
 * Las actividades de tipo PASE_DIA (acceso libre) no restringen los turnos horarios.
 */
export function generarCombinacionesCombo(
  actividades: ActividadParaItinerario[]
): CombinacionItinerarioCombo[] {
  if (actividades.length === 0) return []

  const actividadesConHorario = actividades.filter(
    (a) => a.tipoItem !== 'PASE_DIA' && !a.permitirSolapamiento
  )
  const actividadesSolapadas = actividades.filter(
    (a) => a.tipoItem !== 'PASE_DIA' && a.permitirSolapamiento
  )

  // Si todas las actividades son pases de día o solapadas, no existen turnos restringidos
  if (actividadesConHorario.length === 0) {
    const asignaciones: Record<string, string> = {}
    for (const sol of actividadesSolapadas) {
      asignaciones[sol.id || sol.nombre] =
        sol.horaSalida ||
        (sol.horarios && sol.horarios.length > 0 ? sol.horarios[0].horaSalida : '09:00')
    }
    return [
      {
        id: 'acceso-libre',
        nombre: 'Acceso Libre (Todo el día)',
        horaInicio: '',
        horaFin: '',
        duracionTotalMin: 0,
        horariosAsignados: asignaciones,
        itinerario: [],
        resumenTexto: 'Pase(s) con acceso libre para la fecha seleccionada',
      },
    ]
  }

  // Si solo hay una actividad con horario (+ posibles pases de día y solapadas asociados)
  if (actividadesConHorario.length === 1) {
    const act = actividadesConHorario[0]
    const slots =
      act.horarios && act.horarios.length > 0
        ? Array.from(new Set(act.horarios.map((h) => h.horaSalida.trim().slice(0, 5)))).sort(
            (a, b) => minutosDesdeMedianoche(a) - minutosDesdeMedianoche(b)
          )
        : [act.horaSalida ? act.horaSalida.trim().slice(0, 5) : '09:00']

    return slots.map((slot) => {
      // Agregar actividades solapadas a la asignación
      const asignaciones: Record<string, string> = { [act.id || act.nombre]: slot }
      for (const sol of actividadesSolapadas) {
        asignaciones[sol.id || sol.nombre] =
          sol.horaSalida ||
          (sol.horarios && sol.horarios.length > 0 ? sol.horarios[0].horaSalida : '09:00')
      }

      const v = validarItinerarioCombo([
        { ...act, horaSalida: slot },
        ...actividadesSolapadas.map((a) => ({
          ...a,
          horaSalida:
            a.horaSalida ||
            (a.horarios && a.horarios.length > 0 ? a.horarios[0].horaSalida : '09:00'),
        })),
      ])
      const horaInicio = v.itinerario[0]?.inicio || slot
      // Calcular horaFin considerando también las actividades solapadas
      let maxFinMinutos = minutosDesdeMedianoche(v.itinerario[v.itinerario.length - 1]?.fin || slot)
      for (const sol of actividadesSolapadas) {
        const inicioSol = (sol.horaSalida || '09:00').trim().slice(0, 5)
        const durSol = sol.duracionMin && sol.duracionMin > 0 ? sol.duracionMin : 120
        const finSolMinutos = minutosDesdeMedianoche(inicioSol) + durSol
        if (finSolMinutos > maxFinMinutos) {
          maxFinMinutos = finSolMinutos
        }
      }
      const horaFin = formatoMinutosAHora(maxFinMinutos)
      const dur = minutosDesdeMedianoche(horaFin) - minutosDesdeMedianoche(horaInicio)

      const resumen = v.itinerario.map((b) => `${horaAmPm(b.inicio)} ${b.nombre}`).join(' ➔ ')

      return {
        id: slot,
        nombre: `Turno ${horaAmPm(slot)}`,
        horaInicio,
        horaFin,
        duracionTotalMin: dur,
        horariosAsignados: asignaciones,
        itinerario: v.itinerario,
        resumenTexto: resumen,
      }
    })
  }

  const slotsPorActividad = actividadesConHorario.map((act) => {
    const id = act.id || act.nombre
    const slots = act.horarioFijo && act.horarioFijo.length > 0
      ? act.horarioFijo.map((h) => h.trim().slice(0, 5))
      : act.horarios && act.horarios.length > 0
        ? Array.from(new Set(act.horarios.map((h) => h.horaSalida.trim().slice(0, 5)))).sort(
            (a, b) => minutosDesdeMedianoche(a) - minutosDesdeMedianoche(b)
          )
        : [act.horaSalida ? act.horaSalida.trim().slice(0, 5) : '09:00']
    return { id, act, slots }
  })

  const combinacionesValidas: CombinacionItinerarioCombo[] = []
  const vistas = new Set<string>()

  function explorar(index: number, asignacionActual: Record<string, string>) {
    if (index >= slotsPorActividad.length) {
      // Agregar actividades solapadas (fijas) a la asignación
      const asignacionCompleta = { ...asignacionActual }
      for (const sol of actividadesSolapadas) {
        const sid = sol.id || sol.nombre
        asignacionCompleta[sid] =
          sol.horaSalida ||
          (sol.horarios && sol.horarios.length > 0 ? sol.horarios[0].horaSalida : '09:00')
      }

      const actsConHorario = actividadesConHorario.map((a) => ({
        ...a,
        horaSalida: asignacionCompleta[a.id || a.nombre],
      }))
      const actsSolapadas = actividadesSolapadas.map((a) => ({
        ...a,
        horaSalida: asignacionCompleta[a.id || a.nombre],
      }))
      const v = validarItinerarioCombo([...actsConHorario, ...actsSolapadas])
      if (v.ok && v.itinerario.length > 0) {
        // Encontrar bloques con horarios reales para calcular inicio y fin del tour
        const horaInicio = v.itinerario[0]?.inicio || '09:00'

        // Calcular horaFin como el máximo entre el último bloque del itinerario
        // y la hora de regreso de cada actividad solapada
        let maxFinMinutos = minutosDesdeMedianoche(v.itinerario[v.itinerario.length - 1]?.fin || '18:00')
        for (const sol of actsSolapadas) {
          const inicioSol = (sol.horaSalida || '09:00').trim().slice(0, 5)
          const durSol = sol.duracionMin && sol.duracionMin > 0 ? sol.duracionMin : 120
          const finSolMinutos = minutosDesdeMedianoche(inicioSol) + durSol
          if (finSolMinutos > maxFinMinutos) {
            maxFinMinutos = finSolMinutos
          }
        }
        const horaFin = formatoMinutosAHora(maxFinMinutos)
        const duracionTotalMin =
          minutosDesdeMedianoche(horaFin) - minutosDesdeMedianoche(horaInicio)

        const asignacionesCompletas: Record<string, string> = { ...asignacionCompleta }

        const key = Object.entries(asignacionesCompletas)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([k, val]) => `${k}:${val}`)
          .join('|')

        if (!vistas.has(key)) {
          vistas.add(key)
          const resumenTexto = v.itinerario
            .map((b) => `${horaAmPm(b.inicio)} ${b.nombre}`)
            .join(' ➔ ')

          combinacionesValidas.push({
            id: key,
            nombre: `Turno ${horaAmPm(horaInicio)}`,
            horaInicio,
            horaFin,
            duracionTotalMin,
            horariosAsignados: asignacionesCompletas,
            itinerario: v.itinerario,
            resumenTexto,
          })
        }
      }
      return
    }

    const { id, slots } = slotsPorActividad[index]
    for (const slot of slots) {
      explorar(index + 1, { ...asignacionActual, [id]: slot })
    }
  }

  explorar(0, {})

  // Ordenar cronológicamente por horaInicio y luego por menor duración total
  combinacionesValidas.sort((a, b) => {
    const diffInicio = minutosDesdeMedianoche(a.horaInicio) - minutosDesdeMedianoche(b.horaInicio)
    if (diffInicio !== 0) return diffInicio
    return a.duracionTotalMin - b.duracionTotalMin
  })

  return combinacionesValidas
}

/** Valida disponibilidad para un paquete o combo validando tanto el combo como sus actividades hijas. */
export function validarDisponibilidadCombo(
  fecha: Date,
  hora: string | null,
  pasajeros: number,
  combo: ExcursionParaDisponibilidad & {
    nombre?: string
    actividades: (ExcursionParaDisponibilidad & {
      id?: string
      nombre: string
      duracionMin?: number | null
      horaRegreso?: string | null
      permitirSolapamiento?: boolean
      horarioFijo?: string[] | null
    })[]
  }
): { ok: true; cupoDisponible: number; itinerario: BloqueItinerario[] } | { ok: false; error: string } {
  // 1. Validar que no haya solapamiento de horas entre las actividades hijas del combo
  const itinerarioRes = validarItinerarioCombo(combo.actividades)
  if (!itinerarioRes.ok) {
    return { ok: false, error: itinerarioRes.error || 'Conflicto de horario en actividades del combo.' }
  }

  // 2. Validar que el día de la semana sea un día común operativo para todas las actividades
  const diaSemanaJS = fecha.getUTCDay()
  const diaISO = Object.entries(DIA_ISO_A_JS).find(([, v]) => v === diaSemanaJS)?.[0]
  const diaISONum = diaISO ? Number(diaISO) : 1

  const diasOperativos = diasComunesCombo([combo, ...combo.actividades])
  if (!diasOperativos.includes(diaISONum)) {
    return {
      ok: false,
      error: `El combo "${combo.nombre ?? 'Combo'}" no opera en el día seleccionado (alguna de las actividades hijas no tiene salida este día).`,
    }
  }

  const dispCombo = validarDisponibilidad(fecha, hora, pasajeros, combo)
  if (!dispCombo.ok) return dispCombo

  if (combo.capacidad && combo.capacidad > 0 && pasajeros > combo.capacidad) {
    return {
      ok: false,
      error: `El combo "${combo.nombre ?? 'Combo'}" excede la capacidad máxima disponible (${combo.capacidad} cupos).`,
    }
  }

  let menorCupo = combo.capacidad && combo.capacidad > 0 ? combo.capacidad : CAPACIDAD_SIN_DECLARAR

  for (const act of combo.actividades) {
    // Usar la hora de la actividad si tiene una definida distinta a la del combo
    const horaAValidar =
      act.horaSalida || (act.horarios && act.horarios.length > 0 ? act.horarios[0].horaSalida : hora)

    const horarioAct = act.horarios?.find(
      (h) => (h.horaSalida || '').trim().slice(0, 5) === (horaAValidar || '').trim().slice(0, 5)
    )

    // Si la actividad o el horario tienen cupo/capacidad definidos, verificar que no se exceda
    const capActGeneral = act.capacidad && act.capacidad > 0 ? act.capacidad : CAPACIDAD_SIN_DECLARAR
    const capHorario = horarioAct?.cupo && horarioAct.cupo > 0 ? horarioAct.cupo : capActGeneral
    const capEfectiva = Math.min(capActGeneral, capHorario)
    menorCupo = Math.min(menorCupo, capEfectiva)

    if (pasajeros > capEfectiva) {
      return {
        ok: false,
        error: `La actividad "${act.nombre}" del combo excede el cupo disponible (${capEfectiva} cupos).`,
      }
    }

    const dispAct = validarDisponibilidad(fecha, horaAValidar, pasajeros, act)
    if (!dispAct.ok) {
      return {
        ok: false,
        error: `La actividad "${act.nombre}" del combo no tiene disponibilidad para esta fecha: ${dispAct.error}`,
      }
    }
  }

  return { ok: true, cupoDisponible: menorCupo, itinerario: itinerarioRes.itinerario }
}

export interface ComboItemItinerarioDetalle {
  actividadId: string
  nombre: string
  fecha: Date
  hora: string | null
  tipoItem?: string | null
}

/**
 * Valida disponibilidad y consistencia para un combo reservado en múltiples fechas y/o turnos independientes.
 */
export function validarDisponibilidadComboMultiFecha(
  pasajeros: number,
  combo: ExcursionParaDisponibilidad & {
    nombre?: string
    actividades: (ExcursionParaDisponibilidad & {
      id: string
      nombre: string
      duracionMin?: number | null
      horaRegreso?: string | null
      permitirSolapamiento?: boolean
      horarioFijo?: string[] | null
    })[]
  },
  itemsItinerario: { actividadId: string; fecha: Date; hora: string | null }[]
): { ok: true; cupoDisponible: number; itemsValidados: ComboItemItinerarioDetalle[] } | { ok: false; error: string } {
  if (!itemsItinerario || itemsItinerario.length === 0) {
    return { ok: false, error: 'Debes configurar las fechas y turnos de las actividades del combo.' }
  }

  // Agrupar actividades por fecha para validar solapamientos en un mismo día
  const porFecha = new Map<string, ActividadParaItinerario[]>()
  const itemsValidados: ComboItemItinerarioDetalle[] = []
  let menorCupo = combo.capacidad && combo.capacidad > 0 ? combo.capacidad : CAPACIDAD_SIN_DECLARAR

  for (const item of itemsItinerario) {
    const act = combo.actividades.find((a) => a.id === item.actividadId)
    if (!act) {
      return { ok: false, error: `Actividad con ID ${item.actividadId} no pertenece al combo.` }
    }

    // Validar disponibilidad individual
    const disp = validarDisponibilidad(item.fecha, item.hora, pasajeros, act)
    if (!disp.ok) {
      const fechaStr = item.fecha.toISOString().split('T')[0]
      return {
        ok: false,
        error: `La actividad "${act.nombre}" no tiene disponibilidad para el ${fechaStr}: ${disp.error}`,
      }
    }

    const horarioItem = act.horarios?.find(
      (h) => (h.horaSalida || '').trim().slice(0, 5) === (item.hora || '').trim().slice(0, 5)
    )
    const capActGeneral = act.capacidad && act.capacidad > 0 ? act.capacidad : CAPACIDAD_SIN_DECLARAR
    const capHorario = horarioItem?.cupo && horarioItem.cupo > 0 ? horarioItem.cupo : capActGeneral
    const capEfectiva = Math.min(capActGeneral, capHorario)
    menorCupo = Math.min(menorCupo, capEfectiva)

    if (pasajeros > capEfectiva) {
      return {
        ok: false,
        error: `La actividad "${act.nombre}" excede el cupo disponible (${capEfectiva} cupos).`,
      }
    }

    const fechaKey = item.fecha.toISOString().split('T')[0]
    const lista = porFecha.get(fechaKey) || []
    lista.push({
      id: act.id,
      nombre: act.nombre,
      tipoItem: act.tipoItem,
      duracionMin: act.duracionMin,
      horaSalida: item.hora,
      horaRegreso: act.horaRegreso,
      horarios: act.horarios,
      permitirSolapamiento: act.permitirSolapamiento,
    })
    porFecha.set(fechaKey, lista)

    itemsValidados.push({
      actividadId: act.id,
      nombre: act.nombre,
      fecha: item.fecha,
      hora: item.hora,
      tipoItem: act.tipoItem,
    })
  }

  // Validar solapamiento para actividades programadas en la misma fecha
  for (const [, actsDelDia] of porFecha.entries()) {
    if (actsDelDia.length > 1) {
      const val = validarItinerarioCombo(actsDelDia)
      if (!val.ok) {
        return { ok: false, error: val.error || 'Conflicto de horario en actividades programadas para el mismo día.' }
      }
    }
  }

  return { ok: true, cupoDisponible: menorCupo, itemsValidados }
}
