import type { Metadata } from 'next'
import { requireRole } from '@/lib/auth/guards'
import { notFound } from 'next/navigation'
import { SITE_NAME } from '@/lib/site'
import { getItemCatalogoPublico } from '@/modules/marketplace/cached'
import { cargarFichaDeItem, paraLaPersona } from '@/modules/comercio/ficha-item'
import { preciosDeLaFichaParaMi } from '@/modules/checkout/publico'
import { FichaDeItem } from '@/components/catalogo/FichaDeItem'
import { CompraDeLaFicha } from '@/components/catalogo/AccionesDeCompra'
import { RegistrarVisto } from '@/components/cliente/descubrir/RegistrarVisto'
import { redisenoEncendido } from '@/modules/rediseno/interruptor'
import { FichaNueva } from '@/components/cliente/descubrir/FichaNueva'
import { negocioDeFicha, parecidosA } from '@/modules/descubrir/datos'
import { cargarProductos } from '@/modules/home/inicio-nuevo-datos'

interface Props {
  params: Promise<{ companySlug: string; itemSlug: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { companySlug, itemSlug } = await params
  const item = await getItemCatalogoPublico(companySlug, itemSlug)
  // La app no se indexa: su ficha es la de la landing, que es la que se comparte.
  return { title: `${item?.name ?? 'Producto'} · ${SITE_NAME}`, robots: { index: false, follow: false } }
}

/**
 * La ficha de un producto o servicio DENTRO DE LA APP: aquí se agrega al carrito o
 * se reserva, con UN solo botón; la oferta la aplica el carrito. Lo mismo que se ve
 * en la landing (`FichaDeItem`), con el precio que le toca a quien mira y el botón de
 * verdad en lugar del traspaso.
 *
 * La sesión de CLIENTE la exige el layout de `/cliente`. «No existe» y «no es
 * público» se ven igual que en la landing: mismo cargador.
 */
export default async function FichaDeItemEnLaAppPage({ params }: Props) {
  const { companySlug, itemSlug } = await params
  const user = await requireRole('CLIENTE')
  const publica = await cargarFichaDeItem(companySlug, itemSlug, { supabaseId: user.supabaseId })
  if (!publica) notFound()
  const precios = publica.ofertas.length > 0 ? await preciosDeLaFichaParaMi(publica.item.company.slug, publica.item.variants.map((v) => v.id)) : {}
  const ficha = paraLaPersona(publica, precios)
  if (await redisenoEncendido(user.email)) {
    const negocio = await negocioDeFicha(ficha.item.company.slug)
    const ids = negocio ? await parecidosA(ficha.item.id, negocio) : []
    const porId = new Map((ids.length > 0 ? await cargarProductos({ ids }) : []).map((p) => [p.id, p]))
    return (
      <>
        {/* El historial de navegación del buscador nuevo, solo en este teléfono. */}
        <RegistrarVisto id={ficha.item.id} quien={user.supabaseId} />
        <FichaNueva
          ficha={ficha}
          negocio={negocio}
          parecidos={ids.flatMap((id) => porId.get(id) ?? [])}
          compra={ficha.pedido?.habilitado ? <CompraDeLaFicha ficha={ficha} precios={precios} nuevo /> : null}
        />
      </>
    )
  }
  return <FichaDeItem ficha={ficha} espacio="app" ranuraOferta={null} ranuraCompra={<CompraDeLaFicha ficha={ficha} precios={precios} />} />
}
