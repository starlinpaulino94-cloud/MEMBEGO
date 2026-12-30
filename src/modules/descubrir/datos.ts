/**
 * LO QUE EL BUSCADOR NUEVO NECESITA PARA SUGERIR: nombres de productos, negocios y categorías que hoy son públicos.
 * Se guarda en caché para todos, así que aquí no entra nada que dependa de quién mira ni de a quién va dirigido.
 */
import { cacheProtegida } from '@/lib/cache-revalidacion'
import { nombresPublicados } from '@/modules/catalog/publico'
import { MARKETPLACE_TAG } from '@/modules/marketplace/cached'
import { getCategoriesPublic, getCompaniesPublic } from '@/modules/marketplace/queries'
import type { NombreConFoto } from './reglas'

export interface NegocioSugerido {
  readonly nombre: string
  readonly href: string
  readonly logo: string | null
  readonly ciudad: string | null
}

export interface Vocabulario {
  readonly productos: readonly NombreConFoto[]
  readonly negocios: readonly NegocioSugerido[]
  readonly categorias: readonly string[]
}

async function leerVocabulario(): Promise<Vocabulario> {
  const [productos, negocios, categorias] = await Promise.all([
    nombresPublicados(),
    getCompaniesPublic({ limit: 100 }),
    getCategoriesPublic(),
  ])
  return {
    productos,
    negocios: negocios.map((n) => ({ nombre: n.name, href: `/cliente/empresas/${n.slug}`, logo: n.logoUrl, ciudad: n.ciudad })),
    categorias: categorias.map((c) => c.name),
  }
}

export function vocabularioDelBuscador(): Promise<Vocabulario> {
  return cacheProtegida(leerVocabulario, ['buscador-vocabulario'], {
    revalidate: 300,
    tags: [MARKETPLACE_TAG],
    siFalla: () => ({ productos: [], negocios: [], categorias: [] }),
  })()
}
