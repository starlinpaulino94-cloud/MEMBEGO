import { cacheProtegida } from '@/lib/cache-revalidacion'
import type { CompanyPublic, PromotionPublic } from '@/modules/marketplace/types'
import * as q from '@/modules/marketplace/queries'
import { catalogoDeEmpresasRelacionadas, catalogoPublicoDeEmpresa, catalogoPublicoGlobal, itemCatalogoPublico, itemsPublicosPorIds, type FiltrosDescubrimiento } from '@/modules/catalog/publico'
import type { MarketplaceFilters, PromotionFilters } from '@/modules/marketplace/types'

/**
 * Capa de CACHÉ del marketplace público (auditoría Enterprise · punto 2).
 *
 * Estas lecturas son idénticas para todos los visitantes: cachearlas evita
 * que cada vista golpee Postgres (≈ −90% de carga en las rutas públicas).
 * Drop-in: exporta los MISMOS nombres que `queries.ts` — las páginas solo
 * cambian el import. Lo personalizado (cliente/feeds) NO pasa por aquí.
 *
 * - TTLs: catálogo/detalle 120 s · destacadas 300 s · categorías 1 h ·
 *   stats 10 min. Además, el tag `marketplace` permite invalidar al instante
 *   desde las mutaciones del panel (revalidateTag) — sin esperar el TTL.
 * - Las lecturas de `queries.ts` y `catalog/publico.ts` LANZAN si la base
 *   falla; lo que se enseña entonces lo dice `siFalla`, aquí, y no se guarda.
 * - `unstable_cache` serializa a JSON: las fechas vuelven como string en un
 *   HIT. Los "revividores" las reconstruyen para que los tipos (`Date`)
 *   sigan siendo verdad tanto en hit como en miss.
 */

export const MARKETPLACE_TAG = 'marketplace'

// ── Revividores de fechas ─────────────────────────────────────────────────────

function reviveCompany(c: CompanyPublic): CompanyPublic {
  return { ...c, createdAt: new Date(c.createdAt) }
}

function revivePromotion(p: PromotionPublic): PromotionPublic {
  return {
    ...p,
    vigenciaDesde: new Date(p.vigenciaDesde),
    vigenciaHasta: p.vigenciaHasta ? new Date(p.vigenciaHasta) : null,
    createdAt: new Date(p.createdAt),
    venta: p.venta
      ? {
          ...p.venta,
          beneficioVigenciaHasta: p.venta.beneficioVigenciaHasta
            ? new Date(p.venta.beneficioVigenciaHasta)
            : null,
        }
      : p.venta,
  }
}

// ── Lecturas cacheadas (mismos nombres que queries.ts) ───────────────────────

export async function getCompaniesPublic(
  filters: MarketplaceFilters = {}
): Promise<CompanyPublic[]> {
  const fn = cacheProtegida(
    () => q.getCompaniesPublic(filters),
    ['mk-companies', JSON.stringify(filters)],
    { revalidate: 120, tags: [MARKETPLACE_TAG], siFalla: () => [] }
  )
  return (await fn()).map(reviveCompany)
}

export async function getCompanyPublic(companySlug: string): Promise<CompanyPublic | null> {
  const fn = cacheProtegida(
    () => q.getCompanyPublic(companySlug),
    ['mk-company', companySlug],
    { revalidate: 120, tags: [MARKETPLACE_TAG], siFalla: () => null }
  )
  const c = await fn()
  return c ? reviveCompany(c) : null
}

export async function getPromotionsPublic(
  filters: PromotionFilters = {}
): Promise<PromotionPublic[]> {
  const fn = cacheProtegida(
    () => q.getPromotionsPublic(filters),
    ['mk-promotions', JSON.stringify(filters)],
    { revalidate: 120, tags: [MARKETPLACE_TAG], siFalla: () => [] }
  )
  return (await fn()).map(revivePromotion)
}

