import { AccionObtenerOferta } from '@/components/deals/AccionObtenerOferta'
import { FollowButton } from '@/components/public/FollowButton'
import { ObtenerPlanBoton } from '@/components/membresia/ObtenerPlanBoton'
import { notFound } from 'next/navigation'
import { requireRole } from '@/lib/auth/guards'
import { CompanyProfile } from '@/components/marketplace/CompanyProfile'
import { TiendaNueva } from '@/components/cliente/descubrir/TiendaNueva'
import { redisenoEncendido } from '@/modules/rediseno/interruptor'
import { CtaEmpresa } from '@/components/cliente/CtaEmpresa'
import { fichaEnEmpresa } from '@/modules/cliente/afiliacion'
import { contarOfertasReservadas, getPromocionesDeEmpresaParaMi, getSeguidasIds } from '@/modules/social/queries'
import { getEstadoEnNegocio } from '@/modules/social/mis-negocios'
import { getAgendaConfig } from '@/modules/citas/queries'
import { CandadoOfertas } from '@/components/cliente/CandadoOfertas'
import { UnirseAlNegocio } from '@/components/cliente/UnirseAlNegocio'
import {
  getCompanyPublic,
  getCompanyStats,
  getCompanyPlanesPublic,
  getCompanyPostsPublic,
  getSucursalesPublic,
} from '@/modules/marketplace/cached'
import { getRegionalPrefs } from '@/modules/empresas/regional'
import { getCompanyResenas, getMiResena } from '@/modules/resenas/queries'
import { ResenaForm } from '@/components/marketplace/ResenaForm'
import { requisitosPara } from '@/modules/elegibilidad'
import { decisionCtaPlanes } from '@/modules/marketplace/conversion'
import { companyIdPorSlug, excursionesPublicas } from '@/modules/excursiones/catalogo/public-queries'
import { getCatalogoPublicoDeEmpresa } from '@/modules/marketplace/cached'
import { ofertasPublicas } from '@/modules/deals/publico'

export const dynamic = 'force-dynamic'

interface ClienteEmpresaPageProps {
  params: Promise<{ companySlug: string }>
  searchParams: Promise<{ sucursal?: string; origen?: string }>
}

/**
 * Perfil de empresa INTERNO. Misma información que el perfil público pero
 * renderizado dentro del AppShell: el cliente autenticado nunca sale a la
 * Landing. Reutiliza <CompanyProfile mode="app" />.
 *
 * Fase 4 · conversión desde el mapa: el detalle es sucursal-consciente
 * (`?sucursal=<id>&origen=cerca`). Se resalta la sucursal elegida en el mapa,
 * se indica que las ofertas/membresías son canjeables en ella (en el modelo
 * actual son de la empresa completa, sin acotación por sucursal), el botón
 * volver regresa al mapa, y el CTA de planes respeta la elegibilidad del
 * negocio (car wash sin vehículo → onboarding → regreso).
 */
