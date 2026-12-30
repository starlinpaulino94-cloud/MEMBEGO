/**
 * LO QUE EL INICIO NUEVO LEE DE MÁS (docs/rediseno/INICIO-IGUAL-A-LA-DEMO.md): productos con el precio de cada persona, «Tu membresía»
 * y «Mis negocios», la foto de cada categoría, los negocios cercanos y el pedido en camino. Solo corre con el diseño encendido.
 */
import { cacheProtegida } from '@/lib/cache-revalidacion'
import { sinEmpresa } from '@/lib/tenant'
import { capacidadesDeEmpresa } from '@/modules/capacidades/catalogo'
import { itemsDelInicio, type ItemDelInicio } from '@/modules/catalog/publico'
import { preciosDeTarjetasParaMi } from '@/modules/checkout/publico'
import { misClienteIds } from '@/modules/cliente/afiliacion'
import { leerOfertasPublicas } from '@/modules/deals/publico'
import { calcularDistanciaM } from '@/modules/geo/cercanos/distancia'
import { LocationService } from '@/modules/geo/ubicaciones/service'
import { MARKETPLACE_TAG } from '@/modules/marketplace/cached'
import { membresiaVigente } from '@/modules/membresia/vigencia'
import { rutaDeItem } from '@/modules/comercio/rutas'
import { EMPRESA_EN_VITRINA, promocionVigente } from '@/modules/promociones/vigencia'
import { getMisNegocios } from '@/modules/social/mis-negocios'
import type { SessionUser } from '@/types'
import {
  aProductoDelInicio,
  filasDeNegocios,
  pedidoEnCamino,
  type FilaDeNegocio,
  type MembresiaDelInicio,
  type PedidoDelInicio,
  type ProductoDelInicio,
} from './inicio-nuevo'
import type { EmpresaScrollItem } from './vista'

export interface MiBloque {
  readonly membresia: MembresiaDelInicio | null
  readonly negocios: readonly FilaDeNegocio[]
  /** Negocios donde tiene membresía activa (su slug): para que «Miembro» diga lo mismo en todo el Inicio. */
  readonly miembroDe: readonly string[]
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
          lavadosRestantes: true,
          lavadosBonoRestantes: true,
          plan: { select: { nombre: true, esIlimitado: true, lavadosIncluidos: true, imagenUrl: true } },
          company: { select: { name: true, bannerUrl: true, logoUrl: true, type: true, tipoNegocioCodigo: true, capacidades: true } },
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
          imagen: membresia.plan.imagenUrl ?? membresia.company.bannerUrl ?? membresia.company.logoUrl,
          ilimitada: membresia.plan.esIlimitado,
          incluidos: membresia.plan.lavadosIncluidos,
          restantes: membresia.lavadosRestantes + membresia.lavadosBonoRestantes,
          unidad: capacidadesDeEmpresa(membresia.company).categoria === 'CAR_WASH' ? 'lavado' : 'uso',
        }
      : null,
    negocios: filasDeNegocios(negocios),
    miembroDe: negocios.filter((n) => n.estado.activa).map((n) => n.company.slug),
  }
}

/** Cada producto con el precio que ESTA persona pagaría por una unidad (la misma cuenta que el carrito). */
export async function cargarProductos(filtro?: Parameters<typeof itemsDelInicio>[1]): Promise<ProductoDelInicio[]> {
  const items = await itemsDelInicio(undefined, filtro).catch((): ItemDelInicio[] => [])
  const porEmpresa = new Map<string, string[]>()
  for (const i of items) {
    if (i.origen !== 'EMPRESA' || !i.varianteId) continue
    porEmpresa.set(i.company.slug, [...(porEmpresa.get(i.company.slug) ?? []), i.varianteId])
  }
  const precios = Object.assign({}, ...(await Promise.all([...porEmpresa].map(([slug, ids]) => preciosDeTarjetasParaMi(slug, ids)))))
  return items.map((i) => aProductoDelInicio(i, rutaDeItem('app', i.company.slug, i.slug), (i.varianteId && precios[i.varianteId]) || null))
}

/** Los negocios de la franja, del más cercano al más lejano cuando la persona dijo dónde está. */
export async function negociosCercanos(user: SessionUser, negocios: readonly EmpresaScrollItem[]): Promise<EmpresaScrollItem[]> {
  const lista = [...negocios]
  if (!user.metadata.dbUserId || lista.length < 2) return lista
  const ubicacion = await LocationService.primaria(user.metadata.dbUserId).catch(() => null)
  const latitud = ubicacion?.latitud ?? ubicacion?.sector?.latitud
  const longitud = ubicacion?.longitud ?? ubicacion?.sector?.longitud
  if (latitud == null || longitud == null) return lista
  const coords = await sinEmpresa('inicio: dónde están los negocios de la franja', (tx) =>
    tx.company.findMany({ where: { id: { in: lista.map((n) => n.id) } }, select: { id: true, latitud: true, longitud: true } })
  ).catch(() => [])
  const distancia = new Map(
    coords.flatMap((c) => (c.latitud == null || c.longitud == null ? [] : [[c.id, calcularDistanciaM(latitud, longitud, c.latitud, c.longitud)] as const]))
  )
  return lista.sort((a, b) => (distancia.get(a.id) ?? Infinity) - (distancia.get(b.id) ?? Infinity))
}

/** El pedido que la persona tiene abierto, el más reciente. */
export async function cargarPedidoEnCamino(user: SessionUser): Promise<PedidoDelInicio | null> {
  const ids = await misClienteIds(user.supabaseId).catch(() => [])
  if (ids.length === 0) return null
  const p = await sinEmpresa('inicio: mi pedido abierto (todas mis fichas)', (tx) =>
    tx.membegoOrder.findFirst({
      where: { customerId: { in: ids }, status: { in: ['CREATED', 'AWAITING_MERCHANT', 'IN_PROGRESS', 'READY'] } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        status: true,
        company: { select: { name: true, logoUrl: true } },
        lines: {
          take: 1,
          orderBy: { createdAt: 'asc' },
          select: { variant: { select: { item: { select: { images: { take: 1, orderBy: { position: 'asc' }, select: { path: true, variantesBase: true } } } } } } },
        },
      },
    })
  ).catch(() => null)
  if (!p) return null
  return pedidoEnCamino({ id: p.id, status: p.status, empresa: p.company.name, logo: p.company.logoUrl, foto: p.lines[0]?.variant.item.images[0] ?? null })
}

/** Una foto por categoría: la de un producto publicado; si no hay, la de una oferta o promoción PÚBLICA. */
async function leerFotos(slugs: readonly string[]): Promise<Record<string, string>> {
  const items = await itemsDelInicio().catch((): ItemDelInicio[] => [])
  const pares = await Promise.all(
    slugs.map(async (slug) => {
      const item = items.find((i) => i.imageUrl && i.categorias.includes(slug))
      if (item?.imageUrl) return [slug, item.imageUrl] as const
      // Sin `para`: solo ofertas públicas, porque esto se guarda en caché para todos.
      const oferta = (await leerOfertasPublicas({ categoriaNegocio: slug, limite: 6 })).find((o) => o.imageUrl)
      if (oferta?.imageUrl) return [slug, oferta.imageUrl] as const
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
      return promo?.imagenUrl ? ([slug, promo.imagenUrl] as const) : null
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
