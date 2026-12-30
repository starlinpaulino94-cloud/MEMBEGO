import { getItemCatalogoPublico } from '@/modules/marketplace/cached'
import { opcionesDePedidoPublico } from '@/modules/orders/publico'
import { ofertasPublicas } from '@/modules/deals/publico'
import type { OfertaPublica } from '@/modules/deals/publico-nucleo'
import { esServicio, porcentajeDeAhorro } from '@/modules/comercio/vitrina'

/**
 * LOS DATOS DE LA FICHA DE UN PRODUCTO O SERVICIO — UNA SOLA VEZ.
 *
 * La ficha se pinta en dos espacios: la landing (consulta, SEO, enlaces
 * compartidos) y la app del cliente (donde se pide, se reserva y se obtiene la
 * oferta). Las dos leen lo mismo, con las mismas reglas de visibilidad, y por eso
 * se cargan aquí y no en cada página: así «no existe» y «no es público» (borrador,
 * pausado, otra empresa sin la capacidad…) se ven EXACTAMENTE igual en ambos.
 *
 * Nada de esto es una operación: es lectura. Quien opera es la app.
 */
export async function cargarFichaDeItem(companySlug: string, itemSlug: string, para?: { supabaseId: string }) {
  const item = await getItemCatalogoPublico(companySlug, itemSlug)
  if (!item) return null
  // El slug de la oferta Membego (Supply), no su ruta: la ruta depende del espacio donde se pinta la ficha.
  const ofertaSlug = item.origen === 'SUPPLY' && item.ofertaSlug ? item.ofertaSlug : null
  // Pedir es de los productos de la EMPRESA: las ofertas de Membego se compran por su propio checkout.
  const pedido = item.origen === 'EMPRESA' ? await opcionesDePedidoPublico(item.company.slug) : null
  const ofertasDeLaEmpresa = item.origen === 'EMPRESA' ? await ofertasPublicas({ companySlug: item.company.slug, limite: 24, para }).catch(() => []) : []
  // Las ofertas VIVAS sobre este ítem (sus variantes). Si hay varias, la de menor precio va primero.
  const ofertas = ofertasDeLaEmpresa.filter((o) => o.itemSlug === item.slug).sort((a, b) => Number(a.precioAhora) - Number(b.precioAhora))
  const mejorOferta = (ofertas[0] ?? null) as OfertaPublica | null
  return {
    item,
    ofertaSlug,
    pedido,
    ofertas,
    mejorOferta,
    pct: mejorOferta ? porcentajeDeAhorro(mejorOferta) : null,
    agotado: item.disponibilidad === 'AGOTADO',
    servicio: esServicio(item),
    /** Solo en la app: por qué la oferta anunciada no le toca a quien mira (ver `paraLaPersona`). */
    notaOferta: null as string | null,
  }
}

/**
 * La ficha tal como le toca a UNA persona: la oferta que ya usó (o que es solo para nuevos y ella no lo es) no se le anuncia
 * como precio; se le dice por qué. `precios` sale del mismo resumen que el carrito, así que la ficha no promete otra cosa.
 */
export function paraLaPersona(ficha: FichaDeItemDatos, precios: Record<string, { oferta: { ahorro: string } | null; notaOferta: string | null }>): FichaDeItemDatos {
  const ofertas = ficha.ofertas.filter((o) => {
    const p = precios[o.varianteId]
    // Sin dato de esa variante (agotada, no se puede pedir) se deja lo público.
    return !p || p.oferta?.ahorro === o.ahorro
  })
  const mejorOferta = ofertas[0] ?? null
  const nota = mejorOferta ? null : (ficha.ofertas.map((o) => precios[o.varianteId]?.notaOferta).find(Boolean) ?? null)
  return { ...ficha, ofertas, mejorOferta, pct: mejorOferta ? porcentajeDeAhorro(mejorOferta) : null, notaOferta: nota }
}

export type FichaDeItemDatos = NonNullable<Awaited<ReturnType<typeof cargarFichaDeItem>>>
