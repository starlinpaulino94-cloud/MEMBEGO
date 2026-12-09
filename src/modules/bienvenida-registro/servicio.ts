/**
 * Beneficio por registrarse · acceso a datos.
 *
 * Server-internal (SIN 'use server'): lo invocan los flujos de alta ya
 * autorizados y las páginas del cliente. Falla abierto: si la tabla
 * `bienvenidas_registro` aún no existe (las migraciones se aplican a mano) el
 * alta sigue funcionando como antes, solo que sin el candado ni la celebración.
 */

import { conEmpresa, conEmpresaOTodas } from '@/lib/tenant'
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
          console.error('[bienvenida-registro] sin candado (¿migración 20261094?):', e)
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
