import 'server-only'
import { conEmpresa, sinEmpresa, type Tx } from '@/lib/tenant'
import { itemsDelInicio, MAX_ITEMS_PUBLICOS, type ItemDelInicio } from '@/modules/catalog/publico'
import { rutaDeItem } from '@/modules/comercio/rutas'
import { candidatasParaCarritoEnTx } from '@/modules/deals/carrito'
import { empresaOfreceOfertas } from '@/modules/deals/publico'
import { empresaRecibePedidos } from '@/modules/orders/publico'
import { NO_DISPONIBLE, type ArticuloDelCarrito, type OfertaPosible, type RenglonAlDetalle, type TiendaAlDetalle } from './carrito-nuevo'
import { MAX_LINEAS_CARRITO } from './domain'
import { fichaDeQuienPregunta } from './publico'
import { resumenDelCarritoEnTx } from './service'

/**
 * EL CARRITO DEL DISEÑO NUEVO · lo que el servidor sabe de cada renglón: foto, opciones, precio de quien mira y cuántas quedan.
 *
 * No inventa reglas. QUÉ es público lo decide `itemsDelInicio` (el mismo filtro de la vitrina); CUÁNTO vale y qué oferta aplica lo decide
 * `resumenDelCarritoEnTx` y `candidatasParaCarritoEnTx`, los mismos que cobran. Lo que dejó de ser público vuelve sin nombre, foto ni precio.
 */

/** Cuántas se pueden recoger juntas de cada variante: un pedido sale de UNA sucursal, así que manda la que más tiene. */
async function existenciasEnTx(tx: Tx, companyId: string, varianteIds: readonly string[]): Promise<Map<string, number>> {
  const sucursales = await tx.sucursal.findMany({ where: { companyId, activa: true }, select: { id: true } })
  const mayor = new Map<string, number>()
  const anotar = (id: string, n: number) => mayor.set(id, Math.max(mayor.get(id) ?? 0, n))
  for (const s of sucursales) {
    // El mismo resumen que usa el pago, con la sucursal puesta: así «quedan» significa lo mismo en las dos pantallas.
    const r = await resumenDelCarritoEnTx(tx, companyId, varianteIds.map((varianteId) => ({ varianteId, cantidad: 1 })), s.id)
    for (const x of r.renglones) if (x.existencias !== null) anotar(x.varianteId, x.existencias)
  }
  return mayor
}

function aArticulo(item: ItemDelInicio, varianteId: string, d: { precio: string; quedan: number | null; ofertas: OfertaPosible[]; nota: string | null }): ArticuloDelCarrito | null {
  const v = item.variants.find((x) => x.id === varianteId)
  if (!v) return null
  return {
    itemId: item.id,
    nombre: item.name,
    opcion: item.hasVariants ? v.name : null,
    opciones: item.hasVariants ? item.variants.map((x) => ({ id: x.id, nombre: x.name, disponible: x.available })) : [],
    imagen: item.imageUrl,
    href: rutaDeItem('app', item.company.slug, item.slug),
    servicio: item.type === 'SERVICE',
    categoria: item.categorias[0] ?? null,
    moneda: item.currency,
    precio: Number(d.precio),
    antes: v.compareAtPrice === null ? null : Number(v.compareAtPrice),
    ofertas: d.ofertas,
    nota: d.ofertas.length > 0 ? null : d.nota,
    quedan: d.quedan,
  }
}

const nada = (varianteId: string): RenglonAlDetalle => ({ varianteId, articulo: null, problema: NO_DISPONIBLE })

/** Con qué ficha se miran los precios de un negocio. La de siempre es la de la sesión; `COMO_VISITANTE` ve lo que ve cualquiera. */
export type FichaPara = (companyId: string) => Promise<string | null>
export const COMO_VISITANTE: FichaPara = async () => null

