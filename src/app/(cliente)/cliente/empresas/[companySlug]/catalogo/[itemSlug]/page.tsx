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
import { BotonGuardar } from '@/components/cliente/descubrir/BotonGuardar'
import { FichaNueva } from '@/components/cliente/descubrir/FichaNueva'
import { negocioDeFicha, parecidosA } from '@/modules/descubrir/datos'
import { estaGuardado } from '@/modules/descubrir/guardados'
import { AccionObtenerOferta } from '@/components/deals/AccionObtenerOferta'
import { getAgendaConfig } from '@/modules/citas/queries'
import { rutaDeItem } from '@/modules/comercio/rutas'
import { porcentajeDeAhorro } from '@/modules/comercio/vitrina'
import { cuponesVivos } from '@/modules/deals/cupon-reserva'
import { ofertaEnLaFicha, ofertasAlReservar } from '@/modules/descubrir/reglas'

interface Props {
  params: Promise<{ companySlug: string; itemSlug: string }>
  /** `oferta`: la que se tocó para llegar aquí. `campaign`: la campaña de la que viene, que recibe el mérito del cupón. */
  searchParams: Promise<{ oferta?: string | string[]; campaign?: string | string[] }>
}

export async function generateMetadata({ params }: Pick<Props, 'params'>): Promise<Metadata> {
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
export default async function FichaDeItemEnLaAppPage({ params, searchParams }: Props) {
  const { companySlug, itemSlug } = await params
  const user = await requireRole('CLIENTE')
  const publica = await cargarFichaDeItem(companySlug, itemSlug, { supabaseId: user.supabaseId })
  if (!publica) notFound()
  const precios = publica.ofertas.length > 0 ? await preciosDeLaFichaParaMi(publica.item.company.slug, publica.item.variants.map((v) => v.id)) : {}
  const ficha = paraLaPersona(publica, precios)
  if (await redisenoEncendido(user.email)) {
    const { oferta: ofertaId, campaign } = await searchParams
    const campaignId = typeof campaign === 'string' && campaign && campaign.length <= 60 ? campaign : undefined
    const negocio = await negocioDeFicha(ficha.item.company.slug)
    const [parecidos, agenda, guardado] = await Promise.all([
      negocio ? parecidosA(ficha.item.id, negocio) : null,
      ficha.servicio && negocio ? getAgendaConfig(negocio.id).catch(() => null) : null,
      user.metadata.dbUserId ? estaGuardado(user.metadata.dbUserId, 'producto', ficha.item.id) : false,
    ])
    const { oferta, comoCupon } = ofertaEnLaFicha({
      pedida: publica.ofertas.find((o) => o.id === ofertaId) ?? null,
      mejor: ficha.mejorOferta,
      precios,
      vendePorCarrito: Boolean(ficha.pedido?.habilitado),
      reservaEnAgenda: Boolean(agenda?.activa),
      deCampana: Boolean(campaignId),
    })
    const base = rutaDeItem('app', ficha.item.company.slug, ficha.item.slug)
    const consulta = new URLSearchParams({ ...(oferta && oferta.id === ofertaId ? { oferta: oferta.id } : {}), ...(oferta && campaignId ? { campaign: campaignId } : {}) }).toString()
    const aqui = consulta ? `${base}?${consulta}` : base
    // Con agenda, la oferta se obtiene al reservar: el cupón que la persona ya tiene cuenta como su precio, aunque la oferta se haya acabado.
    const cupones = agenda?.activa && negocio ? await cuponesVivos(negocio.id, user.supabaseId, { varianteIds: ficha.item.variants.map((v) => v.id) }).catch(() => []) : []
    const reserva = ofertasAlReservar({ oferta, ofertas: ficha.ofertas, cupones })
    const vista = { ...ficha, mejorOferta: oferta, pct: oferta ? porcentajeDeAhorro(oferta) : null, notaOferta: oferta || reserva.cupon ? null : ficha.notaOferta }
    return (
      <>
        {/* El historial de navegación del buscador nuevo, solo en este teléfono. */}
        <RegistrarVisto id={ficha.item.id} quien={user.supabaseId} />
        <FichaNueva
          ficha={vista}
          negocio={negocio}
          parecidos={parecidos}
          porCarrito={!comoCupon}
          cupon={reserva.cupon}
          corazon={<BotonGuardar key={ficha.item.id} tipo="producto" id={ficha.item.id} guardado={guardado} />}
          compra={CompraDeLaFicha({
            ficha,
            precios,
            nuevo: {
              agenda: agenda?.activa ? { volver: aqui, ofertas: reserva.porVariante, campaignId } : null,
              inicial: reserva.cupon?.varianteId ?? oferta?.varianteId,
              obtener: oferta && comoCupon && !ficha.agotado && !agenda?.activa ? <AccionObtenerOferta oferta={oferta} retorno={aqui} campaignId={campaignId} nuevo /> : null,
            },
          })}
        />
      </>
    )
  }
  return <FichaDeItem ficha={ficha} espacio="app" ranuraOferta={null} ranuraCompra={<CompraDeLaFicha ficha={ficha} precios={precios} />} />
}
