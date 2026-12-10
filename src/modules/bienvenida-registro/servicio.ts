/**
 * Beneficio por registrarse · acceso a datos.
 *
 * Server-internal (SIN 'use server'): lo invocan los flujos de alta ya
 * autorizados y las páginas del cliente. Falla abierto: si la tabla
 * `bienvenidas_registro` aún no existe (las migraciones se aplican a mano) el
 * alta sigue funcionando como antes, solo que sin el candado ni la celebración.
 */

import { conEmpresa, conEmpresaOTodas, sinEmpresa } from '@/lib/tenant'
import { requisitosParaPromocion } from '@/modules/elegibilidad'
import {
  decidirCelebracion,
  entregarUnaVez,
  type BeneficioDelRegistro,
  type DecisionCelebracion,
  type ResultadoEntrega,
} from './nucleo'

/**
 * Entrega `entregar()` como máximo una vez para esta ficha de cliente.
 * Nunca lanza.
 */
export async function entregarBienvenidaUnaVez(
  clienteId: string,
  companyId: string,
  entregar: () => Promise<BeneficioDelRegistro | null>
): Promise<ResultadoEntrega> {
  try {
    return await entregarUnaVez({
      async reclamar() {
        try {
          // skipDuplicates: el INSERT con conflicto no falla, devuelve count 0.
          const r = await conEmpresa(companyId, (tx) =>
            tx.bienvenidaRegistro.createMany({
              data: [{ companyId, clienteId }],
              skipDuplicates: true,
            })
          )
          return r.count === 1 ? 'RECLAMADO' : 'YA_EXISTIA'
        } catch (e) {
          // Tabla ausente (migración pendiente): se entrega como antes, sin candado.
          console.error('[bienvenida-registro] sin candado (¿migración 20261095?):', e)
          return 'SIN_CANDADO'
        }
      },
      entregar,
      async registrar(b) {
        await conEmpresa(companyId, (tx) =>
          tx.bienvenidaRegistro.update({
            where: { clienteId },
            data: { compraId: b.compraId, promocionId: b.promocionId, titulo: b.titulo },
          })
        )
      },
      async liberar() {
        await conEmpresa(companyId, (tx) =>
          tx.bienvenidaRegistro.deleteMany({ where: { clienteId } })
        )
      },
    })
  } catch (e) {
    console.error('[bienvenida-registro] entregarBienvenidaUnaVez', e)
    return { estado: 'ERROR' }
  }
}

/**
 * Lee y CONSUME la celebración pendiente de esta ficha: la marca como vista en
 * el mismo paso, de modo que recargar la página, abrirla en otra pestaña o
 * llegar desde otro dispositivo no la vuelve a mostrar. `updateMany` con
 * `vistaEn: null` es atómico: de dos lecturas simultáneas solo una gana.
 * Nunca lanza (sin tabla = nada que celebrar).
 */
export async function consumirCelebracionRegistro(
  clienteId: string,
  companyId: string | null | undefined
): Promise<DecisionCelebracion> {
  try {
    return await conEmpresaOTodas(
      companyId,
      'celebración de registro: la ficha recién creada puede no tener empresa activa en la sesión todavía',
      async (tx) => {
        const fila = await tx.bienvenidaRegistro.findUnique({
          where: { clienteId },
          select: { id: true, compraId: true, titulo: true, vistaEn: true },
        })
        const decision = decidirCelebracion(fila)
        if (!decision.mostrar || !fila) return decision
        const r = await tx.bienvenidaRegistro.updateMany({
          where: { id: fila.id, vistaEn: null },
          data: { vistaEn: new Date() },
        })
        return r.count === 1 ? decision : ({ mostrar: false } as const)
      }
    )
  } catch (e) {
    console.error('[bienvenida-registro] consumirCelebracionRegistro', e)
    return { mostrar: false }
  }
}

/**
 * Deja constancia del regalo de bienvenida de la PLATAFORMA para poder
 * celebrarlo. No es el candado de primera vez (ese lo da la compra única por
 * promoción): solo escribe el título en la fila de la ficha, o la crea.
 *
 * Si la ficha ya tenía fila SIN beneficio (el negocio no tenía campaña cuando
 * se registró), se completa; si ya tenía uno celebrable, se respeta ese.
 * Nunca lanza.
 */
