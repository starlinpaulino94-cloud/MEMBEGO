import { notFound, redirect } from 'next/navigation'
import { conEmpresa, sinEmpresa } from '@/lib/tenant'
import { getUser } from '@/lib/auth'
import { safeInternalPath } from '@/lib/utils'
import { membresiaEstadoUi } from '@/lib/estados'
import { differenceInCalendarDays } from 'date-fns'
import Link from 'next/link'
import {
  ArrowLeft,
  Car,
  Check,
  Gift,
  Infinity as InfinityIcon,
  History,
  Share2,
  Store,
  Utensils,
  Calendar,
  Gauge,
  RefreshCw,
} from 'lucide-react'
import { QRShareCard } from '@/components/qr/QRShareCard'
import { OpcionesPago } from '@/components/membresia/OpcionesPago'
import { PonerPlaca } from '@/components/membresia/PonerPlaca'
import { sinPlaca } from '@/modules/membresia/placa'
import { ContinuarPagoEnEmpresa } from '@/components/membresia/ContinuarPagoEnEmpresa'
import { ComprobantePagoForm } from '@/components/cliente/ComprobantePagoForm'
import { CancelarPagoBoton } from '@/components/membresia/CancelarPagoBoton'
import { CancelarMembresiaBoton } from '@/components/membresia/CancelarMembresiaBoton'
import { RenovacionAutomatica } from '@/components/membresia/RenovacionAutomatica'
import { Reveal } from '@/components/ui/reveal'
import { formatMoney, formatPrice } from '@/lib/format'
import { ofrecerTransferencia, getMetodosParaCompraNueva } from '@/modules/pagos/metodosDisponibles'
import { getTokensPublicConfig } from '@/lib/payments/cardnet-tokens'
import { calcularPagoCambioPlan } from '@/modules/membresia/prorrateo'
import { esperaPagoInicial } from '@/modules/membresia/esperaPago'
import { periodoDelPlan } from '@/modules/pagos/consentimientosCore'
import { cargarPanelDeRenovacion } from '@/modules/pagos/renovacionPuerta'
import { renovacionVisible } from '@/modules/pagos/renovacionFormato'
import { CompletarPago, MembresiaNueva, PagoEnRevision, type PagoVisto } from '@/components/cliente/membresias/MembresiaNueva'
import { capacidadesDeEmpresa } from '@/modules/capacidades/catalogo'
import { marcaYModelo } from '@/modules/cliente/cuenta-nucleo'
import { codigosDeMembresias } from '@/modules/membresia/mis-membresias-nuevo'
import { cadaCuanto, cuentaDeUsos, fechaCorta, precioDePlan, queTrae } from '@/modules/membresia/pantalla-nueva'
import { redisenoEncendido } from '@/modules/rediseno/interruptor'
import { TARIFAS_DEL_PLAN, conPrecioDeSuVehiculo } from '@/modules/membresia/precio'

export const metadata = {
  title: 'Detalles de Membresía',
}

const TZ = 'America/Santo_Domingo'
const fmtFechaLarga = (d: Date) =>
  new Intl.DateTimeFormat('es-DO', { timeZone: TZ, dateStyle: 'long' }).format(d)
