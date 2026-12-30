import { notFound } from 'next/navigation'
import { requireRole } from '@/lib/auth/guards'
import { getPromotionDetail, getResenasEmpresa } from '@/modules/marketplace/cached'
import { PromocionNueva } from '@/components/cliente/descubrir/PromocionNueva'
import { negocioDeFicha } from '@/modules/descubrir/datos'
import { cargarProductos } from '@/modules/home/inicio-nuevo-datos'
import { getGuardadasIds } from '@/modules/social/queries'
import { redisenoEncendido } from '@/modules/rediseno/interruptor'
import { estadoLimiteCliente } from '@/modules/promociones/compra'
import { fichaEnEmpresa } from '@/modules/cliente/afiliacion'
import { PromotionDetail } from '@/components/marketplace/PromotionDetail'
import { ComprarPromoButton } from '@/components/cliente/ComprarPromoButton'

export const dynamic = 'force-dynamic'

interface ClientePromocionPageProps {
  params: Promise<{ id: string }>
  searchParams: Promise<{ retorno?: string }>
}

/**
 * Detalle de promoción INTERNO. Reutiliza <PromotionDetail mode="app" /> para
 * que el cliente autenticado no salga a la Landing.
 *
 * ────────────────────────────────────────────────────────────────────────────
 * EL BOTÓN DE ADQUIRIR YA NO DEPENDE DE LA EMPRESA
 *
 * Aquí había una condición `promotion.venta && esMiEmpresa`: en una promoción
 * de otro negocio el botón NO se dibujaba y lo único que quedaba era «Ver
 * empresa y sus planes». Una recompensa que se puede reclamar se veía igual
 * que un folleto.
 *
 * Ahora basta con que la promoción esté a la venta. El alta en esa empresa y su
 * seguimiento son consecuencia de reclamarla, no un trámite previo — la regla
 * vive en `compraActions`, que es quien de verdad la aplica; esta pantalla solo
 * deja de esconder la puerta.
 *
 * `retorno` preserva el contexto de ubicación (volver al detalle de empresa).
 */
export default async function ClientePromocionPage({
  params,
  searchParams,
}: ClientePromocionPageProps) {
  const user = await requireRole('CLIENTE')
  const { id } = await params
  const { retorno } = await searchParams

  const promotion = await getPromotionDetail(id, { supabaseId: user.supabaseId })
  if (!promotion) notFound()

  const esMiEmpresa = promotion.company.id === user.metadata.companyId

  // Límite por cliente (ej. "primer lavado gratis" = un solo uso): si ya llegó
  // al tope, el botón muestra "ya adquirida" en vez de dejar reintentar.
  //
  // Se cuenta contra la ficha que la persona tenga EN LA EMPRESA DE LA
  // PROMOCIÓN, que no tiene por qué ser la activa. Usando la activa, alguien
  // que ya reclamó los tacos vería el botón como si nunca lo hubiera hecho y se
  // toparía con el rechazo al pulsarlo.
  const miFicha = await fichaEnEmpresa(user.supabaseId, promotion.company.id)
  const limite =
    promotion.venta && miFicha
      ? await estadoLimiteCliente(miFicha, promotion.id, promotion.venta.limitePorCliente)
      : { limite: null, adquiridas: 0, alcanzado: false }

  const nuevo = await redisenoEncendido(user.email)
  const boton = (venta: NonNullable<typeof promotion.venta>) => (
    <ComprarPromoButton
      nuevo={nuevo}
      promocionId={promotion.id}
      precio={venta.precio}
      agotada={venta.agotada}
      yaAdquirida={limite.alcanzado}
      unSoloUso={venta.limitePorCliente === 1}
      retorno={retorno}
      // Negocio que la persona todavía no tiene: el botón lo dice antes de
      // pulsarlo. Empezar a seguir a alguien es un efecto que se avisa, no
      // una letra pequeña.
      empresaNueva={!esMiEmpresa && !miFicha}
      empresa={promotion.company.name}
    />
  )

  if (nuevo) {
    const [negocio, resenas, guardadas, productos] = await Promise.all([
      negocioDeFicha(promotion.company.slug),
      getResenasEmpresa(promotion.company.id),
      getGuardadasIds(user.metadata.dbUserId).catch(() => new Set<string>()),
      cargarProductos().catch(() => []),
    ])
    return (
      <PromocionNueva
        promotion={promotion}
        retorno={retorno}
        comprarSlot={promotion.venta ? boton(promotion.venta) : undefined}
        negocio={negocio}
        resenas={resenas}
        guardada={guardadas.has(promotion.id)}
        masDelNegocio={productos.filter((p) => p.empresaSlug === promotion.company.slug && !p.agotado)}
      />
    )
  }

  return <PromotionDetail mode="app" promotion={promotion} retorno={retorno} comprarSlot={promotion.venta ? boton(promotion.venta) : undefined} />
}
