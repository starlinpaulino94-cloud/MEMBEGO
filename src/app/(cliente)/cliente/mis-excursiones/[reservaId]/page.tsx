import Link from 'next/link'
import { redirect } from 'next/navigation'
import Image from 'next/image'
import { ArrowLeft, CalendarDays, Clock, MapPin, Users, CreditCard, Check, X, Shield, Compass } from 'lucide-react'
import { getUser } from '@/lib/auth'
import { sinEmpresa } from '@/lib/tenant'
import { toQrDataUrl } from '@/lib/qr'
import { BoletoNuevo } from '@/components/cliente/excursiones/BoletoNuevo'
import { codigoDeCheckin } from '@/modules/excursiones/checkin/nucleo'
import { boletoParaCambiar } from '@/modules/excursiones/reservas/boletos'
import { redisenoEncendido } from '@/modules/rediseno/interruptor'
import { reservaCliente } from '@/modules/excursiones/reservas/queries'
import { formatMoney, formatDate } from '@/lib/format'
import {
  ESTADO_RESERVA_LABEL,
  TONO_RESERVA,
  esModificable,
  ESTADOS_CERRADOS,
  type EstadoReserva,
} from '@/modules/excursiones/reservas/nucleo'
import { formatoMinutosAHora, minutosDesdeMedianoche } from '@/modules/excursiones/reservas/combos'
import { getExcursionesConfig } from '@/modules/excursiones/config'
import { ReservaCheckinQrDisplay } from '@/components/excursiones/ReservaCheckinQrDisplay'
import { ClienteModificarReserva } from '@/components/excursiones/ClienteModificarReserva'

export const dynamic = 'force-dynamic'

interface ReservaDetallePageProps {
  params: Promise<{ reservaId: string }>
}

const TONO_CLASE: Record<string, string> = {
  success: 'bg-success/15 text-success dark:bg-success/20',
  warning: 'bg-warning/15 text-warning dark:bg-warning/20',
  info: 'bg-info/15 text-info dark:bg-info/20',
  neutral: 'bg-muted text-muted-foreground',
  danger: 'bg-destructive/15 text-destructive dark:bg-destructive/20',
}