const fmtFechaHora = (d: Date) =>
  new Intl.DateTimeFormat('es-DO', {
    timeZone: TZ,
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(d)
const fmtHora = (d: Date) =>
  new Intl.DateTimeFormat('es-DO', { timeZone: TZ, timeStyle: 'short' }).format(d)
const fmtDiaClave = (d: Date) =>
  new Intl.DateTimeFormat('es-DO', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d)
const fmtDiaCorto = (d: Date) =>
  new Intl.DateTimeFormat('es-DO', { timeZone: TZ, day: 'numeric', month: 'long' }).format(d)

/** Cabecera de fecha relativa del timeline: Hoy · Ayer · "12 de julio". */
function labelDiaRelativo(d: Date, now: Date): string {
  const clave = fmtDiaClave(d)
  if (clave === fmtDiaClave(now)) return 'Hoy'
  if (clave === fmtDiaClave(new Date(now.getTime() - 24 * 60 * 60 * 1000))) return 'Ayer'
  return fmtDiaCorto(d)
}

/** Icono temático del timeline según el rubro del negocio. */
function iconoNegocio(type: string) {
  if (type === 'carwash') return Car
  if (type === 'restaurante') return Utensils
  return Store
}

export default async function MembershipDetail({
  params,
  searchParams,
}: {
  params: Promise<{ membresiaId: string }>
  searchParams: Promise<{ retorno?: string; pagar?: string }>
}) {
  const { membresiaId } = await params
  const { retorno: retornoParam, pagar } = await searchParams
  const user = await getUser()
  if (!user || user.metadata.role !== 'CLIENTE') {
    redirect('/login')
  }
  // Fase 4 · contexto de ubicación: quien llegó desde el mapa vuelve al detalle
  // de la empresa (sanitizado contra open redirect); el resto a "Mis membresías".
  const retorno = safeInternalPath(retornoParam, '/mis-membresias')

  let membership = null
  try {
    // Por id y sin empresa: la persona puede tener membresías en varios
    // negocios y esta pantalla es el destino del QR. Lo que protege es la
    // comprobación de propiedad de más abajo, no el aislamiento por empresa —
    // que aquí daría un 404 a su dueño.
    membership = await sinEmpresa(
      'detalle de la membresía: la persona puede tenerlas en varios negocios',
      (tx) => tx.membership.findUnique({
      where: { id: membresiaId },
      include: {
        cliente: {
          include: { company: true },
        },
        plan: { include: { preciosPorCategoria: TARIFAS_DEL_PLAN } },
        planSolicitado: { include: { preciosPorCategoria: TARIFAS_DEL_PLAN } },
        metodoPago: { select: { tipo: true } },
        vehiculos: { select: { vehiculo: { select: { placa: true, placaNormalizada: true, tipoVehiculoId: true, tipoVehiculo: { select: { nombre: true } }, marca: true, modelo: true } } } },
      },
      }).then((m) => m && conPrecioDeSuVehiculo(m))
    )
  } catch (error) {
    console.error('[membresia-detail] Error loading membership:', error)
    notFound()
  }

  if (!membership) {
    notFound()
  }

  const esPropietario =
    membership.cliente.supabaseId === user.supabaseId ||
    membership.cliente.id === user.metadata.clienteId
  if (!esPropietario) {
    notFound()
  }

  const now = new Date()
  const sinPlacaPuesta = membership.vehiculos.length > 0 && membership.vehiculos.every((v) => sinPlaca(v.vehiculo))
  const isActive = membership.estado === 'ACTIVA' && (!membership.fechaVencimiento || membership.fechaVencimiento > now)

  // A partir de aquí la empresa YA se conoce: todo va en su contexto y en una
  // sola transacción.
  const empresaDeLaMembresia = membership.cliente.companyId
  const [visits, qrToken] = await conEmpresa(empresaDeLaMembresia, (tx) =>
    Promise.all([
      tx.visit.findMany({
        where: { membershipId: membresiaId },
        include: { vehiculo: true, sucursal: { select: { nombre: true } } },
        orderBy: { fechaVisita: 'desc' },
        take: 20,
      }),
      tx.qrToken.findFirst({
        where: { membresiaId: membresiaId, activo: true },
        orderBy: { createdAt: 'desc' },
      }),
    ])
  )

  const enviosQr = await conEmpresa(empresaDeLaMembresia, (tx) =>
    tx.auditLog.findMany({
      where: {
        accion: 'QR_COMPARTIDO',
        payload: { path: ['membresiaId'], equals: membresiaId },
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
      select: { id: true, createdAt: true },
    })
  ).catch(() => [])

  const diasRestantes = membership.fechaVencimiento
    ? differenceInCalendarDays(membership.fechaVencimiento, now)
    : null

  // `PENDIENTE_PAGO` también espera pago: el comprobante está enviado pero el
  // cobro no se ha cerrado. Dejarla fuera era el callejón sin salida medido en
  // F3 — el CTA de `/cliente/planes` promete pagar y la pantalla no ofrecía ni
  // un método. Incluirla muestra la transferencia con su comprobante para
  // completar o corregir el pago; una ACTIVA sin cambio pendiente NO entra aquí
  // (ya está pagada y no se le vuelve a pedir dinero).
  const needsInitialPayment = esperaPagoInicial(membership.estado)
  const isChangePending = isActive && membership.planIdSolicitado != null
  const needsPayment = needsInitialPayment || isChangePending

  /**
   * SE ACABÓ, Y PUEDE VOLVER A EMPEZAR.
   *
   * No basta con mirar el estado: una membresía cuya fecha pasó sigue diciendo
   * ACTIVA hasta que el trabajo diario la marca. Quien está en ese hueco veía
   * su membresía muerta y NINGÚN botón — ni renovar, ni pagar, nada.
   *
   * `seleccionarPlan` ya sabe reabrir una VENCIDA o CANCELADA y devolverla a
   * PENDIENTE para entrar de nuevo al flujo de pago. Lo único que faltaba era
   * la puerta.
   */
  const seAcabo =
    !needsPayment &&
    (['VENCIDA', 'CANCELADA'].includes(membership.estado) ||
      (membership.estado === 'ACTIVA' &&
        membership.fechaVencimiento != null &&
        membership.fechaVencimiento <= now))
  const planAPagar = isChangePending ? membership.planSolicitado : membership.plan

  const descuentoBienvenida =
    !isChangePending && membership.fechaInicio == null
      ? Number(membership.descuentoBienvenida ?? 0)
      : 0
  const montoAPagar = isChangePending
    ? calcularPagoCambioPlan({
        precioNuevo: Number(membership.planSolicitado?.precio ?? 0),
        precioVigente: Number(membership.plan.precio),
        fechaVencimiento: membership.fechaVencimiento,
        vigenciaDias: membership.plan.vigenciaDias,
      }).aPagar
    : Math.max(0, Number(planAPagar?.precio ?? 0) - descuentoBienvenida)

  // La transferencia se ofrece si la empresa la tiene encendida O si esta
  // membresía ya se comprometió con ella (eligió cuenta o subió comprobante).
  // Apagar el método no puede dejar tirado a quien ya iba por ese camino.
  // PRESENCIAL no se toca: pagar en el local sigue existiendo siempre.
  const comprometidaConTransferencia =
    membership.metodoPago?.tipo === 'TRANSFERENCIA' || membership.comprobanteUrl != null
  const transferenciaActiva =
    needsPayment &&
    (await ofrecerTransferencia(membership.cliente.companyId, comprometidaConTransferencia))

  // Tarjeta (CardNET): disponible si la empresa la tiene encendida, configurada
  // y no es demo. `getMetodosParaCompraNueva` ya encapsula esa regla.
  //
  // Fail-safe: si esta consulta fallara por cualquier motivo, la tarjeta
  // simplemente no se ofrece — NUNCA tumba la página de la membresía. Una
  // opción de pago que no carga no puede impedir ver el resto (mismo criterio
  // que `ofrecerTransferencia`, que también degrada con gracia).
  const tarjetaDisponible = needsPayment
    ? await getMetodosParaCompraNueva(membership.cliente.companyId)
        .then((m) => m.disponibles.includes('CARDNET'))
        .catch(() => false)
    : false

  // Las rutas de pago con tarjeta solo aceptan compras de la ficha activa: una de otro negocio se paga entrando en él.
  const tarjetaEnOtroNegocio = tarjetaDisponible && membership.clienteId !== user.metadata.clienteId

  // Config PÚBLICA de la pasarela hospedada (llave pública + URLs del iframe).
  // Nunca incluye la llave privada. Solo se calcula si la tarjeta está activa.
  const tokensConfig = tarjetaDisponible ? getTokensPublicConfig() : null

  const [metodosPago, sucursales] = needsPayment
    ? await conEmpresa(empresaDeLaMembresia, (tx) => Promise.all([
        tx.metodoPago.findMany({
          where: {
            companyId: empresaDeLaMembresia,
            activo: true,
            ...(transferenciaActiva ? {} : { tipo: 'PRESENCIAL' as const }),
          },
          orderBy: { createdAt: 'asc' },
        }),
        tx.sucursal.findMany({
          where: { companyId: empresaDeLaMembresia, activa: true },
          select: { id: true, nombre: true, direccion: true },
          orderBy: { nombre: 'asc' },
        }),
      ]))
    : [[], []]

  const transferencias = metodosPago
    .filter((m) => m.tipo === 'TRANSFERENCIA')
    .map((m) => ({
      id: m.id,
      nombre: m.nombre,
      titular: m.titular,
      numeroCuenta: m.numeroCuenta,
      tipoCuenta: m.tipoCuenta,
      instrucciones: m.instrucciones,
    }))

  // `labelCliente`, no `label`: esta pantalla es del cliente. Usar la etiqueta
  // de administración aquí anulaba el motivo de que existan las dos.
  const estadoLabel = membresiaEstadoUi(membership.estado).labelCliente
  const company = membership.cliente.company

  // RENOVACIÓN AUTOMÁTICA. Solo donde el cobro podría ocurrir (`renovacionVisible`:
  // las mismas condiciones que exige el cobro), y se ofrece ACTIVAR si la empresa
  // puede cobrar con tarjeta ahora; si ya está activa se muestra siempre, para poder
  // desactivarla aunque la empresa haya apagado el cobro. La app móvil usa las
  // mismas dos funciones (`/api/v1/cliente/membresias/[id]/renovacion`).
  //
  // Fail-safe: si cualquiera de las consultas fallara, `cargarPanelDeRenovacion`
  // devuelve null y el panel no aparece — NUNCA tumba la página de la membresía.
  const renovacion = renovacionVisible({
    estado: membership.estado,
    fechaVencimiento: membership.fechaVencimiento,
    planIdSolicitado: membership.planIdSolicitado,
    canceladaAlVencimiento: membership.canceladaAlVencimiento,
    precioPlan: Number(membership.plan.precio),
  })
    ? await cargarPanelDeRenovacion({
        id: membership.id,
        companyId: empresaDeLaMembresia,
        clienteId: membership.clienteId,
      })
    : null

  if (await redisenoEncendido(user.email)) {
    const enRevision = membership.estado === 'PENDIENTE_PAGO' || (isChangePending && membership.comprobanteUrl != null)
    const dinero = (n: number) => precioDePlan(n, company.moneda)
    const foto = (p: { imagenUrl: string | null } | null) => p?.imagenUrl ?? company.bannerUrl ?? company.logoUrl
    // Una compra nueva solo se puede pagar; un cambio de plan deja la membresía de hoy a la vista y el pago, a un toque.
    if (needsInitialPayment || (isChangePending && pagar)) {
      const credito = isChangePending ? Math.max(0, Number(planAPagar?.precio ?? 0) - montoAPagar) : 0
      const presencial = metodosPago.find((m) => m.tipo === 'PRESENCIAL')
      const pago: PagoVisto = {
        id: membership.id,
        plan: planAPagar?.nombre ?? membership.plan.nombre,
        negocio: company.name,
        foto: foto(planAPagar),
        precio: dinero(Number(planAPagar?.precio ?? 0)),
        descuentos: [
          ...(credito > 0 ? [{ de: `Te devolvemos lo que no usaste de ${membership.plan.nombre}`, es: dinero(credito) }] : []),
          ...(descuentoBienvenida > 0 ? [{ de: 'Descuento de bienvenida', es: dinero(descuentoBienvenida) }] : []),
        ],
        total: dinero(montoAPagar),
        rechazo: membership.estado === 'RECHAZADA' ? (membership.rechazadoReason ?? 'no pudimos confirmarlo') : null,
        esCambio: isChangePending,
        enRevision: enRevision ? { referencia: membership.referencia } : null,
        // Las acciones de pago solo aceptan compras de la ficha activa: una de otro negocio se paga entrando en él.
        formas:
          membership.clienteId !== user.metadata.clienteId
            ? null
            : {
                objetivo: { membershipId: membership.id },
                negocio: company.name,
                logo: company.logoUrl,
                total: dinero(montoAPagar),
                transferencias,
                sucursales,
                presencial: presencial ? { id: presencial.id, instrucciones: presencial.instrucciones } : null,
                avisado: membership.metodoPago?.tipo === 'PRESENCIAL' && !membership.comprobanteUrl,
                referencia: membership.referencia,
                sucursalElegida: membership.sucursalPagoId,
                ofrece: {
                  tarjeta: tarjetaDisponible && tokensConfig != null,
                  transferencia: transferenciaActiva,
                  // Con el comprobante ya enviado el servidor no acepta el aviso de que se paga en el local.
                  sucursal: membership.estado !== 'PENDIENTE_PAGO',
                },
                tokens: tokensConfig && {
                  publicKey: tokensConfig.publicKey,
                  captureUrl: tokensConfig.captureUrl,
                  scriptUrl: tokensConfig.scriptUrl,
                  ambiente: tokensConfig.ambiente,
                },
              },
      }
      const volver = isChangePending ? `/membresia/${membership.id}` : retorno
      return enRevision && pagar !== 'otro' ? <PagoEnRevision p={pago} volver={volver} /> : <CompletarPago p={pago} volver={volver} />
    }

    const unidad = capacidadesDeEmpresa(company).categoria === 'CAR_WASH' ? 'lavado' : 'uso'
    const usos = cuentaDeUsos({
      ilimitada: membership.plan.esIlimitado,
      incluidos: membership.plan.lavadosIncluidos,
      restantes: membership.lavadosRestantes + membership.lavadosBonoRestantes,
      unidad,
    })
    const codigo = isActive && !usos.agotada ? ((await codigosDeMembresias([{ id: membership.id, clienteId: membership.clienteId }]).catch(() => null))?.get(membership.id) ?? null) : null
    const vence = membership.fechaVencimiento ? fechaCorta(membership.fechaVencimiento, now) : null
    return (
      <MembresiaNueva
        volver={retorno}
        m={{
          id: membership.id,
          planId: membership.planId,
          plan: membership.plan.nombre,
          negocio: company.name,
          foto: foto(membership.plan),
          estado: isActive ? { texto: 'Activa', tono: 'bien' } : { texto: membership.estado === 'ACTIVA' ? 'Vencida' : estadoLabel, tono: 'mal' },
          activa: isActive,
          terminada: seAcabo,
          usos,
          qr: codigo,
          dias: diasRestantes,
          ilimitada: membership.plan.esIlimitado,
          restantes: membership.lavadosRestantes + membership.lavadosBonoRestantes,
          empezo: membership.fechaInicio ? fechaCorta(membership.fechaInicio, now) : null,
          vence,
          precio: `${dinero(Number(membership.plan.precio))} ${cadaCuanto(membership.plan.vigenciaDias)}`,
          vehiculo:
            membership.vehiculos
              .map(({ vehiculo: v }) => [marcaYModelo(v) ?? v.tipoVehiculo?.nombre, v.placa].filter(Boolean).join(', '))
              .filter(Boolean)
              .join(' y ') || null,
          trae: queTrae({
            beneficios: membership.plan.beneficios,
            descripcion: membership.plan.descripcion,
            ilimitado: membership.plan.esIlimitado,
            incluidos: membership.plan.lavadosIncluidos,
            unidad,
          }),
          faltaPlaca: isActive && sinPlacaPuesta && visits.length === 0,
          cambioPedido: isChangePending && planAPagar ? { plan: planAPagar.nombre, enRevision } : null,
          noSeRenueva: membership.canceladaAlVencimiento != null,
          renovacion: renovacion && {
            membershipId: membership.id,
            negocio: company.name,
            monto: formatMoney(Number(membership.plan.precio), company),
            periodo: periodoDelPlan(membership.plan.vigenciaDias),
            vence,
            puedeActivar: renovacion.puedeActivar,
            activa: renovacion.estado.activa,
            heredada: renovacion.estado.origen === 'HEREDADO',
            tarjeta: renovacion.estado.tarjeta,
            tarjetas: renovacion.tarjetas,
          },
          visitas: visits.map((v) => ({
            id: v.id,
            servicio: v.servicio,
            linea: [fechaCorta(v.fechaVisita, now), v.sucursal ? `sucursal ${v.sucursal.nombre}` : null].filter(Boolean).join(', '),
            gasto: v.descontado,
          })),
        }}
      />
    )
  }

  // Tono del chip de estado en la cabecera.
  const tone = isActive
    ? 'active'
    : membership.estado === 'VENCIDA' ||
        (membership.fechaVencimiento && membership.fechaVencimiento <= now)
      ? 'expired'
      : 'pending'
  const IconoVisita = iconoNegocio(company.type)

  // Timeline agrupado por día relativo (Hoy / Ayer / "12 de julio").
  const visitasPorDia: { label: string; visitas: typeof visits }[] = []
  for (const visit of visits) {
    const label = labelDiaRelativo(visit.fechaVisita, now)
    const grupo = visitasPorDia[visitasPorDia.length - 1]
    if (grupo && grupo.label === label) grupo.visitas.push(visit)
    else visitasPorDia.push({ label, visitas: [visit] })
  }

  return (
    <div className="mx-auto max-w-2xl">
      <Link
        href={retorno}
        className="mb-6 inline-flex min-h-11 items-center gap-1.5 text-small text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" /> {retornoParam ? 'Volver' : 'Mis membresías'}
      </Link>

      {/* Imagen del plan, si el negocio subió una. Es lo primero que se ve
          porque es lo que el cliente reconoce: el nombre del plan se lo sabe,
          la foto de lo que compró le dice que está en el sitio correcto. */}
      {membership.plan.imagenUrl && (
        <div className="mb-6 overflow-hidden rounded-2xl border border-border/60">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={membership.plan.imagenUrl}
            alt=""
            className="aspect-[16/9] w-full max-w-full object-cover"
          />
        </div>
      )}

      {/* Cabecera simple: la tarjeta visual vive en Mis membresías */}
      <header className="mb-8 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-overline">{company.name}</p>
          <h1 className="mt-0.5 text-h1 text-balance text-foreground">
            {membership.plan.nombre}
          </h1>
        </div>
        <span
          className={`mt-1 shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
            tone === 'active'
              ? 'bg-success/15 text-success'
              : tone === 'expired'
                ? 'bg-destructive/10 text-destructive'
                : 'bg-warning/15 text-warning'
          }`}
        >
          {estadoLabel}
        </span>
      </header>

      <div className="space-y-6">
        {seAcabo && (
          <section className="rounded-2xl border border-border/60 bg-card p-6 shadow-sm">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10">
                <RefreshCw className="h-5 w-5 text-primary" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-lg font-semibold text-foreground">
                  Tu membresía terminó
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Puedes renovarla cuando quieras y volver a usarla en{' '}
                  {company.name}.
                </p>
                <Link
                  href="/cliente/planes"
                  className="mt-4 inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-brand-primary-hover"
                >
                  Renovar membresía
                </Link>
              </div>
            </div>
          </section>
        )}

        {/* Sección de pago */}
        {needsPayment && (
          <section className="rounded-2xl border border-border/60 bg-card p-6 shadow-sm">
            <div className="mb-5">
              <h2 className="text-lg font-semibold text-foreground">
                {isChangePending ? 'Pago del cambio de plan' : 'Completar pago'}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {isChangePending
                  ? `Cambio al plan ${planAPagar?.nombre}. Sube el comprobante para que el equipo lo apruebe; tu plan actual sigue activo mientras tanto.`
                  : 'Realiza el pago con uno de los métodos y sube tu comprobante para activar tu membresía.'}
              </p>
            </div>

            {/* Resumen del cobro: tarjeta oscura estilo app bancaria. */}
            <div className="relative overflow-hidden rounded-2xl bg-gradient-brand p-5 text-white shadow-glow">
              <div className="pointer-events-none absolute -right-10 -top-14 h-40 w-40 rounded-full bg-white/10 blur-2xl" aria-hidden />
              <div className="pointer-events-none absolute -bottom-16 -left-8 h-32 w-32 rounded-full bg-black/10 blur-2xl" aria-hidden />
              {descuentoBienvenida > 0 && (
                <div className="relative mb-3 space-y-1.5 border-b border-white/20 pb-3">
                  <div className="flex items-center justify-between text-sm text-white/80">
                    <span>Plan {planAPagar?.nombre}</span>
                    <span>{formatPrice(Number(planAPagar?.precio ?? 0), company)}</span>
                  </div>
                  <div className="flex items-center justify-between text-sm font-medium text-white">
                    <span className="inline-flex items-center gap-1.5">
                      <Gift className="h-4 w-4" /> Descuento de bienvenida
                    </span>
                    <span>-{formatMoney(descuentoBienvenida, company)}</span>
                  </div>
                </div>
              )}
              <div className="relative flex items-end justify-between gap-4">
                <div>
                  <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-white/80">
                    Total a pagar
                  </p>
                  <p className="mt-1 text-4xl font-bold tracking-tight">
                    {formatPrice(montoAPagar, company)}
                  </p>
                </div>
                {descuentoBienvenida <= 0 && (
                  <p className="max-w-[40%] truncate text-right text-sm font-medium text-white/80">
                    {planAPagar?.nombre}
                  </p>
                )}
              </div>
            </div>

            {membership.estado === 'RECHAZADA' && membership.rechazadoReason && (
              <div className="mt-4 rounded-xl border border-destructive/20 bg-destructive/5 p-3 text-sm text-destructive">
                <strong>Motivo del rechazo:</strong> {membership.rechazadoReason}
              </div>
            )}

            <div className="mt-5 space-y-3">
              {tarjetaEnOtroNegocio && <ContinuarPagoEnEmpresa objetivo={{ membershipId: membership.id }} empresa={company.name} />}
              <OpcionesPago
                objetivo={{ membershipId: membership.id }}
                companyName={company.name}
                transferencias={transferencias}
                presenciales={metodosPago
                  .filter((m) => m.tipo === 'PRESENCIAL')
                  .map((m) => ({ id: m.id, nombre: m.nombre, instrucciones: m.instrucciones }))}
                comprobanteForm={
                  <ComprobantePagoForm
                    objetivo={{ membershipId: membership.id }}
                    metodosPago={transferencias}
                  />
                }
                sucursales={sucursales}
                avisoPresencialEnviado={
                  membership.metodoPago?.tipo === 'PRESENCIAL' && !membership.comprobanteUrl
                }
                referencia={membership.referencia}
                transferenciaDisponible={transferenciaActiva}
                tarjetaDisponible={tarjetaDisponible && !tarjetaEnOtroNegocio}
                montoTexto={formatPrice(montoAPagar, company)}
                tokensConfig={
                  tokensConfig
                    ? {
                        publicKey: tokensConfig.publicKey,
                        captureUrl: tokensConfig.captureUrl,
                        scriptUrl: tokensConfig.scriptUrl,
                        ambiente: tokensConfig.ambiente,
                      }
                    : null
                }
                logoUrl={company.logoUrl}
              />
            </div>

            {/* El cliente puede desistir del pago si cambió de opinión. */}
            <div className="mt-5 border-t border-border/60 pt-4">
              <CancelarPagoBoton membershipId={membership.id} esCambioPlan={isChangePending} />
            </div>
          </section>
        )}

        {/* Comprada solo con el tipo de vehículo: sin placa no hay primer lavado. */}
        {sinPlacaPuesta && visits.length === 0 && (
          <PonerPlaca
            membershipId={membership.id}
            ayuda="Agrega la placa de tu vehículo: se pide antes de tu primer lavado."
          />
        )}

        {/* QR */}
        {qrToken && isActive ? (
          <QRShareCard
            qrTokenId={qrToken.id}
            token={qrToken.token}
            companyName={company.name}
            diasRestantes={diasRestantes}
            esIlimitado={membership.plan.esIlimitado ?? false}
            lavadosRestantes={membership.lavadosRestantes ?? 0}
            compartidoCount={qrToken.compartidoCount}
            ultimoCompartidoISO={qrToken.ultimoCompartido?.toISOString() ?? null}
          />
        ) : !qrToken && isActive && !membership.plan.esIlimitado && (membership.lavadosRestantes ?? 0) <= 0 ? (
          <div className="rounded-2xl border border-border/60 bg-card p-6 text-center text-sm text-muted-foreground shadow-sm">
            Sin usos disponibles en este período. Renueva tu membresía para seguir
            usando tus beneficios.
          </div>
        ) : !qrToken && isActive ? (
          <div className="rounded-2xl border border-border/60 bg-card p-6 text-center text-sm text-muted-foreground shadow-sm">
            Tu código para canjear se está generando. Vuelve a cargar la página en un
            momento.
          </div>
        ) : null}

        {/* Historial de visitas: timeline con fechas relativas e iconos del rubro */}
        {visits.length > 0 ? (
          <section className="rounded-xl border border-border bg-card p-6 elevation-1">
            <h2 className="mb-4 flex items-center gap-2 text-base font-semibold text-foreground">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-500/10 dark:bg-violet-500/15">
                <History className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" />
              </div>
              Historial de visitas
            </h2>
            <div className="space-y-5">
              {visitasPorDia.map((grupo, gIdx) => (
                <Reveal key={grupo.label} delay={Math.min(gIdx, 4) * 60}>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                    {grupo.label}
                  </p>
                  <div className="space-y-0 divide-y divide-border/50">
                    {grupo.visitas.map((visit) => (
                      <div
                        key={visit.id}
                        className="flex items-center gap-3 py-3 text-sm first:pt-0 last:pb-0"
                      >
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                          <IconoVisita className="h-4.5 w-4.5" aria-hidden />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium text-foreground">
                            {visit.servicio}
                          </p>
                          {visit.vehiculo && (
                            <p className="truncate text-xs text-muted-foreground">
                              {visit.vehiculo.marca} {visit.vehiculo.modelo}
                              {visit.vehiculo.color ? ` · ${visit.vehiculo.color}` : ''}
                              {visit.vehiculo.placa ? ` · Placa ${visit.vehiculo.placa}` : ''}
                            </p>
                          )}
                        </div>
                        <span className="shrink-0 text-muted-foreground">
                          {fmtHora(visit.fechaVisita)}
                        </span>
                      </div>
                    ))}
                  </div>
                </Reveal>
              ))}
            </div>
          </section>
        ) : (
          <div className="rounded-xl border border-dashed border-border bg-muted/20 p-8 text-center text-small text-muted-foreground">
            <Gauge className="mx-auto mb-2 h-6 w-6 text-muted-foreground/50" />
            Cuando uses tu membresía, tus visitas aparecerán aquí.
          </div>
        )}

        {/* Beneficios */}
        {membership.plan.beneficios && membership.plan.beneficios.length > 0 && (
          <section className="rounded-2xl border border-border/60 bg-card p-6 shadow-sm">
            <h2 className="mb-4 flex items-center gap-2 text-base font-semibold text-foreground">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-success/10 dark:bg-success/15">
                <Gift className="h-3.5 w-3.5 text-success" />
              </div>
              Beneficios del plan
            </h2>
            <ul className="space-y-3">
              {membership.plan.beneficios.map((benefit, idx) => (
                <li key={idx} className="flex items-start gap-3 text-sm text-foreground">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-success/10 dark:bg-success/15">
                    <Check className="h-3 w-3 text-success" />
                  </span>
                  {benefit}
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Detalles */}
        <section className="rounded-2xl border border-border/60 bg-card p-6 shadow-sm">
          <h2 className="mb-4 flex items-center gap-2 text-base font-semibold text-foreground">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-500/10 dark:bg-slate-500/15">
              <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
            </div>
            Detalles de la membresía
          </h2>
          <div className="space-y-0 divide-y divide-border/50">
            {membership.fechaInicio && (
              <div className="flex justify-between py-3 text-sm first:pt-0">
                <span className="text-muted-foreground">Fecha de inicio</span>
                <span className="font-medium text-foreground">
                  {fmtFechaLarga(membership.fechaInicio)}
                </span>
              </div>
            )}
            {membership.fechaVencimiento && (
              <div className="flex justify-between py-3 text-sm">
                <span className="text-muted-foreground">Fecha de vencimiento</span>
                <span className="font-medium text-foreground">
                  {fmtFechaLarga(membership.fechaVencimiento)}
                </span>
              </div>
            )}
            {!membership.plan.esIlimitado && (
              <div className="flex justify-between py-3 text-sm">
                <span className="text-muted-foreground">Usos restantes</span>
                <span className="font-semibold text-foreground">{membership.lavadosRestantes}</span>
              </div>
            )}
            {membership.plan.esIlimitado && (
              <div className="flex items-center justify-between py-3 text-sm last:pb-0">
                <span className="text-muted-foreground">Tipo</span>
                <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                  <InfinityIcon className="h-3.5 w-3.5 text-info" /> Ilimitado
                </span>
              </div>
            )}
          </div>
        </section>

        {/* Envíos QR */}
        {enviosQr.length > 0 && (
          <section className="rounded-xl border border-border bg-card p-6 elevation-1">
            <h2 className="mb-4 flex items-center gap-2 text-base font-semibold text-foreground">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-info/10 dark:bg-info/15">
                <Share2 className="h-3.5 w-3.5 text-info" />
              </div>
              Envíos de tu QR
            </h2>
            <div className="space-y-0 divide-y divide-border/50">
              {enviosQr.map((envio) => (
                <div
                  key={envio.id}
                  className="flex items-center justify-between py-3 text-sm first:pt-0 last:pb-0"
                >
                  <span className="inline-flex items-center gap-1.5 text-foreground">
                    <Share2 className="h-3.5 w-3.5 text-success" /> QR compartido
                  </span>
                  <span className="text-muted-foreground">
                    {fmtFechaHora(envio.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        {renovacion && (
          <RenovacionAutomatica
            membershipId={membership.id}
            empresa={company.name}
            montoTexto={formatMoney(Number(membership.plan.precio), company)}
            periodoTexto={periodoDelPlan(membership.plan.vigenciaDias)}
            proximoCobroTexto={
              membership.fechaVencimiento ? fmtFechaLarga(membership.fechaVencimiento) : null
            }
            puedeActivar={renovacion.puedeActivar}
            activa={renovacion.estado.activa}
            heredada={renovacion.estado.origen === 'HEREDADO'}
            tarjetaActual={renovacion.estado.tarjeta}
            tarjetas={renovacion.tarjetas}
          />
        )}

        {/* Cancelación por el cliente (decisión de producto 12-08-2026):
            posible sin ser la invitación — discreto, al final. Con la
            cancelación ya programada, el aviso reemplaza al botón: se dice
            hasta cuándo sigue activa y que no se renovará. */}
        {isActive &&
          (membership.canceladaAlVencimiento ? (
            <p className="rounded-xl border border-warning/30 bg-warning/5 p-4 text-center text-sm text-foreground">
              Cancelación programada: tu membresía sigue activa
              {membership.fechaVencimiento
                ? ` hasta el ${fmtFechaLarga(membership.fechaVencimiento)}`
                : ' hasta su vencimiento'}{' '}
              y no se renovará.
            </p>
          ) : (
            <CancelarMembresiaBoton
              membershipId={membership.id}
              venceTexto={
                membership.fechaVencimiento ? fmtFechaLarga(membership.fechaVencimiento) : null
              }
            />
          ))}
      </div>
    </div>
  )
}
