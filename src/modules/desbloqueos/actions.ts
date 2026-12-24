'use server'

import { revalidatePath } from 'next/cache'
import { requireSection } from '@/lib/auth/guards'
import { resolveCompanyId } from '@/lib/auth/company-context'
import { conEmpresa } from '@/lib/tenant'
import { VISIBILIDAD_DESBLOQUEO, cierraCiclo, normalizarRegla } from './reglas'

/**
 * Acciones del admin sobre las reglas de desbloqueo. Reusan los permisos de la
 * sección Promociones (crear / editar / pausar / eliminar): una regla es parte
 * de cómo se arma una promoción, no un módulo aparte.
 */

export interface ReglaState {
  error?: string
  success?: boolean
}

function numero(v: FormDataEntryValue | null): number | null {
  const s = String(v ?? '').trim()
  if (s === '') return null
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}

function revalidar() {
  revalidatePath('/admin/promociones/desbloqueos')
  revalidatePath('/admin/promociones')
}

export async function crearRegla(_prev: ReglaState, formData: FormData): Promise<ReglaState> {
  const user = await requireSection('promociones', 'crear')
  if (!user) return { error: 'No autorizado.' }
  const companyId = await resolveCompanyId(user, formData)
  if (!companyId) return { error: 'Esta función es del panel de empresa.' }

  const norm = normalizarRegla({
    nombre: String(formData.get('nombre') ?? ''),
    origenPromocionId: String(formData.get('origenPromocionId') ?? ''),
    destinoPromocionId: String(formData.get('destinoPromocionId') ?? ''),
    evento: String(formData.get('evento') ?? ''),
    eventoN: numero(formData.get('eventoN')),
    accion: String(formData.get('accion') ?? ''),
    retrasoDias: numero(formData.get('retrasoDias')),
    plazoDias: numero(formData.get('plazoDias')),
    precioEspecial: numero(formData.get('precioEspecial')),
    cupoMaximo: numero(formData.get('cupoMaximo')),
  })
  if (!norm.ok) return { error: norm.error }
  const r = norm.regla

  try {
    const resultado = await conEmpresa(companyId, async (tx) => {
      // Las dos promociones tienen que ser de ESTA empresa y no estar archivadas.
      const promos = await tx.promocion.findMany({
        where: { companyId, id: { in: [r.origenPromocionId, r.destinoPromocionId] } },
        select: {
          id: true,
          archivada: true,
          visibilidad: true,
          esComprable: true,
          precio: true,
          beneficioVigenciaDias: true,
          beneficioVigenciaHasta: true,
        },
      })
      if (promos.length !== 2) return { error: 'Alguna de las promociones ya no existe.' }
      if (promos.some((p) => p.archivada)) {
        return { error: 'No puedes usar una promoción archivada.' }
      }

      const origen = promos.find((p) => p.id === r.origenPromocionId)
      if (
        r.evento === 'VENCE_SIN_USAR' &&
        origen &&
        origen.beneficioVigenciaDias === null &&
        origen.beneficioVigenciaHasta === null
      ) {
        return {
          error:
            'La promoción de origen no vence nunca, así que esta regla jamás se dispararía. Ponle una vigencia en su ficha o elige otro disparador.',
        }
      }

      const destino = promos.find((p) => p.id === r.destinoPromocionId)
      if (r.accion === 'HABILITAR' && destino) {
        if (!destino.esComprable) {
          return {
            error:
              'Para habilitarla, la promoción tiene que estar a la venta (aunque sea gratis). Actívalo en su ficha, o usa «entregar».',
          }
        }
        if (destino.visibilidad === 'privada' || destino.visibilidad === 'exclusiva') {
          return {
            error:
              'Esa promoción es privada o exclusiva. Cámbiale a quién va dirigida o elige otra: no se pueden combinar.',
          }
        }
        if (
          r.precioEspecial !== null &&
          destino.precio !== null &&
          r.precioEspecial > Number(destino.precio)
        ) {
          return { error: 'El precio especial no puede ser mayor que el precio normal de la promoción.' }
        }
      }

      const existentes = await tx.reglaDesbloqueo.findMany({
        where: { companyId },
        select: { origenPromocionId: true, destinoPromocionId: true },
      })
      const ciclo = cierraCiclo(
        existentes.map((e) => ({ origen: e.origenPromocionId, destino: e.destinoPromocionId })),
        { origen: r.origenPromocionId, destino: r.destinoPromocionId }
      )
      if (ciclo) {
        return { error: 'Esta regla cerraría un círculo: la promoción destino ya desbloquea la de origen.' }
      }

      await tx.reglaDesbloqueo.create({ data: { companyId, ...r } })

      // Habilitar = la promoción deja de verse y de poder comprarse para el
      // público: pasa a «solo por desbloqueo». Es lo que cierra el candado en
      // todos los listados (filtran visibilidad 'publica') y en la compra.
      // No se revierte al borrar la regla: dejarla pública de golpe sería
      // regalar la promoción; el admin la reabre desde su ficha.
      if (r.accion === 'HABILITAR' && destino && destino.visibilidad !== VISIBILIDAD_DESBLOQUEO) {
        await tx.promocion.update({
          where: { id: r.destinoPromocionId },
          data: { visibilidad: VISIBILIDAD_DESBLOQUEO },
        })
      }
      return { ok: true as const }
    })
    if ('error' in resultado) return { error: resultado.error }
    revalidar()
    return { success: true }
  } catch (e) {
    console.error('[desbloqueos] crear', e)
    return { error: 'Ocurrió un error. Intenta de nuevo.' }
  }
}

async function reglaDeMiEmpresa(id: string, formData: FormData, funcion: 'pausar' | 'eliminar') {
  const user = await requireSection('promociones', funcion)
  if (!user) return { error: 'No autorizado.' as const }
  const companyId = await resolveCompanyId(user, formData)
  if (!companyId) return { error: 'Esta función es del panel de empresa.' as const }
  return { companyId }
}

/** Pausa o reanuda una regla. Pausar no borra a quien ya desbloqueó. */
export async function alternarRegla(formData: FormData): Promise<void> {
  const id = String(formData.get('id') ?? '')
  const ctx = await reglaDeMiEmpresa(id, formData, 'pausar')
  if ('error' in ctx) return
  await conEmpresa(ctx.companyId, async (tx) => {
    const regla = await tx.reglaDesbloqueo.findFirst({
      where: { id, companyId: ctx.companyId },
      select: { activo: true },
    })
    if (!regla) return
    await tx.reglaDesbloqueo.update({ where: { id }, data: { activo: !regla.activo } })
  })
  revalidar()
}

/** Elimina una regla. Lo ya entregado a los clientes se conserva (es una compra normal). */
export async function eliminarRegla(formData: FormData): Promise<void> {
  const id = String(formData.get('id') ?? '')
  const ctx = await reglaDeMiEmpresa(id, formData, 'eliminar')
  if ('error' in ctx) return
  await conEmpresa(ctx.companyId, (tx) =>
    tx.reglaDesbloqueo.deleteMany({ where: { id, companyId: ctx.companyId } })
  )
  revalidar()
}