export async function registrarCelebracionDeRegalo(
  clienteId: string,
  companyId: string,
  b: BeneficioDelRegistro
): Promise<void> {
  try {
    await conEmpresa(companyId, async (tx) => {
      await tx.bienvenidaRegistro.createMany({
        data: [{ companyId, clienteId }],
        skipDuplicates: true,
      })
      await tx.bienvenidaRegistro.updateMany({
        where: { clienteId, titulo: null, vistaEn: null },
        data: { compraId: b.compraId, promocionId: b.promocionId, titulo: b.titulo },
      })
    })
  } catch (e) {
    console.error('[bienvenida-registro] registrarCelebracionDeRegalo', e)
  }
}

/** Beneficios de registro por celebrar de esta PERSONA (en cualquiera de sus fichas). */
async function pendientesDePersona(supabaseId: string) {
  return sinEmpresa(
    'celebración de registro: la persona puede no tener ficha activa; el regalo vive en la ficha de la empresa dueña',
    (tx) =>
      tx.bienvenidaRegistro.findMany({
        where: { vistaEn: null, titulo: { not: null }, cliente: { supabaseId } },
        orderBy: { entregadaEn: 'asc' },
        select: { id: true, companyId: true, compraId: true, titulo: true, vistaEn: true },
      })
  )
}

/**
 * ¿Tiene esta persona una celebración de registro sin ver? Solo mira: no la
 * consume. Sirve para llevarla a ella desde el inicio cuando el alta no la
 * aterrizó allí (verificación de correo, Google, otro dispositivo). Nunca lanza.
 */
export async function hayCelebracionPendiente(supabaseId: string): Promise<boolean> {
  try {
    return (await pendientesDePersona(supabaseId)).some((f) => f.titulo?.trim())
  } catch (e) {
    console.error('[bienvenida-registro] hayCelebracionPendiente', e)
    return false
  }
}

/**
 * La celebración del registro de una PERSONA, no de una ficha.
 *
 * El regalo de bienvenida de la plataforma vive en la ficha de la empresa dueña
 * de la promoción, y quien se registra con una cuenta general no tiene ficha
 * activa en la sesión: buscar por la ficha de la sesión dejaba la pantalla sin
 * nada que festejar. Aquí se busca por persona y se CONSUME igual: atómico, una
 * sola vez, desde cualquier dispositivo.
 *
 * Si el negocio del beneficio trabaja con vehículos y la persona aún no tiene
 * uno completo allí, la decisión trae `registrarVehiculo` y su destino pasa por
 * el registro del vehículo. Nunca lanza.
 */
export async function consumirCelebracionDePersona(supabaseId: string): Promise<DecisionCelebracion> {
  try {
    const filas = await pendientesDePersona(supabaseId)
    const fila = filas.find((f) => f.titulo?.trim())
    if (!fila) return { mostrar: false }

    const req = await requisitosParaPromocion({ companyId: fila.companyId, supabaseId }).catch(() => null)
    const decision = decidirCelebracion(
      fila,
      req && !req.canProceed ? { companyId: fila.companyId } : null
    )
    if (!decision.mostrar) return decision

    // Se consumen TODAS las pendientes (si tuviera dos regalos, se celebra uno
    // solo), pero la que gana la carrera es la de la decisión.
    const ganada = await sinEmpresa('celebración de registro: consumir la pendiente de la persona', async (tx) => {
      const r = await tx.bienvenidaRegistro.updateMany({
        where: { id: fila.id, vistaEn: null },
        data: { vistaEn: new Date() },
      })
      if (r.count !== 1) return false
      await tx.bienvenidaRegistro.updateMany({
        where: { id: { in: filas.map((f) => f.id) }, vistaEn: null },
        data: { vistaEn: new Date() },
      })
      return true
    })
    return ganada ? decision : { mostrar: false }
  } catch (e) {
    console.error('[bienvenida-registro] consumirCelebracionDePersona', e)
    return { mostrar: false }
  }
}
