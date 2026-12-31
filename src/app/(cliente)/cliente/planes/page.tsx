import Link from 'next/link'
import {
  CheckCircle2,
  Clock,
  ArrowRightLeft,
  CreditCard,
  ArrowLeft,
  Sparkles,
  Car,
  Store,
} from 'lucide-react'
import { requireRole } from '@/lib/auth/guards'
import { conEmpresa } from '@/lib/tenant'
import { safeInternalPath } from '@/lib/utils'
import { planesElegibles } from '@/modules/elegibilidad'
import { Button } from '@/components/ui/button'
import { PlanesGrid, type PlanItem } from '@/components/cliente/PlanesGrid'
import { EmptyState } from '@/components/system/EmptyState'
import { getPlanesPublic, getCategoriesPublic } from '@/modules/marketplace/cached'
import { CatalogoPlanesGlobal } from '@/components/cliente/CatalogoPlanesGlobal'
import { PlanesNuevo } from '@/components/cliente/membresias/PlanesNuevo'
import { cargarPlanes, categoriasConPlanes } from '@/modules/membresia/planes-nuevo'
import { redisenoEncendido } from '@/modules/rediseno/interruptor'
import { TARIFAS_DEL_PLAN, VEHICULOS_PROTEGIDOS, precioDelPlan } from '@/modules/membresia/precio'

export const dynamic = 'force-dynamic'
export const metadata = {
  title: 'Planes',
  description: 'Elige o cambia tu plan de membresía',
}

const PENDIENTE_PAGO_ESTADOS = ['PENDIENTE', 'PENDIENTE_PAGO', 'RECHAZADA']

