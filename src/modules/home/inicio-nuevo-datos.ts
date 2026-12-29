/**
 * LO QUE EL INICIO NUEVO LEE DE MÁS: «Tu membresía» con «Mis negocios», y la foto de cada categoría.
 * Solo corre con el diseño encendido.
 */
import { cacheProtegida } from '@/lib/cache-revalidacion'
import { sinEmpresa } from '@/lib/tenant'
import { leerOfertasPublicas } from '@/modules/deals/publico'
import { MARKETPLACE_TAG } from '@/modules/marketplace/cached'
import { membresiaVigente } from '@/modules/membresia/vigencia'
import { EMPRESA_EN_VITRINA, promocionVigente } from '@/modules/promociones/vigencia'
import { getMisNegocios } from '@/modules/social/mis-negocios'
import type { SessionUser } from '@/types'
import { filasDeNegocios, type FilaDeNegocio, type MembresiaDelInicio } from './inicio-nuevo'

export interface MiBloque {
  readonly membresia: MembresiaDelInicio | null
  readonly negocios: readonly FilaDeNegocio[]
  /** Negocios donde tiene membresía activa (su slug): para que «Miembro» diga lo mismo en todo el Inicio. */
  readonly miembroDe: readonly string[]
}

function usoDe(m: {
  lavadosRestantes: number
  lavadosBonoRestantes: number
  plan: { esIlimitado: boolean; lavadosIncluidos: number }
}): string {
  if (m.plan.esIlimitado) return 'Uso ilimitado'
  if (m.plan.lavadosIncluidos <= 0) return 'Membresía activa'
  const usos = m.lavadosRestantes + m.lavadosBonoRestantes
  if (usos <= 0) return 'Sin usos disponibles'
  return usos === 1 ? 'Te queda 1 uso' : `Te quedan ${usos} usos`
}

/** La membresía activa más reciente y los tres primeros negocios de la persona. Si algo falla, ese trozo no se pinta. */
export async function cargarMiBloque(user: SessionUser): Promise<MiBloque> {
  const [negocios, membresia] = await Promise.all([
    user.metadata.dbUserId ? getMisNegocios(user.metadata.dbUserId).catch(() => []) : Promise.resolve([]),
    sinEmpresa('inicio: la membresía activa de la persona, en cualquier negocio', (tx) =>
      tx.membership.findFirst({
        where: { cliente: { supabaseId: user.supabaseId }, ...membresiaVigente() },
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        select: {
          id: true,
          fechaVencimiento: true,
          lavadosRestantes: true,
          lavadosBonoRestantes: true,
          plan: { select: { nombre: true, esIlimitado: true, lavadosIncluidos: true } },
          company: { select: { name: true, bannerUrl: true, logoUrl: true } },
        },
      })
    ).catch(() => null),
  ])

  return {
    membresia: membresia
      ? {
          id: membresia.id,
          plan: membresia.plan.nombre,
          empresa: membresia.company.name,
          imagen: membresia.company.bannerUrl ?? membresia.company.logoUrl,
          uso: usoDe(membresia),
          vence: membresia.fechaVencimiento?.toISOString() ?? null,
        }
      : null,
    negocios: filasDeNegocios(negocios),
    miembroDe: negocios.filter((n) => n.estado.activa).map((n) => n.company.slug),
  }
}

/** Una foto por categoría, sacada de una promoción PÚBLICA y vigente o, si no hay, de una oferta pública. */
async function leerFotos(slugs: readonly string[]): Promise<Record<string, string>> {
  const pares = await Promise.all(
    slugs.map(async (slug) => {
      const promo = await sinEmpresa('inicio: foto pública de una categoría', (tx) =>
        tx.promocion.findFirst({
          where: {
            ...promocionVigente(new Date()),
            visibilidad: 'publica',
            imagenUrl: { not: null },
            company: { ...EMPRESA_EN_VITRINA, categories: { some: { category: { slug } } } },
          },
          orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
          select: { imagenUrl: true },
        })
      )
      if (promo?.imagenUrl) return [slug, promo.imagenUrl] as const
      // Sin `para`: solo ofertas públicas, porque esto se guarda en caché para todos.
      const oferta = (await leerOfertasPublicas({ categoriaNegocio: slug, limite: 6 })).find((o) => o.imageUrl)
      return oferta?.imageUrl ? ([slug, oferta.imageUrl] as const) : null
    })
  )
  return Object.fromEntries(pares.filter((p) => p !== null))
}

export function fotosDeCategorias(slugs: readonly string[]): Promise<Record<string, string>> {
  if (slugs.length === 0) return Promise.resolve({})
  return cacheProtegida(() => leerFotos(slugs), ['inicio-fotos-categorias', slugs.join(',')], {
    revalidate: 300,
    tags: [MARKETPLACE_TAG],
    siFalla: () => ({}),
  })()
}
