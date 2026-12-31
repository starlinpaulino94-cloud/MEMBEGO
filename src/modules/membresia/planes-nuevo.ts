/** Lo que leen «Planes» y «Disponibles» en el diseño nuevo: el catálogo, con el precio que pagaría esta persona. */
import type { SessionUser } from '@/types'
import { sinEmpresa } from '@/lib/tenant'
import { planesElegibles } from '@/modules/elegibilidad'
import { getCategoriesPublic, getPlanesPublic } from '@/modules/marketplace/cached'
import { VEHICULOS_PROTEGIDOS, TARIFAS_DEL_PLAN, precioDelPlan } from './precio'

export interface PlanDelCatalogo {
  readonly id: string
  readonly nombre: string
  readonly negocio: string
  readonly foto: string | null
  readonly precio: number
  readonly moneda: string | null
  readonly vigenciaDias: number | null
  readonly beneficios: readonly string[]
  readonly descripcion: string | null
  /** Tiene una membresía vigente en ese negocio: sus planes van primero, que es a lo que lleva «Cambiar de plan». */
  readonly esMiembro: boolean
  readonly esElSuyo: boolean
  readonly categorias: readonly string[]
}

/**
 * Los precios que esta persona pagaría en los negocios donde ya tiene ficha: el del vehículo de su membresía si la tiene activa y,
 * si no, el que decide la elegibilidad (la misma cuenta que la ficha del plan y que el cobro).
 */
async function misPrecios(user: SessionUser, companyIds: readonly string[]) {
  const precios = new Map<string, number>()
  const mios = new Map<string, string>()
  const fichas = await sinEmpresa('planes: mis fichas y membresías en los negocios del catálogo', (tx) =>
    tx.cliente.findMany({
      where: { supabaseId: user.supabaseId, companyId: { in: [...companyIds] } },
      select: { id: true, companyId: true, memberships: { where: { estado: 'ACTIVA' }, select: { planId: true, fechaVencimiento: true, vehiculos: VEHICULOS_PROTEGIDOS } } },
    })
  )
  const ahora = new Date()
  await Promise.all(
    fichas.map(async (f) => {
      const m = f.memberships.find((x) => !x.fechaVencimiento || x.fechaVencimiento > ahora)
      if (m) {
        mios.set(f.companyId, m.planId)
        const planes = await sinEmpresa('planes: tarifas del negocio donde soy miembro', (tx) =>
          tx.plan.findMany({ where: { companyId: f.companyId, activo: true }, select: { id: true, precio: true, preciosPorCategoria: TARIFAS_DEL_PLAN } })
        )
        for (const p of planes) precios.set(p.id, precioDelPlan(p, m.vehiculos))
        return
      }
      const r = await planesElegibles({ companyId: f.companyId, clienteId: f.id, vitrinaSinRequisitos: false }).catch(() => null)
      for (const p of r?.planes ?? []) if (p.decision.precio != null) precios.set(p.id, p.decision.precio)
    })
  )
  return { precios, mios }
}

export async function cargarPlanes(user: SessionUser): Promise<PlanDelCatalogo[]> {
  const planes = await getPlanesPublic()
  const empresas = [...new Set(planes.map((p) => p.company.id))]
  if (empresas.length === 0) return []
  const [{ precios, mios }, portadas] = await Promise.all([
    misPrecios(user, empresas).catch((e) => {
      console.error('[planes] no se pudieron leer mis precios', e)
      return { precios: new Map<string, number>(), mios: new Map<string, string>() }
    }),
    sinEmpresa('planes: portada y categorías de los negocios del catálogo', (tx) =>
      tx.company.findMany({
        where: { id: { in: empresas } },
        select: { id: true, bannerUrl: true, categories: { where: { category: { active: true } }, select: { category: { select: { slug: true } } } } },
      })
    ).catch(() => []),
  ])
  const negocio = new Map(portadas.map((c) => [c.id, c]))
  return planes
    .map((p) => ({
      id: p.id,
      nombre: p.nombre,
      negocio: p.company.name,
      foto: p.imagenUrl ?? negocio.get(p.company.id)?.bannerUrl ?? p.company.logoUrl,
      precio: precios.get(p.id) ?? p.precio,
      moneda: p.company.moneda,
      vigenciaDias: p.vigenciaDias,
      beneficios: p.beneficios,
      descripcion: p.descripcion,
      esMiembro: mios.has(p.company.id),
      esElSuyo: mios.get(p.company.id) === p.id,
      categorias: negocio.get(p.company.id)?.categories.map((c) => c.category.slug) ?? [],
    }))
    .sort((a, b) => Number(b.esMiembro) - Number(a.esMiembro))
}

/** Las pestañas: solo las categorías que tienen algún plan. */
export async function categoriasConPlanes(planes: readonly PlanDelCatalogo[]): Promise<{ slug: string; nombre: string }[]> {
  const con = new Set(planes.flatMap((p) => p.categorias))
  const todas = await getCategoriesPublic().catch(() => [])
  return todas.filter((c) => con.has(c.slug)).map((c) => ({ slug: c.slug, nombre: c.name }))
}
