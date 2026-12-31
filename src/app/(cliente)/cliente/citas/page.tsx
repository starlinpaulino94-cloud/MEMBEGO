import Link from 'next/link'
import { notFound } from 'next/navigation'
import { UnirseAlNegocio } from '@/components/cliente/UnirseAlNegocio'
import { getSeguidasIds } from '@/modules/social/queries'
import { conEmpresa, conEmpresaOTodas, sinEmpresa } from '@/lib/tenant'
import { ArrowLeft, CalendarDays, CalendarX2, Clock } from 'lucide-react'
import { requireRole } from '@/lib/auth/guards'
import {
  diasDeVentana,
  getAgendaConfig,
  getCitasCliente,
  getDisponibilidadDia,
} from '@/modules/citas/queries'
import { etiquetaDia, hmEnTz, ymdEnTz } from '@/modules/citas/disponibilidad'
import { citaFueraDelCupon, marcaDeCupon } from '@/modules/citas/cupon'
import { cuponesVivos } from '@/modules/deals/cupon-reserva'
import { precioCorto } from '@/modules/home/inicio-nuevo'
import { ReservarCita } from '@/components/citas/ReservarCita'
import { CancelarCitaButton } from '@/components/citas/CancelarCitaButton'
import { CitaEstadoBadge } from '@/components/citas/CitaEstadoBadge'
import { EmptyState } from '@/components/system/EmptyState'
import { cn, safeInternalPath } from '@/lib/utils'
import { SinEmpresaTodavia } from '@/components/cliente/SinEmpresaTodavia'
import { fichaEnEmpresa, misClienteIds } from '@/modules/cliente/afiliacion'
import { Pantalla } from '@/components/cliente/cuenta/piezas'
import { CitasNuevo } from '@/components/cliente/citas/CitasNuevo'
import { ReservarNueva } from '@/components/cliente/citas/ReservarNueva'
import { Vitrina } from '@/components/cliente/descubrir/Vitrina'
import { misCitasNuevo } from '@/modules/citas/mis-citas-nuevo'
import { fotoDelServicio } from '@/modules/citas/pantalla-nueva'
import { nombreDelVehiculo } from '@/modules/cliente/cuenta-nucleo'
import { diaDicho, horaDicha } from '@/modules/cliente/ganado-nucleo'
import { cargarProductos } from '@/modules/home/inicio-nuevo-datos'
import { redisenoEncendido } from '@/modules/rediseno/interruptor'

export const dynamic = 'force-dynamic'
export const metadata = {
  title: 'Mis citas',
  description: 'Reserva tu turno y gestiona tus citas',
}