/**
 * Detalle de promoción. Se cachean SOLO los datos (`getPromotionDetailBase`,
 * iguales para todos); el permiso de verla se decide fuera, en cada visita.
 *
 * Antes se cacheaba `q.getPromotionDetail`, que decidía el permiso dentro: la
 * respuesta del primer visitante valía 120 s para todos, así que una promoción
 * privada o «solo por desbloqueo» daba 404 a quien sí podía verla, o se
 * enseñaba a quien no. La clave cambió (`mk-promotion-base`) porque lo guardado
 * tiene otra forma y la caché sobrevive a los despliegues.
 *
 * `visitante`: quien mira, cuando el llamador ya lo sabe (la API móvil entra
 * con Bearer, sin cookies). Sin él se usa la sesión del navegador, y solo se
 * consulta si la promoción es restringida: las públicas no tocan cookies.
 */
export async function getPromotionDetail(
  promotionId: string,
  visitante?: { supabaseId: string | null }
): Promise<PromotionPublic | null> {
  const fn = cacheProtegida(
    () => q.getPromotionDetailBase(promotionId),
    ['mk-promotion-base', promotionId],
    { revalidate: 120, tags: [MARKETPLACE_TAG], siFalla: () => null }
  )
  const base = await fn()
  if (!base) return null
  if (base.acceso !== 'publica') {
    const supabaseId = visitante ? visitante.supabaseId : await q.supabaseIdDeLaSesion()
    if (!(await q.puedeVerPromocion(base, supabaseId))) return null
  }
  return revivePromotion(base.promotion)
}

export async function getFeaturedPromotions(limit = 6): Promise<PromotionPublic[]> {
  const fn = cacheProtegida(
    () => q.getFeaturedPromotions(limit),
    ['mk-featured-promos', String(limit)],
    { revalidate: 300, tags: [MARKETPLACE_TAG], siFalla: () => [] }
  )
  return (await fn()).map(revivePromotion)
}

export async function getFeaturedCompanies(limit = 6): Promise<CompanyPublic[]> {
  const fn = cacheProtegida(
    () => q.getFeaturedCompanies(limit),
    ['mk-featured-companies', String(limit)],
    { revalidate: 300, tags: [MARKETPLACE_TAG], siFalla: () => [] }
  )
  return (await fn()).map(reviveCompany)
}

export async function getRecentCompanies(limit = 6): Promise<CompanyPublic[]> {
  const fn = cacheProtegida(
    () => q.getRecentCompanies(limit),
    ['mk-recent-companies', String(limit)],
    { revalidate: 300, tags: [MARKETPLACE_TAG], siFalla: () => [] }
  )
  return (await fn()).map(reviveCompany)
}

/**
 * Catálogo global de planes. Precio y nombre son idénticos para todo el
 * mundo —lo personalizado es la elegibilidad, y esa no pasa por aquí—, así que
 * se cachea como el resto de la vitrina. Sin fechas que revivir.
 */
export async function getPlanesPublic(
  filtros: { search?: string; category?: string; limit?: number } = {}
) {
  const fn = cacheProtegida(
    () => q.getPlanesPublic(filtros),
    ['mk-planes', JSON.stringify(filtros)],
    { revalidate: 120, tags: [MARKETPLACE_TAG], siFalla: () => [] }
  )
  return fn()
}

export const getCategoriesPublic =
  process.env.NODE_ENV === 'development'
    ? () => q.getCategoriesPublic().catch(() => [])
    : cacheProtegida(
        () => q.getCategoriesPublic(),
        ['mk-categories'],
        { revalidate: 3600, tags: [MARKETPLACE_TAG], siFalla: () => [] }
      )

/** Stats de plataforma para la landing: números — 10 min. */
export const getPlatformStats = cacheProtegida(
  () => q.getPlatformStats(),
  ['mk-platform-stats'],
  { revalidate: 600, tags: [MARKETPLACE_TAG], siFalla: () => ({ empresas: 0, membresiasActivas: 0, promocionesVigentes: 0, ciudades: 0 }) }
)