export default async function ReservaDetallePage({ params }: ReservaDetallePageProps) {
  const { reservaId } = await params

  const user = await getUser()
  if (!user) redirect('/login')

  // Obtener todas las empresas donde el usuario es cliente.
  //
  // Va con `sinEmpresa` porque la pregunta ES cross-tenant: un cliente puede
  // tener ficha en varias empresas y la reserva puede estar en cualquiera de ellas. El aislamiento
  // no se pierde — lo impone el filtro por `supabaseId`, que es la identidad
  // del usuario autenticado, y las lecturas de reservas van después empresa
  // por empresa con `reservasCliente(companyId, clienteId)`.
  const clientes = await sinEmpresa('cliente: mis fichas en todas las empresas', (tx) =>
    tx.cliente.findMany({
      where: { supabaseId: user.supabaseId },
      select: { id: true, companyId: true },
    })
  )
  if (clientes.length === 0) redirect('/cliente/excursiones')

  // Buscar la reserva en cada empresa del usuario
  let data: Awaited<ReturnType<typeof reservaCliente>> = null
  for (const c of clientes) {
    const found = await reservaCliente(c.companyId, c.id, reservaId)
    if (found) {
      data = found
      break
    }
  }

  if (!data) redirect('/cliente/mis-excursiones')

  const { reserva, excursion, variante, saldo, checkinToken, checkinAt, checkinPorId } = data
  const moneda = excursion?.moneda ?? 'DOP'
  const tono = TONO_RESERVA[reserva.estado as keyof typeof TONO_RESERVA] ?? 'neutral'

  const config = await getExcursionesConfig(reserva.companyId)

  if (await redisenoEncendido(user.email)) {
    const [empresa, cambiar] = await Promise.all([
      sinEmpresa('boleto: el nombre del negocio de MI reserva', (tx) => tx.company.findUnique({ where: { id: reserva.companyId }, select: { name: true } })),
      boletoParaCambiar(user.supabaseId, reserva.id),
    ])
    const token = checkinToken?.replace(/^EXC:/, '')
    return (
      <BoletoNuevo
        key={reserva.updatedAt.getTime()}
        b={data}
        negocio={empresa?.name ?? ''}
        imagen={token ? await toQrDataUrl(codigoDeCheckin(token), 350) : null}
        cambiar={cambiar ? { reserva: cambiar.reserva, puede: cambiar.modificable, porQueNo: cambiar.porQueNo } : null}
        notas={config.notasPoliticas}
      />
    )
  }
  const ahora = new Date()
  const { modificable, horasRestantes } = esModificable(
    reserva.fecha,
    reserva.hora,
    ahora,
    config.politica.anticipacionMinimaHoras
  )
  const esCerrada = ESTADOS_CERRADOS.includes(reserva.estado as EstadoReserva)

  return (
    <div className="min-h-screen bg-background">
      {/* Top Navigation */}
      <div className="border-b bg-card">
        <div className="mx-auto flex max-w-3xl items-center gap-4 px-4 sm:px-6 py-3.5">
          <Link
            href="/cliente/mis-excursiones"
            className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            Mis excursiones
          </Link>
        </div>
      </div>

      <div className="mx-auto max-w-3xl px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {/* QR de embarque */}
        <ReservaCheckinQrDisplay
          checkinToken={checkinToken}
          checkinAt={checkinAt}
          checkinPorId={checkinPorId}
          numero={reserva.numero}
        />

        {/* Modificación de Pasajeros por el Cliente */}
        {!esCerrada && (
          <ClienteModificarReserva
            reservaId={reserva.id}
            adultos={reserva.adultos}
            ninos={reserva.ninos}
            precioAdulto={variante ? Number(variante.precioAdulto) : 0}
            precioNino={variante?.precioNino != null ? Number(variante.precioNino) : null}
            impuestoPct={excursion?.impuestoPct != null ? Number(excursion.impuestoPct) : null}
            descuento={Number(reserva.descuento ?? 0)}
            pagado={saldo.pagado}
            moneda={moneda}
            politica={config.politica}
            horasRestantes={horasRestantes}
            modificable={modificable}
          />
        )}

        {/* Card principal */}
        <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
          {/* Header de la reserva */}
          <div className="border-b border-border bg-muted/20 p-4 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Número de Reserva</p>
                <h1 className="mt-0.5 text-lg sm:text-2xl font-mono font-bold tracking-tight text-foreground">
                  {reserva.numero}
                </h1>
              </div>
              <span
                className={`flex-shrink-0 rounded-full px-3 py-1 text-xs font-bold ${TONO_CLASE[tono] ?? TONO_CLASE.neutral}`}
              >
                {ESTADO_RESERVA_LABEL[reserva.estado as keyof typeof ESTADO_RESERVA_LABEL] ?? reserva.estado}
              </span>
            </div>
          </div>

          {/* Excursión - Detalle completo */}
          {excursion && (
            <div className="p-4 sm:p-6 border-b border-border space-y-4">
              <div className="flex items-start gap-3.5">
                <div className="flex-shrink-0 h-14 w-14 sm:h-16 sm:w-16 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
                  <Compass className="h-7 w-7 sm:h-8 sm:w-8" />
                </div>
                <div className="flex-1 min-w-0">
                  <h2 className="text-base sm:text-xl font-bold text-foreground line-clamp-2">{excursion.nombre}</h2>
                  {excursion.categoria && (
                    <span className="mt-1 inline-block rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
                      {excursion.categoria}
                    </span>
                  )}
                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs sm:text-sm text-muted-foreground">
                    {excursion.duracionMin && (
                      <span className="flex items-center gap-1 font-medium">
                        <Clock className="h-3.5 w-3.5 text-primary" />
                        {excursion.duracionMin} min
                      </span>
                    )}
                    {excursion.ubicacion && (
                      <span className="flex items-center gap-1 font-medium">
                        <MapPin className="h-3.5 w-3.5 text-primary" />
                        <span className="truncate max-w-[200px]">{excursion.ubicacion}</span>
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Portada */}
              {excursion.portadaUrl && (
                <div className="relative aspect-[16/9] sm:aspect-video w-full overflow-hidden rounded-xl bg-muted">
                  <Image
                    src={excursion.portadaUrl}
                    alt={excursion.nombre}
                    fill
                    className="object-cover"
                    sizes="(max-width: 768px) 100vw, 720px"
                  />
                </div>
              )}

              {/* Descripción */}
              {excursion.descripcion && (
                <div className="pt-2">
                  <h3 className="font-bold text-xs sm:text-sm uppercase tracking-wider text-muted-foreground mb-1">Descripción</h3>
                  <p className="text-xs sm:text-sm text-foreground/80 whitespace-pre-line leading-relaxed">
                    {excursion.descripcion}
                  </p>
                </div>
              )}

              {/* Punto de salida y horarios seleccionados */}
              <div className="grid gap-2.5 sm:grid-cols-2 pt-2">
                {excursion.puntoSalida && (
                  <div className="flex items-center gap-2.5 rounded-xl bg-muted/50 p-3">
                    <MapPin className="h-5 w-5 text-primary flex-shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs uppercase font-bold text-muted-foreground">Punto de salida</p>
                      <p className="font-semibold text-xs sm:text-sm text-foreground truncate">{excursion.puntoSalida}</p>
                    </div>
                  </div>
                )}
                {reserva.hora || excursion.horaSalida ? (
                  <div className="flex items-center gap-2.5 rounded-xl bg-muted/50 p-3">
                    <Clock className="h-5 w-5 text-primary flex-shrink-0" />
                    <div>
                      <p className="text-xs uppercase font-bold text-muted-foreground">Turno / Hora de salida</p>
                      <p className="font-semibold text-xs sm:text-sm text-foreground font-mono">
                        {reserva.hora?.trim().slice(0, 5) || excursion.horaSalida?.trim().slice(0, 5)}
                      </p>
                    </div>
                  </div>
                ) : null}
                {(() => {
                  const hInicio = reserva.hora?.trim().slice(0, 5) || excursion.horaSalida?.trim().slice(0, 5)
                  const durMin = excursion.duracionMin
                  const hFin = hInicio && durMin && durMin > 0
                    ? formatoMinutosAHora(minutosDesdeMedianoche(hInicio) + durMin)
                    : (excursion.horaRegreso?.trim().slice(0, 5) || null)
                  return hFin ? (
                    <div className="flex items-center gap-2.5 rounded-xl bg-muted/50 p-3">
                      <Clock className="h-5 w-5 text-muted-foreground flex-shrink-0" />
                      <div>
                        <p className="text-xs uppercase font-bold text-muted-foreground">Regreso estimado</p>
                        <p className="font-semibold text-xs sm:text-sm text-foreground font-mono">{hFin}</p>
                      </div>
                    </div>
                  ) : null
                })()}
                {excursion.duracionMin && (
                  <div className="flex items-center gap-2.5 rounded-xl bg-muted/50 p-3">
                    <CalendarDays className="h-5 w-5 text-primary flex-shrink-0" />
                    <div>
                      <p className="text-xs uppercase font-bold text-muted-foreground">Duración total</p>
                      <p className="font-semibold text-xs sm:text-sm text-foreground">
                        {excursion.duracionMin >= 60
                          ? `${Math.floor(excursion.duracionMin / 60)}h ${excursion.duracionMin % 60 > 0 ? `${excursion.duracionMin % 60}m` : ''}`.trim()
                          : `${excursion.duracionMin} min`}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Itinerario desglosado para Combos con turnos reales */}
              {excursion.tipoItem === 'COMBO' && (
                <div className="rounded-xl border border-primary/25 bg-primary/5 p-4 space-y-3">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <h4 className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-foreground">
                      <Clock className="h-4 w-4 text-primary" />
                      Itinerario y Horarios del Combo
                    </h4>
                    <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-bold text-primary">
                      {reserva.items && reserva.items.length > 0 ? reserva.items.length : excursion.comboItems?.length ?? 0} Actividades coordinadas
                    </span>
                  </div>

                  <div className="space-y-2.5 pt-0.5">
                    {reserva.items && reserva.items.length > 0 ? (
                      reserva.items.map((item, idx) => {
                        const act = item.actividad
                        const esPd = act.tipoItem === 'PASE_DIA'
                        const inicio = item.hora?.trim().slice(0, 5) || reserva.hora?.trim().slice(0, 5) || act.horaSalida?.trim().slice(0, 5) || '—'
                        const durMin = act.duracionMin ?? 0
                        const fin = (!esPd && inicio !== '—' && durMin > 0)
                          ? formatoMinutosAHora(minutosDesdeMedianoche(inicio) + durMin)
                          : (act.horaRegreso?.trim().slice(0, 5) || '—')
                        const durTexto = durMin > 0
                          ? (durMin >= 60 ? `${Math.floor(durMin / 60)}h ${durMin % 60 > 0 ? `${durMin % 60}m` : ''}`.trim() : `${durMin}m`)
                          : null
                        const fechaDistinta = formatDate(item.fecha) !== formatDate(reserva.fecha)

                        return (
                          <div
                            key={item.id}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/80 bg-card p-3 shadow-xs"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span
                                className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold shrink-0 ${
                                  esPd
                                    ? 'bg-success/10 text-success'
                                    : 'bg-primary text-primary-foreground'
                                }`}
                              >
                                {idx + 1}
                              </span>
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <p className="text-xs sm:text-sm font-bold text-foreground truncate">{act.nombre}</p>
                                  {esPd && (
                                    <span className="text-xs font-bold bg-success/10 text-success px-2 py-0.5 rounded-full border border-success/20 shrink-0">
                                      Daypass
                                    </span>
                                  )}
                                  {item.checkinAt && (
                                    <span className="text-xs font-bold bg-success/15 text-success px-2 py-0.5 rounded-full shrink-0">
                                      ✓ Embarcado
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5">
                                  {fechaDistinta && (
                                    <span className="font-bold text-primary">{formatDate(item.fecha)}</span>
                                  )}
                                  {act.ubicacion && (
                                    <span className="truncate max-w-[200px] flex items-center gap-0.5">
                                      <MapPin className="h-3 w-3 shrink-0" />
                                      {act.ubicacion}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="font-mono text-xs font-semibold text-foreground shrink-0 text-right">
                              {esPd ? (
                                <span className="text-success font-medium">Acceso libre (Todo el día)</span>
                              ) : inicio !== '—' ? (
                                <div className="space-y-0.5">
                                  <div className="text-foreground">
                                    {inicio} {fin !== '—' ? `→ ${fin}` : ''}
                                  </div>
                                  {durTexto && (
                                    <div className="text-xs font-normal text-muted-foreground">
                                      Duración: {durTexto}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <span className="text-muted-foreground">Horario según turno</span>
                              )}
                            </div>
                          </div>
                        )
                      })
                    ) : excursion.comboItems && excursion.comboItems.length > 0 ? (
                      excursion.comboItems.map((item, idx) => {
                        const act = item.actividad
                        const esPd = act.tipoItem === 'PASE_DIA'
                        const inicio = act.horaSalida?.trim().slice(0, 5) || '—'
                        const durMin = act.duracionMin ?? 0
                        const fin = (!esPd && inicio !== '—' && durMin > 0)
                          ? formatoMinutosAHora(minutosDesdeMedianoche(inicio) + durMin)
                          : (act.horaRegreso?.trim().slice(0, 5) || '—')
                        const durTexto = durMin > 0
                          ? (durMin >= 60 ? `${Math.floor(durMin / 60)}h ${durMin % 60 > 0 ? `${durMin % 60}m` : ''}`.trim() : `${durMin}m`)
                          : null

                        return (
                          <div
                            key={act.id}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/80 bg-card p-3 shadow-xs"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span
                                className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold shrink-0 ${
                                  esPd
                                    ? 'bg-success/10 text-success'
                                    : 'bg-primary text-primary-foreground'
                                }`}
                              >
                                {idx + 1}
                              </span>
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <p className="text-xs sm:text-sm font-bold text-foreground truncate">{act.nombre}</p>
                                  {esPd && (
                                    <span className="text-xs font-bold bg-success/10 text-success px-2 py-0.5 rounded-full border border-success/20 shrink-0">
                                      Daypass
                                    </span>
                                  )}
                                </div>
                                {act.categoria && (
                                  <p className="text-xs text-muted-foreground mt-0.5">{act.categoria}</p>
                                )}
                              </div>
                            </div>

                            <div className="font-mono text-xs font-semibold text-foreground shrink-0 text-right">
                              {esPd ? (
                                <span className="text-success font-medium">Acceso libre</span>
                              ) : inicio !== '—' ? (
                                <div className="space-y-0.5">
                                  <div className="text-foreground">
                                    {inicio} {fin !== '—' ? `→ ${fin}` : ''}
                                  </div>
                                  {durTexto && (
                                    <div className="text-xs font-normal text-muted-foreground">
                                      Duración: {durTexto}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <span className="text-muted-foreground">Horario según turno</span>
                              )}
                            </div>
                          </div>
                        )
                      })
                    ) : null}
                  </div>
                </div>
              )}

              {/* Incluye / No incluye */}
              {(excursion.incluye || excursion.noIncluye) && (
                <div className="grid gap-2.5 sm:grid-cols-2 pt-2">
                  {excursion.incluye && (
                    <div className="rounded-xl bg-success/10 p-3.5 border border-success/20">
                      <h4 className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-success">
                        <Check className="h-4 w-4" />
                        Incluye
                      </h4>
                      <p className="mt-1.5 text-xs sm:text-sm text-foreground/80 whitespace-pre-line">
                        {excursion.incluye}
                      </p>
                    </div>
                  )}
                  {excursion.noIncluye && (
                    <div className="rounded-xl bg-destructive/10 p-3.5 border border-destructive/20">
                      <h4 className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-destructive">
                        <X className="h-4 w-4" />
                        No incluye
                      </h4>
                      <p className="mt-1.5 text-xs sm:text-sm text-foreground/80 whitespace-pre-line">
                        {excursion.noIncluye}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Políticas */}
              {(excursion.politicas || config.notasPoliticas) && (
                <div className="rounded-xl bg-info/10 p-3.5 border border-info/20 space-y-2">
                  <h4 className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-info">
                    <Shield className="h-4 w-4" />
                    Políticas y recomendaciones
                  </h4>
                  {excursion.politicas && (
                    <p className="mt-1.5 text-xs sm:text-sm text-foreground/80 whitespace-pre-line">
                      {excursion.politicas}
                    </p>
                  )}
                  {config.notasPoliticas && (
                    <p className="text-xs sm:text-sm text-foreground/80 whitespace-pre-line pt-2 border-t border-info/20">
                      <strong className="text-foreground">Políticas del operador:</strong> {config.notasPoliticas}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Detalles de la reserva */}
          <div className="space-y-4 p-4 sm:p-6">
            <h3 className="font-bold text-xs sm:text-sm uppercase tracking-wider text-muted-foreground">Detalles del Pasaje</h3>

            <div className="grid grid-cols-2 gap-3 sm:gap-4">
              <div className="flex items-center gap-3 p-3 rounded-xl bg-muted/40">
                <div className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-lg bg-background text-primary">
                  <CalendarDays className="h-4 w-4 sm:h-5 sm:w-5" />
                </div>
                <div>
                  <p className="text-xs uppercase font-bold text-muted-foreground">Fecha</p>
                  <p className="font-semibold text-xs sm:text-sm">
                    {formatDate(reserva.fecha, { moneda })}
                  </p>
                </div>
              </div>

              {reserva.hora ? (
                <div className="flex items-center gap-3 p-3 rounded-xl bg-muted/40">
                  <div className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-lg bg-background text-primary">
                    <Clock className="h-4 w-4 sm:h-5 sm:w-5" />
                  </div>
                  <div>
                    <p className="text-xs uppercase font-bold text-muted-foreground">Hora</p>
                    <p className="font-semibold text-xs sm:text-sm">{reserva.hora}</p>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-3 p-3 rounded-xl bg-muted/40">
                  <div className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-lg bg-background text-primary">
                    <Users className="h-4 w-4 sm:h-5 sm:w-5" />
                  </div>
                  <div>
                    <p className="text-xs uppercase font-bold text-muted-foreground">Pasajeros</p>
                    <p className="font-semibold text-xs sm:text-sm">{reserva.adultos + reserva.ninos} total</p>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center gap-3 p-3 rounded-xl bg-muted/40">
              <div className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-lg bg-background text-primary">
                <Users className="h-4 w-4 sm:h-5 sm:w-5" />
              </div>
              <div>
                <p className="text-xs uppercase font-bold text-muted-foreground">Desglose de pasajeros</p>
                <p className="font-semibold text-xs sm:text-sm">
                  {reserva.adultos} adulto{reserva.adultos !== 1 ? 's' : ''}
                  {reserva.ninos > 0 && `, ${reserva.ninos} niño${reserva.ninos !== 1 ? 's' : ''}`}
                </p>
              </div>
            </div>

            {/* Pasajeros detalle */}
            {reserva.pasajeros.length > 0 && (
              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">Check-in de pasajeros:</p>
                <div className="flex flex-wrap gap-2">
                  {reserva.pasajeros.map((p, i) => (
                    <span
                      key={p.id}
                      className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1 text-xs font-semibold"
                    >
                      {p.tipo === 'ADULTO' ? 'Adulto' : 'Niño'} #{i + 1}
                      {p.presente && <span className="text-success font-bold">✓ Embarcado</span>}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Notas / Solicitudes especiales */}
            {reserva.notas && (
              <div className="rounded-xl bg-muted/50 p-3.5 border border-border/60">
                <p className="text-xs uppercase font-bold text-muted-foreground mb-1">
                  Notas / Solicitudes Especiales
                </p>
                <p className="text-xs sm:text-sm text-foreground/90 whitespace-pre-line">
                  {reserva.notas}
                </p>
              </div>
            )}
          </div>

          {/* Resumen de pago */}
          <div className="border-t border-border bg-muted/20 p-4 sm:p-6 space-y-3">
            <h3 className="font-bold text-xs sm:text-sm uppercase tracking-wider text-muted-foreground mb-3">Resumen de Pago</h3>
            <div className="space-y-2 text-xs sm:text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Subtotal</span>
                <span className="font-semibold">{formatMoney(Number(reserva.subtotal), { moneda })}</span>
              </div>
              {Number(reserva.descuento) > 0 && (
                <div className="flex justify-between text-success">
                  <span>Descuento aplicado</span>
                  <span className="font-semibold">-{formatMoney(Number(reserva.descuento), { moneda })}</span>
                </div>
              )}
              {Number(reserva.impuestos) > 0 && (
                <div className="flex justify-between text-muted-foreground">
                  <span>Impuestos incluidos</span>
                  <span className="font-semibold">{formatMoney(Number(reserva.impuestos), { moneda })}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-border/60 pt-2 text-sm sm:text-base font-bold text-foreground">
                <span>Total</span>
                <span className="tabular-nums">{formatMoney(Number(reserva.total), { moneda })}</span>
              </div>
            </div>

            {/* Saldo pendiente */}
            {!saldo.liquidada && (
              <div className="mt-4 rounded-xl bg-warning/15 p-3.5 border border-warning/25 text-xs sm:text-sm">
                <div className="flex items-center gap-2 font-bold text-warning">
                  <CreditCard className="h-4 w-4" />
                  Saldo pendiente: {formatMoney(saldo.saldo, { moneda })}
                </div>
                <p className="mt-1 text-xs text-warning/90">
                  Puedes liquidar el saldo pendiente antes de abordar.
                </p>
              </div>
            )}

            {/* Pagos realizados */}
            {reserva.pagos && reserva.pagos.length > 0 && (
              <div className="mt-4 pt-3 border-t border-border/40">
                <h4 className="font-bold text-xs uppercase tracking-wider text-muted-foreground mb-2">Comprobantes de pago</h4>
                <div className="space-y-1.5">
                  {reserva.pagos.map((pago, idx) => (
                    <div key={idx} className="flex items-center justify-between text-xs sm:text-sm p-2.5 rounded-xl bg-background border border-border">
                      <span className="text-muted-foreground">
                        {formatDate(pago.createdAt, { moneda })}
                      </span>
                      <span className="font-bold text-success tabular-nums">
                        +{formatMoney(Number(pago.monto), { moneda })}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* CTA Mobile-First */}
        <div className="flex flex-col sm:flex-row gap-3 pt-2">
          <Link
            href="/cliente/mis-excursiones"
            className="flex-1 rounded-xl border border-border bg-card py-3.5 text-center text-xs sm:text-sm font-bold transition hover:bg-muted active:scale-[0.99]"
          >
            Volver a mis excursiones
          </Link>
          <Link
            href="/cliente/excursiones"
            className="flex-1 rounded-xl bg-primary py-3.5 text-center text-xs sm:text-sm font-bold text-primary-foreground shadow-sm transition hover:bg-primary/90 active:scale-[0.99]"
          >
            Explorar más excursiones
          </Link>
        </div>
      </div>
    </div>
  )
}