const vence = (d: Date, timeZone: string) => d.toLocaleString('es-DO', { timeZone, day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' })

const ACTIVAS = ['PENDIENTE', 'CONFIRMADA']

/**
 * La hora de una cita se lee en la zona horaria de SU negocio, no en la de la
 * empresa que el cliente tenga abierta. Con citas de varias empresas en la
 * misma lista, usar una zona para todas produce horas falsas — y una hora
 * falsa en una agenda no se nota hasta que alguien llega tarde.
 */
type CitaConEmpresa = { company: { zonaHoraria: string; idioma: string | null } }
const tzDe = (c: CitaConEmpresa) => c.company.zonaHoraria
const idiomaDe = (c: CitaConEmpresa) => c.company.idioma ?? 'es-DO'

export default async function CitasClientePage({
  searchParams,
}: {
  searchParams: Promise<{ fecha?: string; compra?: string; retorno?: string; empresa?: string; servicio?: string; sucursal?: string; cupon?: string }>
}) {
  const user = await requireRole('CLIENTE')
  const { fecha, compra, retorno: retornoParam, empresa, servicio: servicioParam, sucursal, cupon: cuponParam } = await searchParams
  const nuevo = await redisenoEncendido(user.email)
  // Diseño nuevo: sin nada que reservar en la dirección, la pantalla es la lista de sus citas.
  if (nuevo && !fecha && !compra && !empresa && !servicioParam && !sucursal && !cuponParam) {
    const productos = await cargarProductos()
    return (
      <Pantalla clave="citas" titulo="Citas y reservas" volver="/cliente/menu" despues={<Vitrina titulo="Reserva otro servicio" productos={productos.filter((p) => p.servicio && !p.agotado).slice(0, 10)} />}>
        <CitasNuevo citas={await misCitasNuevo(user.supabaseId, productos)} />
      </Pantalla>
    )
  }
  // Fase 4 · contexto de ubicación: quien agendó desde el mapa puede volver al
  // detalle de la empresa (sanitizado contra open redirect).
  const retorno = safeInternalPath(retornoParam, '/cliente/mis-promociones')
  const retornoParamQs = retornoParam ? `&retorno=${encodeURIComponent(retorno)}` : ''
  // Quien llega desde la ficha de un servicio lo trae ya puesto (y su sucursal), y no lo pierde al cambiar de día ni al unirse.
  const servicio = typeof servicioParam === 'string' ? servicioParam.slice(0, 300) : ''
  const servicioQs = `${servicio ? `&servicio=${encodeURIComponent(servicio)}` : ''}${typeof sucursal === 'string' && sucursal ? `&sucursal=${encodeURIComponent(sucursal)}` : ''}`

  // `?empresa=` es quien llega desde la página de un negocio: se reserva en ESE, sea o no el activo de su sesión.
  const pedida = empresa
    ? await sinEmpresa('citas: el negocio desde cuya página se reserva', (tx) =>
        tx.company.findUnique({ where: { slug: empresa }, select: { id: true, name: true, slug: true, isActive: true } })
      )
    : null
  if (empresa && !pedida?.isActive) notFound()
  const fichaPedida = pedida ? await fichaEnEmpresa(user.supabaseId, pedida.id) : null
  const empresaQs = pedida ? `&empresa=${pedida.slug}` : ''

  // Sin ficha en ese negocio no hay agenda que abrir: primero se une, con su botón y su aviso.
  if (pedida && !fichaPedida) {
    const sigo = (await getSeguidasIds(user.metadata.dbUserId)).has(pedida.id)
    if (nuevo) {
      return (
        <Pantalla clave="reservar-cita" titulo={`Reserva en ${pedida.name}`} volver={retornoParam ? retorno : `/cliente/empresas/${pedida.slug}`}>
          <p>{sigo ? 'Para reservar, únete a sus clientes.' : 'Para reservar, síguelo.'}</p>
          <UnirseAlNegocio companyId={pedida.id} companyName={pedida.name} sigo={sigo} redirectTo={`/cliente/citas?empresa=${pedida.slug}${servicioQs}${servicio ? retornoParamQs : ''}`} />
        </Pantalla>
      )
    }
    return (
      <main className="container max-w-3xl space-y-4 py-8">
        {retornoParam && (
          <Link href={retorno} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" /> Volver
          </Link>
        )}
        <h1 className="text-3xl font-extrabold tracking-tight text-foreground">Reserva en {pedida.name}</h1>
        <p className="text-muted-foreground">
          {sigo ? 'Para reservar, únete a sus clientes.' : 'Para reservar, síguelo.'}
        </p>
        <UnirseAlNegocio
          companyId={pedida.id}
          companyName={pedida.name}
          sigo={sigo}
          redirectTo={`/cliente/citas?empresa=${pedida.slug}${servicioQs}${servicio ? retornoParamQs : ''}`}
        />
      </main>
    )
  }

  // ANTES decía «Tu cuenta no está completamente configurada». Ese mensaje
  // se escribió para una sesión ROTA; desde que un cliente puede existir sin
  // empresa, es el estado normal de quien acaba de registrarse. Decirle a
  // alguien que su cuenta está mal y que llame a soporte, cuando lo único
  // que pasa es que aún no se ha unido a ningún negocio, es mandarlo a
  // resolver un problema que no tiene.
  if (!fichaPedida && !user.metadata.clienteId) {
    return <SinEmpresaTodavia que="citas" detalle="Podrás agendar cuando te unas a un negocio que ofrezca reservas." />
  }

  // El narrowing del `if` de arriba NO sobrevive al closure: dentro de la función
  // vuelve a ser `string | null`. Se extrae aquí.
  const clienteId = (fichaPedida ?? user.metadata.clienteId)!
  const cliente = await conEmpresaOTodas(
    pedida?.id ?? user.metadata.companyId,
    'citas del cliente: su ficha y sus vehículos son de la empresa en la que reserva',
    (tx) =>
      tx.cliente.findUnique({
        where: { id: clienteId },
        select: {
          id: true,
          companyId: true,
          vehiculos: { select: { id: true, marca: true, modelo: true }, orderBy: { createdAt: 'desc' } },
          company: { select: { name: true, slug: true, bannerUrl: true, logoUrl: true, zonaHoraria: true, idioma: true } },
        },
      })
  )
  if (!cliente) {
    return (
      <main className="container max-w-3xl py-8">
        <p className="text-muted-foreground">No se encontró tu información.</p>
      </main>
    )
  }

  const tz = cliente.company.zonaHoraria
  const idioma = cliente.company.idioma ?? 'es-DO'

  /**
   * DOS MITADES QUE NO SON LA MISMA COSA.
   *
   * RESERVAR es con un negocio concreto: horarios, turnos libres, vehículos y
   * zona horaria son SUYOS. Esa mitad va anclada a un negocio —el de `?empresa=`
   * o, sin él, el activo—: no se agenda «en general».
   *
   * MIS CITAS es de la persona: si tiene turno en dos negocios, los dos son
   * suyos y los dos tienen que aparecer. Antes se listaban solo las de la ficha
   * activa; la otra existía, se acercaba, y no salía en ninguna pantalla.
   *
   * Cada cita se pinta con la zona horaria de SU negocio (`c.company`), no con
   * la de la empresa abierta: una cita de otra región mostrada en la zona
   * equivocada da una hora falsa con toda la apariencia de ser correcta.
   */
  const [cfg, citas, sucursales] = await Promise.all([
    getAgendaConfig(cliente.companyId),
    getCitasCliente(await misClienteIds(user.supabaseId)),
    // Solo las ACTIVAS, y solo para preguntar cuando hay más de una: el
    // servidor vuelve a resolverlas por su cuenta al reservar, así que esta
    // lista decide qué se enseña, nunca qué se guarda.
    conEmpresa(cliente.companyId, (tx) =>
      tx.sucursal
        .findMany({
          where: { companyId: cliente.companyId, activa: true },
          select: { id: true, nombre: true },
          orderBy: { nombre: 'asc' },
        })
        .catch(() => [])
    ),
  ])

  // Cita para canjear una recompensa gratis (?compra=): valida que sea suya
  // y esté disponible; al reservar, su QR queda habilitado.
  const compraCanje = compra
    ? await conEmpresa(cliente.companyId, (tx) =>
        tx.productoCompra.findFirst({
          where: {
            id: compra,
            clienteId: cliente.id,
            estado: 'ACTIVA',
            usosRestantes: { gt: 0 },
          },
          select: { id: true, promocion: { select: { titulo: true, imagenUrl: true } } },
        })
      ).catch(() => null)
    : null
  // El cupón de la oferta con la que se reserva (`?cupon=`, su pedido): solo si es suyo, de este negocio y sigue vivo.
  const pideCupon = typeof cuponParam === 'string' && cuponParam !== ''
  const cupon = pideCupon ? ((await cuponesVivos(cliente.companyId, user.supabaseId, { pedidoId: cuponParam }).catch(() => []))[0] ?? null) : null
  const cuponQs = pideCupon ? `&cupon=${encodeURIComponent(cuponParam)}` : ''
  const compraParam = compraCanje ? `&compra=${compraCanje.id}` : ''

  const ahora = new Date()
  const proximas = citas
    .filter((c) => ACTIVAS.includes(c.estado) && c.inicio >= ahora)
    .sort((a, b) => a.inicio.getTime() - b.inicio.getTime())
  // La cita va donde se obtuvo la oferta: es donde se canjea.
  const delCupon = sucursales.filter((s) => s.id === cupon?.sucursalId)
  // Un cupón sirve para una cita: si ya tiene la suya, se enseña esa en vez de ofrecer otra al mismo precio.
  const citaDelCupon = cupon ? proximas.find((c) => c.companyId === cliente.companyId && c.servicio?.includes(marcaDeCupon(cupon.code))) : undefined
  const historial = citas.filter((c) => !proximas.includes(c)).slice(0, 10)

  // Días abiertos de la ventana de reserva; el seleccionado viene de la URL.
  const diasAbiertos = cfg?.activa
    ? diasDeVentana(cfg, tz).filter((d) => !d.etiquetaCerrado)
    : []
  const fechaSel =
    fecha && diasAbiertos.some((d) => d.ymd === fecha) ? fecha : (diasAbiertos[0]?.ymd ?? null)

  if (nuevo) {
    const horasDe = async (ymd: string) => {
      const d = await getDisponibilidadDia(cliente.companyId, cfg!, ymd, tz)
      return d.limiteDiaAlcanzado ? [] : d.slots.filter((s) => s.libres > 0 && !s.vencido)
    }
    // Sin día elegido se abre el primero con horas libres: por la noche, «Hoy» ya no tiene ninguna.
    let dia = fechaSel ?? ''
    let horas = dia && !citaDelCupon ? await horasDe(dia) : []
    if (dia && !citaDelCupon && dia !== fecha) {
      for (const d of diasAbiertos.slice(1, 4)) {
        if (horas.length > 0) break
        dia = d.ymd
        horas = await horasDe(d.ymd)
      }
    }
    const hoy = ymdEnTz(ahora, tz)
    const catalogo = servicio ? (await cargarProductos()).filter((p) => p.empresaSlug === cliente.company.slug) : []
    return (
      <ReservarNueva
        volver={retornoParam ? retorno : '/cliente/citas'}
        destino={compraCanje ? `/cliente/mis-promociones/${compraCanje.id}` : '/cliente/citas'}
        r={{
          empresaId: cliente.companyId,
          negocio: cliente.company.name,
          titulo: servicio || compraCanje?.promocion?.titulo || null,
          servicio,
          foto: fotoDelServicio(servicio || null, catalogo) ?? compraCanje?.promocion?.imagenUrl ?? cliente.company.bannerUrl ?? cliente.company.logoUrl,
          cerrado: !cfg?.activa ? 'Aún no hay citas en línea' : diasAbiertos.length === 0 ? 'Sin días disponibles' : null,
          dias: diasAbiertos.map((d) => ({ ymd: d.ymd, texto: diaDicho(d.ymd, hoy, etiquetaDia(d.ymd, tz, idioma)), href: `/cliente/citas?fecha=${d.ymd}${compraParam}${retornoParamQs}${empresaQs}${servicioQs}${cuponQs}` })),
          dia,
          horas: horas.map((s) => ({ hm: s.hm, texto: horaDicha(s.hm) })),
          sucursales: delCupon.length > 0 ? delCupon : sucursales,
          sucursal: delCupon[0]?.id ?? (sucursales.some((s) => s.id === sucursal) ? (sucursal ?? null) : null),
          vehiculos: cliente.vehiculos.map((v) => ({ id: v.id, nombre: nombreDelVehiculo(v) })),
          notas: cfg?.notas ?? null,
          compraId: compraCanje?.id ?? null,
          cupon: cupon && {
            id: cupon.pedidoId,
            code: cupon.code,
            precio: precioCorto(cupon.precio, cupon.moneda),
            precioNormal: precioCorto(cupon.precioAntes, cupon.moneda),
            vence: vence(cupon.vence, tz),
            fuera: horas.filter((s) => citaFueraDelCupon(new Date(s.inicioIso), cupon.vence)).map((s) => s.hm),
          },
          cuponVencido: pideCupon && !cupon,
          yaTiene: citaDelCupon ? `${diaDicho(ymdEnTz(citaDelCupon.inicio, tz), hoy, etiquetaDia(ymdEnTz(citaDelCupon.inicio, tz), tz, idioma)).toLowerCase()} a las ${horaDicha(hmEnTz(citaDelCupon.inicio, tz))}` : null,
        }}
      />
    )
  }

  const disponibilidad =
    cfg?.activa && fechaSel
      ? await getDisponibilidadDia(cliente.companyId, cfg, fechaSel, tz)
      : null

  return (
    <main className="container max-w-3xl space-y-8 py-8">
      {retornoParam && (
        <Link
          href={retorno}
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Volver
        </Link>
      )}
      <header className="animate-fade-up">
        <p className="text-xs font-bold uppercase tracking-[0.22em] text-primary">
          Citas · {cliente.company.name}
        </p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-foreground">
          Mis citas
        </h1>
        <p className="mt-2 text-muted-foreground">
          Elige el día y la hora que te convengan; te esperamos sin filas.
        </p>
      </header>

      {compraCanje && (
        <div className="animate-fade-up rounded-2xl border border-success/30 bg-success/10 p-4">
          <p className="text-sm font-semibold text-foreground">
            🎁 Estás agendando tu {compraCanje.promocion?.titulo ?? 'recompensa'} GRATIS
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            Elige el día y la hora en que vendrás. Al confirmar la cita, el QR de tu
            recompensa quedará habilitado para presentarlo ese día.
          </p>
        </div>
      )}

      {cupon && !citaDelCupon ? (
        <div className="rounded-2xl border border-border bg-card p-4" data-testid="cupon-de-la-cita">
          <p className="text-sm font-semibold text-foreground">Tu precio es {precioCorto(cupon.precio, cupon.moneda)}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Ya tienes el cupón {cupon.code}. Elige un turno antes del {vence(cupon.vence, tz)}: después de esa hora el precio es {precioCorto(cupon.precioAntes, cupon.moneda)}.
          </p>
        </div>
      ) : null}
      {citaDelCupon && cupon ? (
        <div className="rounded-2xl border border-border bg-card p-4" data-testid="cupon-ya-usado">
          <p className="text-sm font-semibold text-foreground">Tu cita ya tiene el cupón {cupon.code}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Es el {etiquetaDia(ymdEnTz(citaDelCupon.inicio, tz), tz, idioma)} a las {hmEnTz(citaDelCupon.inicio, tz)}. Para cambiarla, cancélala abajo y elige otro turno.
          </p>
        </div>
      ) : null}
      {pideCupon && !cupon ? (
        <p className="rounded-2xl border border-border bg-card p-4 text-sm text-foreground" role="status">
          Esa oferta ya se usó o venció. Si reservas, pagas el precio normal del servicio.
        </p>
      ) : null}

      {citaDelCupon ? null : !cfg?.activa ? (
        <EmptyState
          icon={CalendarX2}
          title="Aún no hay citas en línea"
          description={`${cliente.company.name} todavía no activó las reservas desde la app. Vuelve pronto.`}
        />
      ) : diasAbiertos.length === 0 ? (
        <EmptyState
          icon={CalendarX2}
          title="Sin días disponibles"
          description="El negocio no tiene horarios abiertos en los próximos días."
        />
      ) : (
        <section className="animate-fade-up space-y-4">
          {/* Selector de día */}
          <div className="relative -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
            {diasAbiertos.map((d) => (
              <Link
                key={d.ymd}
                href={`/cliente/citas?fecha=${d.ymd}${compraParam}${retornoParamQs}${empresaQs}${servicioQs}${cuponQs}`}
                aria-current={d.ymd === fechaSel ? 'date' : undefined}
                className={cn(
                  'shrink-0 rounded-xl border px-3.5 py-2 text-sm font-semibold capitalize transition',
                  d.ymd === fechaSel
                    ? 'border-foreground bg-foreground text-background'
                    : 'border-border/70 bg-card text-foreground hover:border-foreground/40'
                )}
              >
                {etiquetaDia(d.ymd, tz, idioma)}
              </Link>
            ))}
          </div>

          {/* Turnos del día */}
          {disponibilidad && fechaSel && (
            <ReservarCita
              fecha={fechaSel}
              etiquetaFecha={etiquetaDia(fechaSel, tz, idioma)}
              slots={disponibilidad.slots}
              vehiculos={cliente.vehiculos}
              sucursales={delCupon.length > 0 ? delCupon : sucursales}
              limiteDiaAlcanzado={disponibilidad.limiteDiaAlcanzado}
              notas={cfg.notas}
              compraId={compraCanje?.id ?? null}
              empresaId={pedida?.id}
              servicioInicial={servicio}
              sucursalInicial={sucursales.some((s) => s.id === sucursal) ? sucursal : undefined}
              compraTitulo={compraCanje?.promocion?.titulo ?? null}
              cupon={
                cupon && {
                  id: cupon.pedidoId,
                  code: cupon.code,
                  precio: precioCorto(cupon.precio, cupon.moneda),
                  precioNormal: precioCorto(cupon.precioAntes, cupon.moneda),
                  vence: vence(cupon.vence, tz),
                  fuera: disponibilidad.slots.filter((s) => citaFueraDelCupon(new Date(s.inicioIso), cupon.vence)).map((s) => s.hm),
                }
              }
            />
          )}
        </section>
      )}

      {/* Próximas citas */}
      {proximas.length > 0 && (
        <section className="animate-fade-up space-y-3">
          <h2 className="flex items-center gap-2 text-lg font-bold text-foreground">
            <CalendarDays className="h-5 w-5 text-primary" /> Próximas citas
          </h2>
          {proximas.map((c) => (
            <div
              key={c.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/70 bg-card p-4 shadow-card"
            >
              <div className="min-w-0">
                <p className="font-semibold capitalize text-foreground">
                  {etiquetaDia(ymdEnTz(c.inicio, tzDe(c)), tzDe(c), idiomaDe(c))} ·{' '}
                  {hmEnTz(c.inicio, tzDe(c))}
                </p>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {/* CON QUIÉN. Con citas de varios negocios en la misma lista,
                      una hora sin nombre no dice a dónde hay que ir. */}
                  {c.company.name}
                  {c.vehiculo ? ` · ${c.vehiculo.marca} ${c.vehiculo.modelo}` : null}
                  {c.servicio ? ` · ${c.servicio}` : null}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <CitaEstadoBadge estado={c.estado} />
                <CancelarCitaButton citaId={c.id} />
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Historial */}
      {historial.length > 0 && (
        <section className="animate-fade-up">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-muted-foreground">
            <Clock className="h-4 w-4" /> Historial
          </h2>
          <div className="divide-y divide-border/50 rounded-2xl border border-border/70 bg-card px-4">
            {historial.map((c) => (
              <div key={c.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                <p className="capitalize text-foreground/80">
                  {etiquetaDia(ymdEnTz(c.inicio, tzDe(c)), tzDe(c), idiomaDe(c))} ·{' '}
                  {hmEnTz(c.inicio, tzDe(c))}
                  <span className="ml-1.5 normal-case text-muted-foreground">{c.company.name}</span>
                </p>
                <CitaEstadoBadge estado={c.estado} />
              </div>
            ))}
          </div>
        </section>
      )}
    </main>
  )
}