export async function getResenasEmpresa(companyId: string) {
  const fn = cacheProtegida(
    () => q.getResenasEmpresa(companyId),
    ['mk-resenas', companyId],
    { revalidate: 300, tags: [MARKETPLACE_TAG], siFalla: () => ({ promedio: null, total: 0, comentarios: [] }) }
  )
  return fn()
}

export async function getCompanyStats(companySlug: string) {
  const fn = cacheProtegida(
    () => q.getCompanyStats(companySlug),
    ['mk-company-stats', companySlug],
    { revalidate: 300, tags: [MARKETPLACE_TAG], siFalla: () => null }
  )
  return fn()
}

// ── Re-export sin caché ───────────────────────────────────────────────────────
// Personalizado por usuario u OG puntual (ya amortiguado por React.cache o de
// muy bajo tráfico): mantiene el swap de import como drop-in.
export {
  getClientePromociones,
  getPromotionOg,
  getPlanPublic,
  getPlanOg,
  getCompanyPlanesPublic,
} from '@/modules/marketplace/queries'
export { getCompanyPostsPublic, getSucursalesPublic } from '@/modules/marketplace/queries'
export type { PlatformStats } from '@/modules/marketplace/queries'

// ── Catálogo unificado (Commerce Core · F1.3) ────────────────────────────────

/**
 * Vitrina de una empresa. Cacheada como el resto del marketplace público; el
 * panel invalida el tag al publicar, pausar o editar (ver `catalog/actions.ts`).
 */
export async function getCatalogoPublicoDeEmpresa(companyId: string, limite = 24) {
  const fn = cacheProtegida(
    () => catalogoPublicoDeEmpresa(companyId, limite),
    ['mk-catalogo-empresa', companyId, String(limite)],
    { revalidate: 120, tags: [MARKETPLACE_TAG], siFalla: () => [] }
  )
  return fn()
}

/** Los ítems de una colección de banner (por ids), en orden. Mismo tag que la vitrina. */
export async function getItemsPublicosPorIds(companyId: string, ids: readonly string[]) {
  const fn = cacheProtegida(
    () => itemsPublicosPorIds(companyId, ids),
    ['mk-catalogo-coleccion', companyId, ids.join(',')],
    { revalidate: 120, tags: [MARKETPLACE_TAG], siFalla: () => [] }
  )
  return fn()
}

/** Lo que venden las empresas relacionadas con una (misma categoría de negocio). */
export async function getCatalogoDeEmpresasRelacionadas(companyId: string, limite = 12) {
  const fn = cacheProtegida(
    () => catalogoDeEmpresasRelacionadas(companyId, limite),
    ['mk-catalogo-relacionadas', companyId, String(limite)],
    { revalidate: 300, tags: [MARKETPLACE_TAG], siFalla: () => [] }
  )
  return fn()
}

export async function getCatalogoPublicoGlobal(filtros: FiltrosDescubrimiento = {}) {
  const fn = cacheProtegida(
    () => catalogoPublicoGlobal(filtros),
    ['mk-catalogo-global', JSON.stringify(filtros)],
    { revalidate: 120, tags: [MARKETPLACE_TAG], siFalla: () => ({ items: [], hayMas: false }) }
  )
  return fn()
}

/**
 * Ficha pública de un ítem. Pasa por el MISMO tag que la vitrina y el descubrimiento:
 * sin él, pausar un ítem o cambiar su precio dejaba la ficha sirviendo lo viejo hasta
 * 2 minutos (el `revalidateTag` del panel no la alcanzaba; hallazgo M3 de la auditoría
 * del 2026-10-07). `null` (no existe o no es público) también se cachea: tiene el mismo
 * TTL y el mismo tag, y publicar el ítem lo invalida.
 */
export async function getItemCatalogoPublico(companySlug: string, itemSlug: string) {
  const fn = cacheProtegida(
    () => itemCatalogoPublico(companySlug, itemSlug),
    ['mk-catalogo-item', companySlug, itemSlug],
    { revalidate: 120, tags: [MARKETPLACE_TAG], siFalla: () => null }
  )
  return fn()
}