export default async function PlanesPage({
  searchParams,
}: {
  searchParams: Promise<{
    vehiculo?: string
    retorno?: string
    todos?: string
    q?: string
    categoria?: string
  }>
}) {
  const user = await requireRole('CLIENTE')
  const {
    vehiculo: vehiculoParam,
    retorno: retornoParam,
    todos,
    q: qParam,
    categoria: categoriaParam,
  } = await searchParams
  // Fase 4: quien viene del mapa conserva el contexto de ubicación (el botón
  // volver de la membresía lo devuelve al detalle de la empresa).
  const retorno = safeInternalPath(retornoParam, '/cliente/empresas')
  const conRetorno = retornoParam != null
  if (await redisenoEncendido(user.email)) {
    // Una sola lista, como en el diseño: el precio de cada plan ya es el de esta persona y los de sus negocios van primero.
    const planes = await cargarPlanes(user).catch(() => null)
    const categorias = await categoriasConPlanes(planes ?? [])
    const pedida = (categoriaParam ?? '').trim()
    return (
      <PlanesNuevo planes={planes} categorias={categorias} actual={categorias.some((c) => c.slug === pedida) ? pedida : null} volver={conRetorno ? retorno : '/mis-membresias'} />
    )
  }
  const planesHref = conRetorno ? `/cliente/planes?retorno=${encodeURIComponent(retorno)}` : '/cliente/planes'
  const vehiculoNext = `/cliente/vehiculos/nuevo?next=${encodeURIComponent(planesHref)}`

  /**
   * DOS PANTALLAS EN UNA RUTA, Y LA DIFERENCIA IMPORTA.
   *
   * ──────────────────────────────────────────────────────────────────────────
   * CATÁLOGO GLOBAL (sin empresa activa, o `?todos=1`)
   *
   * Los planes de todos los negocios publicados, con buscador y categorías en
   * la URL. Antes, a quien todavía no era cliente de nadie se le contestaba
   * con un estado vacío: la peor respuesta posible a «quiero ver qué
   * membresías hay», porque la plataforma sí tiene.
   *
   * ──────────────────────────────────────────────────────────────────────────
   * CATÁLOGO DE SU EMPRESA (con empresa activa)
   *
   * Lo de siempre, y sin tocar: el motor de elegibilidad decide qué planes se
   * le pueden ofrecer y a qué precio según la categoría de su vehículo y su
   * historial en ESE negocio. Esa parte no se hace global — un precio personal
   * calculado con la ficha equivocada es peor que no enseñarlo.
   */
  const verTodos = todos === '1'
  if (verTodos || !user.metadata.clienteId || !user.metadata.companyId) {
    const q = (qParam ?? '').trim()
    const categoria = (categoriaParam ?? '').trim()
    const [planesGlobales, categorias] = await Promise.all([
      getPlanesPublic({ search: q || undefined, category: categoria || undefined }),
      getCategoriesPublic().catch(() => []),
    ])
    // Si tiene empresa activa y está mirando el catálogo global, hay que poder
    // volver a la suya: sin ese enlace, «ver todos» es un viaje de ida.
    const suEmpresaId = user.metadata.companyId
    const miEmpresa = suEmpresaId
      ? await conEmpresa(suEmpresaId, (tx) =>
          tx.company.findUnique({ where: { id: suEmpresaId }, select: { name: true } })
        )
          .then((c) => c?.name ?? null)
          .catch(() => null)
      : null
    return (
      <CatalogoPlanesGlobal
        planes={planesGlobales}
        categorias={categorias}
        q={q}
        categoria={categoria}
        volverAMiEmpresa={miEmpresa}
      />
    )
  }
  const clienteId = user.metadata.clienteId
  const companyId = user.metadata.companyId

  let cliente
  try {
    cliente = await conEmpresa(companyId, (tx) =>
      tx.cliente.findUnique({
        where: { id: clienteId },
        select: {
          id: true,
          nombre: true,
          vehiculos: {
            select: { id: true, marca: true, modelo: true },
            orderBy: [{ esPrincipal: 'desc' }, { createdAt: 'desc' }],
          },
          company: {
            select: {
              id: true, name: true, slug: true, moneda: true, idioma: true,
              bienvenidaActiva: true, bienvenidaTipo: true, bienvenidaValor: true,
            },
          },
          memberships: {
            select: {
              id: true,
              estado: true,
              planId: true,
              planIdSolicitado: true,
              fechaInicio: true,
              plan: { select: { nombre: true, precio: true, preciosPorCategoria: TARIFAS_DEL_PLAN } },
              vehiculos: VEHICULOS_PROTEGIDOS,
              planSolicitado: { select: { nombre: true } },
            },
            take: 1,
          },
        },
      })
    )
  } catch (e) {
    console.error('[cliente-planes]', e)
    return <p className="text-muted-foreground">No pudimos cargar tu información. Intenta más tarde.</p>
  }

  if (!cliente) {
    return <p className="text-muted-foreground">No se encontró tu información.</p>
  }

  const membership = cliente.memberships[0] ?? null

  // ── Motor de elegibilidad: ÚNICA fuente de planes y precios (§9/§10) ───────
  // La respuesta trae solo lo autorizado: planes con el precio de la categoría
  // del vehículo elegido, o vacía si faltan requisitos. REGLA DE
  // COMPATIBILIDAD: quien ya tiene una membresía en la empresa (miembro de
  // antes del rediseño) recibe VITRINA en vez de bloqueo — sigue viendo la
  // oferta como siempre; solo la compra nueva exige vehículo.
  const resultado = await planesElegibles({
    companyId,
    clienteId,
    vehiculoId: vehiculoParam,
    vitrinaSinRequisitos: !!membership,
  }).catch((e) => {
    console.error('[cliente-planes] elegibilidad', e)
    return null
  })

  if (!resultado) {
    return <p className="text-muted-foreground">No pudimos cargar los planes. Intenta más tarde.</p>
  }

  // Quien ya tiene membresía activa cambia de plan con SU vehículo: se enseña lo mismo que cobrará el servidor.
  const suyos =
    membership?.estado === 'ACTIVA'
      ? await conEmpresa(companyId, (tx) =>
          tx.plan.findMany({
            where: { id: { in: resultado.planes.map((p) => p.id) }, companyId },
            select: { id: true, precio: true, preciosPorCategoria: TARIFAS_DEL_PLAN },
          })
        ).then((filas) => new Map(filas.map((f) => [f.id, precioDelPlan(f, membership.vehiculos)])))
      : null

  const planes: PlanItem[] = resultado.planes.map((p) => ({
    id: p.id,
    nombre: p.nombre,
    precio: suyos?.get(p.id) ?? p.decision.precio,
    esIlimitado: p.esIlimitado,
    descripcion: p.descripcion,
    lavadosIncluidos: p.lavadosIncluidos,
    beneficios: p.beneficios,
    vigenciaDias: p.vigenciaDias,
    condiciones: p.condiciones,
    imagenUrl: p.imagenUrl,
    comprable: p.decision.puedeComprar,
    nivelSuperior: !p.decision.puedeComprar,
    precioDeCategoria: p.decision.precioOrigen === 'CATEGORIA',
  }))

  const isActive = membership?.estado === 'ACTIVA'
  const elegibleBienvenida = !membership || membership.fechaInicio == null
  const bienvenida =
    elegibleBienvenida &&
    cliente.company.bienvenidaActiva &&
    cliente.company.bienvenidaValor != null
      ? {
          tipo: cliente.company.bienvenidaTipo,
          valor: Number(cliente.company.bienvenidaValor),
        }
      : null
  const pendingPayment =
    membership && PENDIENTE_PAGO_ESTADOS.includes(membership.estado) ? membership : null
  const pendingChange = isActive && membership?.planIdSolicitado ? membership : null

  // §10: cliente NUEVO sin vehículo → no se enseñan planes; se le lleva al
  // registro de vehículo y vuelve aquí (`next`).
  const faltanRequisitos = !resultado.requisitos.canProceed && !resultado.vitrina

  return (
    // Sin `main` ni contenedor propio: el CustomerShell ya pone los dos, y un
    // segundo <main> anidado además es HTML inválido.
    <div className="space-y-6 animate-fade-up">
      <header>
        {/* `flex-wrap`: a 390px las dos salidas no caben junto al sobretítulo
            y deben BAJAR de línea, no empujar el ancho del documento. */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="min-w-0 break-words text-overline text-primary">
            Membresías · {cliente.company.name}
          </p>
          <div className="flex items-center gap-1">
            {/* Sin esta salida, «Planes» significaría para siempre «los planes
                de la empresa que tengas activa», que es justo el supuesto que
                esta fase quita. */}
            <Button asChild variant="ghost" size="sm" className="rounded-full text-muted-foreground">
              <Link href="/cliente/planes?todos=1">
                <Store className="mr-1.5 h-4 w-4" />
                Otros negocios
              </Link>
            </Button>
            <Button asChild variant="ghost" size="sm" className="rounded-full text-muted-foreground">
              <Link href="/mis-membresias">
                <ArrowLeft className="mr-1.5 h-4 w-4" />
                Mis membresías
              </Link>
            </Button>
          </div>
        </div>
        <h1 className="mt-2 max-w-2xl break-words text-h2 text-foreground">
          {cliente.nombre
            ? `Hola ${cliente.nombre.split(' ')[0]}, elige tu plan ideal`
            : 'Elige tu plan ideal'}
        </h1>
        <p className="mt-1 max-w-xl text-small text-muted-foreground">
          Paga menos por lo que ya haces. Aquí tienes cada plan con todos sus
          detalles para decidir con calma.
        </p>
      </header>

      {/* ── Banners de estado ─────────────────────────────────────────────── */}
      <div className="space-y-3">
        {pendingPayment && (
          <div className="flex flex-col gap-3 rounded-lg border border-warning/25 bg-warning/8 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-warning/15">
                <Clock className="h-4.5 w-4.5 text-warning" aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="text-h4 text-foreground">
                  Plan {pendingPayment.plan.nombre} pendiente de pago
                </p>
                <p className="mt-0.5 text-small text-muted-foreground">
                  {pendingPayment.estado === 'RECHAZADA'
                    ? 'Tu comprobante fue rechazado. Envía uno nuevo para activarlo.'
                    : 'Sube tu comprobante para que el equipo active tu membresía.'}
                </p>
              </div>
            </div>
            <Button asChild size="sm" className="shrink-0 rounded-full bg-warning-foreground hover:bg-warning-foreground/90">
              <Link href={`/membresia/${pendingPayment.id}`}>
                <CreditCard className="mr-2 h-4 w-4" /> Completar pago
              </Link>
            </Button>
          </div>
        )}

        {pendingChange && (
          <div className="flex flex-col gap-3 rounded-lg border border-primary/20 bg-brand-primary-soft/50 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-primary-soft">
                <ArrowRightLeft className="h-4.5 w-4.5 text-primary" aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="text-h4 text-foreground">
                  Cambio a {pendingChange.planSolicitado?.nombre} solicitado
                </p>
                <p className="mt-0.5 text-small text-muted-foreground">
                  Tu plan actual sigue activo. Sube el comprobante del nuevo plan para completar el cambio.
                </p>
              </div>
            </div>
            <Button asChild size="sm" variant="outline" className="shrink-0 rounded-full">
              <Link href={`/membresia/${pendingChange.id}`}>
                <CreditCard className="mr-2 h-4 w-4" /> Subir comprobante
              </Link>
            </Button>
          </div>
        )}

        {/* Miembro de antes del rediseño sin vehículo: puede seguir viendo la
            vitrina, con la invitación (no obligación) a registrar su vehículo
            para precios exactos y compra en línea. Solo donde el vehículo
            significa algo: en un restaurante esta tarjeta no tiene sentido. */}
        {resultado.vitrina && resultado.requiereVehiculo && (
          <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 elevation-1 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-retail-mist">
                <Car className="h-4.5 w-4.5 text-primary" aria-hidden />
              </span>
              <p className="text-small text-muted-foreground">
                El precio exacto y la compra en línea dependen de la categoría de tu vehículo.
              </p>
            </div>
            <Button asChild size="sm" variant="outline" className="shrink-0 rounded-full">
              <Link href={vehiculoNext}>Registrar mi vehículo</Link>
            </Button>
          </div>
        )}
      </div>

      {/* ── Contenido ─────────────────────────────────────────────────────── */}
      {/* EL ORDEN IMPORTA. Primero "¿hay algo que enseñar?" y después "¿puedes
          verlo?". Al revés, una empresa sin un solo plan le exigía al cliente
          registrar su vehículo —un trámite— para llegar a una pantalla vacía. */}
      {resultado.planesPublicados === 0 ? (
        <EmptyState
          icon={Sparkles}
          title="Sin planes disponibles"
          description={`${cliente.company.name} aún no tiene planes de membresía publicados. Vuelve pronto.`}
          action={
            <Button asChild variant="outline">
              <Link href="/mis-membresias">Volver a mis membresías</Link>
            </Button>
          }
        />
      ) : faltanRequisitos ? (
        /* §10: sin vehículo no hay planes ni precios — la consulta ya volvió
           vacía (esto no es CSS). El asistente lo resuelve y regresa aquí. */
        <EmptyState
          icon={Car}
          title="Los planes y precios dependen de tu tipo de vehículo"
          description="Elige un plan en la página del negocio y dinos tu tipo con un toque."
          action={
            <Button asChild>
              <Link href={`/cliente/empresas/${cliente.company.slug}#membresias`}>Ver los planes</Link>
            </Button>
          }
        />
      ) : planes.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title="Sin planes disponibles"
          description="Esta empresa aún no tiene planes publicados. Vuelve pronto."
          action={
            <Button asChild variant="outline">
              <Link href="/mis-membresias">Volver a mis membresías</Link>
            </Button>
          }
        />
      ) : (
        <>
          <PlanesGrid
            planes={planes}
            currentPlanId={isActive ? membership!.planId : null}
            requestedPlanId={membership?.planIdSolicitado ?? null}
            hasActive={!!isActive}
            activeMembershipId={membership?.id ?? null}
            currentPlanPrecio={isActive ? precioDelPlan(membership!.plan, membership!.vehiculos) : null}
            prefs={cliente.company}
            bienvenida={bienvenida}
            vehiculos={cliente.vehiculos}
            vehiculoSeleccionadoId={resultado.vehiculo?.id ?? null}
            vitrina={resultado.vitrina}
            retorno={conRetorno ? retorno : undefined}
          />

          {/* Confianza: reduce la fricción de compra sin agregar ruido. */}
          <div className="animate-fade-up delay-500 mt-8 flex flex-wrap items-center justify-center gap-x-8 gap-y-2 text-caption">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-success" aria-hidden />
              Pago verificado por el equipo
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-success" aria-hidden />
              Tu QR se activa al aprobarse el pago
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-success" aria-hidden />
              Sin contratos ni permanencia
            </span>
          </div>
        </>
      )}
    </div>
  )
}
