import type { FichaDeItemDatos } from '@/modules/comercio/ficha-item'
import { ETIQUETA_DISPONIBILIDAD } from '@/modules/catalog/publico-nucleo'
import { AgregarAlCarrito, type FichaDeCompra } from '@/components/checkout/AgregarAlCarrito'
import type { PrecioParaLaPersona } from '@/modules/checkout/service'

/**
 * LO QUE OPERA EN LA FICHA DE UN PRODUCTO O SERVICIO: UN solo camino, el carrito (o «Reservar», que es el carrito y el
 * paso a enviarlo). La oferta viva la aplica el carrito solo: no hay un botón aparte para «obtenerla».
 *
 * Solo lo importa la página de la ficha DENTRO DE LA APP (`/cliente/...`). La
 * landing no lo importa nunca, ni directa ni transitivamente: sus fichas son de
 * consulta y llevan a la app mediante `TraspasoALaApp`. La guardia
 * `tests/separacion-landing-app.test.ts` lo vigila.
 */
export function CompraDeLaFicha({ ficha, precios, nuevo }: { ficha: FichaDeItemDatos; precios: Record<string, PrecioParaLaPersona>; nuevo?: Pick<FichaDeCompra, 'agenda' | 'obtener' | 'inicial'> }) {
  const { item, pedido, servicio } = ficha
  // En el diseño nuevo también se opera sin carrito: lo que se reserva en la agenda o se obtiene como cupón.
  const sinCarrito = Boolean(nuevo?.agenda || nuevo?.obtener)
  if (!sinCarrito) {
    if (!pedido?.habilitado) return null
  }
  return (
    <AgregarAlCarrito
      companySlug={item.company.slug}
      moneda={item.currency}
      conVariantes={item.hasVariants}
      servicio={servicio}
      nuevo={nuevo && { ...nuevo, servicio: item.name, sucursales: pedido?.sucursales ?? [] }}
      variantes={item.variants.map((v) => {
        const atributos = Object.values(v.attributes).join(' · ')
        const detalle = [atributos !== v.name ? atributos : '', v.disponibilidad !== 'DISPONIBLE' ? ETIQUETA_DISPONIBILIDAD[v.disponibilidad] : ''].filter(Boolean).join(' · ')
        return { id: v.id, name: v.name, price: v.price, precioConOferta: precios[v.id]?.oferta ? precios[v.id].precio : undefined, available: v.available, detalle }
      })}
    />
  )
}