export async function carritoAlDetalle(varianteIds: readonly string[], fichaPara: FichaPara = fichaDeQuienPregunta): Promise<TiendaAlDetalle[]> {
  const ids = [...new Set(varianteIds)]
  if (ids.length === 0) return []
  const variantes = await sinEmpresa('carrito: de qué producto y negocio es cada opción', (tx) =>
    tx.catalogVariant.findMany({ where: { id: { in: ids } }, select: { id: true, catalogItemId: true, companyId: true, price: true, item: { select: { company: { select: { slug: true } } } } } })
  )
  const itemIds = [...new Set(variantes.map((v) => v.catalogItemId))]
  const tandas = Array.from({ length: Math.ceil(itemIds.length / MAX_ITEMS_PUBLICOS) }, (_, i) => itemIds.slice(i * MAX_ITEMS_PUBLICOS, (i + 1) * MAX_ITEMS_PUBLICOS))
  const items = new Map((await Promise.all(tandas.map((t) => itemsDelInicio(undefined, { ids: t })))).flat().map((i) => [i.id, i]))

  const orden = new Map(ids.map((id, i) => [id, i]))
  const porEmpresa = new Map<string, typeof variantes>()
  for (const v of [...variantes].sort((a, b) => orden.get(a.id)! - orden.get(b.id)!)) porEmpresa.set(v.companyId, [...(porEmpresa.get(v.companyId) ?? []), v])

  return Promise.all(
    [...porEmpresa].map(async ([companyId, suyas]): Promise<TiendaAlDetalle> => {
      const slug = suyas[0]!.item.company.slug
      const vivas = suyas.filter((v) => items.get(v.catalogItemId)?.origen === 'EMPRESA').slice(0, MAX_LINEAS_CARRITO)
      if (vivas.length === 0 || !(await empresaRecibePedidos(companyId))) return { slug, nombre: null, renglones: suyas.map((v) => nada(v.id)) }
      const conOfertas = await empresaOfreceOfertas(companyId)
      const customerId = conOfertas ? await fichaPara(companyId) : null
      // Un pedido es de UNA moneda, y eso se dice al pagar: aquí cada producto se mira sin que otro en otra moneda lo tache.
      const monedas = [...new Set(vivas.map((v) => items.get(v.catalogItemId)!.currency))]
      const { renglones, quedan, candidatas, notas } = await conEmpresa(companyId, async (tx) => {
        const grupos = monedas.map((m) => vivas.filter((v) => items.get(v.catalogItemId)!.currency === m).map((v) => v.id))
        const renglones = new Map<string, { precio: string; problema: string | null }>()
        const quedan = new Map<string, number>()
        for (const ids of grupos) {
          const r = await resumenDelCarritoEnTx(tx, companyId, ids.map((varianteId) => ({ varianteId, cantidad: 1 })), null)
          for (const x of r.renglones) renglones.set(x.varianteId, x)
          for (const [id, n] of await existenciasEnTx(tx, companyId, ids)) quedan.set(id, n)
        }
        const sanas = vivas.filter((v) => renglones.get(v.id)?.problema === null && quedan.get(v.id) !== 0)
        const o = conOfertas ? await candidatasParaCarritoEnTx(tx, companyId, sanas, { customerId, locationId: null }) : { candidatas: [], notas: new Map<string, string>() }
        return { renglones, quedan, ...o }
      })
      return {
        slug,
        nombre: items.get(vivas[0]!.catalogItemId)!.company.name,
        renglones: suyas.map((v) => {
          const r = renglones.get(v.id)
          const item = items.get(v.catalogItemId)
          if (!r || !item || r.problema !== null) return nada(v.id)
          const cuantas = quedan.get(v.id) ?? null
          const ofertas = candidatas
            .filter((c) => c.varianteId === v.id)
            .map((c) => ({ dealId: c.dealId, ahorro: c.ahorro.toNumber(), dias: c.dias, termina: c.termina?.toISOString() ?? null, soloNuevos: c.soloNuevos }))
          const articulo = aArticulo(item, v.id, { precio: r.precio, quedan: cuantas, ofertas, nota: notas.get(v.id) ?? null })
          return articulo ? { varianteId: v.id, articulo, problema: cuantas === 0 ? NO_DISPONIBLE : null } : nada(v.id)
        }),
      }
    })
  )
}