export default async function ClienteEmpresaPage({
  params,
  searchParams,
}: ClienteEmpresaPageProps) {
  const user = await requireRole('CLIENTE')
  const { companySlug } = await params
  const { sucursal: sucursalParam, origen } = await searchParams
  const esDeCerca = origen === 'cerca'

  const company = await getCompanyPublic(companySlug)
  if (!company) notFound()

  /**
   * QUIÉN ES ESTA PERSONA EN ESTE NEGOCIO.
   *
   * ──────────────────────────────────────────────────────────────────────────
   * LO QUE SE PREGUNTABA ANTES
   *
   * `company.id === user.metadata.companyId` — es decir, «¿es este el negocio
   * ACTIVO de su sesión?». No es la misma pregunta. Alguien que es cliente de
   * este negocio desde hace un año, pero con la sesión apuntando a otro, caía
   * en la rama de «empresa ajena»: sin botón, sin elegibilidad, con el perfil
   * convertido en un folleto.
   *
   * La pregunta correcta es si tiene FICHA aquí, y eso lo contesta
   * `fichaEnEmpresa`. Es la misma corrección que la fase 4 hizo en «Mi
   * Membego», ahora del lado del negocio.
   */
  const fichaAqui = await fichaEnEmpresa(user.supabaseId, company.id)
  const esCliente = fichaAqui != null
  const esActiva = company.id === user.metadata.companyId

  const [stats, planes, promotions, posts, prefs, resenas, miResena, sucursales, sigo, excursionesData, catalogo, ofertas] =
    await Promise.all([
      getCompanyStats(companySlug),
      getCompanyPlanesPublic(company.id),
      // Sus ofertas PRIVADAS incluidas si esta persona es cliente aquí: son
      // exactamente las que sí puede canjear, y el perfil del negocio es la
      // pantalla que existe para contarle qué ofrece.
      getPromocionesDeEmpresaParaMi(company.id, user.supabaseId, 12),
      getCompanyPostsPublic(company.id),
      getRegionalPrefs(company.id),
      getCompanyResenas(company.id),
      getMiResena(company.id, user.supabaseId),
      getSucursalesPublic(company.id),
      getSeguidasIds(user.metadata.dbUserId).then((s) => s.has(company.id)).catch(() => false),
      companyIdPorSlug(companySlug).then((cid) =>
        cid ? excursionesPublicas(cid) : Promise.resolve([])
      ),
      // Lo que la empresa VENDE y sus OFERTAS: la misma vitrina que ve el público.
      // Antes el perfil dentro de la app no traía ni productos ni ofertas.
      getCatalogoPublicoDeEmpresa(company.id, 24).catch(() => []),
      ofertasPublicas({ companySlug, limite: 12, para: { supabaseId: user.supabaseId } }).catch(() => []),
    ])

  // Su estado aquí, cuántas ofertas le faltan por ver y si hay agenda para reservar.
  const [estado, reservadas, agenda] = await Promise.all([
    getEstadoEnNegocio({ supabaseId: user.supabaseId, companyId: company.id, sigo, esCliente }).catch(() => null),
    esCliente ? 0 : contarOfertasReservadas(company.id),
    getAgendaConfig(company.id).catch(() => null),
  ])

  const excursiones = excursionesData.map((exc) => ({
    id: exc.id,
    nombre: exc.nombre,
    slug: exc.slug,
    portadaUrl: exc.portadaUrl,
    categoria: exc.categoria,
    moneda: exc.moneda,
    duracionMin: exc.duracionMin,
    ubicacion: exc.ubicacion,
    precioDesde: exc.variantes[0]?.precioAdulto ?? null,
  }))

  // Solo clientes de la empresa pueden opinar (su ficha Cliente existe allí).
  const puedeOpinar = miResena.esCliente

  // ── Fase 4 · contexto de sucursal y conversión ─────────────────────────────
  const sucursalActiva =
    sucursales.find((s) => s.id === sucursalParam) ?? null

  const qp: string[] = []
  if (sucursalActiva) qp.push(`sucursal=${sucursalActiva.id}`)
  if (esDeCerca) qp.push('origen=cerca')
  const detailUrl = `/cliente/empresas/${company.slug}${qp.length ? `?${qp.join('&')}` : ''}`

  // Ofertas y membresías de la empresa: canjeables en cualquiera de sus
  // sucursales (el modelo no las acota por sucursal), por eso no se filtran.

  /**
   * Elegibilidad con la ficha de ESTE negocio.
   *
   * Se calcula solo cuando además es el negocio activo, porque el paso que
   * resuelve (registrar el vehículo) y la compra ocurren en el contexto
   * activo. Siendo cliente de otro negocio, el botón primero cambia de
   * contexto y la pantalla de planes vuelve a pedir lo que falte — con sus
   * propias reglas, que no se tocan.
   */
  let requisitos = null
  if (esCliente && esActiva && fichaAqui) {
    requisitos = await requisitosPara({
      accion: 'COMPRAR_PLAN',
      companyId: company.id,
      clienteId: fichaAqui,
    }).catch(() => null)
  }

  const rutaVehiculo = `/cliente/vehiculos/nuevo?next=${encodeURIComponent(detailUrl)}`
  const rutaPlanes = esDeCerca
    ? `/cliente/planes?retorno=${encodeURIComponent(detailUrl)}`
    : '/cliente/planes'
  const planesCta = decisionCtaPlanes({
    esMiEmpresa: esCliente && esActiva,
    requisitos,
    rutaVehiculo,
    rutaPlanes,
  })

  // Con el diseño nuevo, la tienda de la demo: recibe exactamente lo mismo que el perfil de hoy.
  const nuevo = await redisenoEncendido(user.email)
  const Vista = nuevo ? TiendaNueva : CompanyProfile

  return (
    <Vista
      mode="app"
      company={company}
      stats={stats}
      planes={planes}
      promotions={promotions}
      posts={posts}
      prefs={prefs}
      accionDePlan={(planId, destacado) => (
        <ObtenerPlanBoton planId={planId} variant={destacado ? 'default' : 'outline'} />
      )}
      planesCta={planesCta}
      ctaSlot={
        <CtaEmpresa
          companySlug={company.slug}
          companyName={company.name}
          esCliente={esCliente}
          esActiva={esActiva}
          hrefDirecto={planesCta?.href ?? null}
          etiquetaDirecta={planesCta?.label}
        />
      }
      relacionSlot={
        estado ? (
          <p
            className={`mt-3 rounded-lg px-4 py-3 text-label-lg ${estado.activa ? 'bg-success/15 text-success' : 'bg-brand-primary-soft text-foreground'}`}
          >
            {estado.texto}
          </p>
        ) : undefined
      }
      candado={
        reservadas > 0 ? (
          <CandadoOfertas cantidad={reservadas} sigo={sigo}>
            <UnirseAlNegocio
              key={String(sigo)}
              companyId={company.id}
              companyName={company.name}
              sigo={sigo}
              redirectTo={`/cliente/empresas/${company.slug}`}
            />
          </CandadoOfertas>
        ) : undefined
      }
      hrefCita={
        agenda?.activa
          ? `/cliente/citas?empresa=${company.slug}&retorno=${encodeURIComponent(detailUrl)}`
          : undefined
      }
      sucursales={sucursales}
      sucursalActiva={sucursalActiva}
      promoRetorno={esDeCerca ? detailUrl : undefined}
      backHref={esDeCerca ? '/cliente/cerca' : undefined}
      backLabel={esDeCerca ? 'Cerca de mí' : undefined}
      resenas={resenas}
      resenaFormSlot={
        puedeOpinar ? (
          <ResenaForm
            companyId={company.id}
            companyName={company.name}
            miResena={miResena.resena}
          />
        ) : undefined
      }
      excursiones={excursiones}
      catalogo={catalogo}
      ofertas={ofertas}
      accionDeOferta={(o) => <AccionObtenerOferta oferta={o} retorno={`/cliente/empresas/${company.slug}#ofertas`} />}
      ranuraSeguir={<FollowButton nuevo={nuevo} key={String(sigo)} companyName={company.name} companyId={company.id} redirectTo={`/cliente/empresas/${company.slug}`} />}
    />
  )
}
