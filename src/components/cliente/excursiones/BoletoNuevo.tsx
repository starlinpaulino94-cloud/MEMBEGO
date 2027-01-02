import { Titulo } from '@/components/cliente/descubrir/Titulo'
import { QrDePedido } from '@/components/pedidos/QrDePedido'
import { horaDicha } from '@/modules/cliente/ganado-nucleo'
import { precioCorto } from '@/modules/home/inicio-nuevo'
import { estadoDelBoleto, fechaDeBoleto, horaDeSalida, personasDichas } from '@/modules/excursiones/pantalla-nueva'
import type { ReservaParaCambiar } from '@/modules/excursiones/reservas/cambio-pasajeros'
import { ESTADOS_CERRADOS, type EstadoReserva } from '@/modules/excursiones/reservas/nucleo'
import { formatoMinutosAHora, minutosDesdeMedianoche } from '@/modules/excursiones/reservas/combos'
import type { reservaCliente } from '@/modules/excursiones/reservas/queries'
import { CambiarPasajeros } from './CambiarPasajeros'

type Boleto = NonNullable<Awaited<ReturnType<typeof reservaCliente>>>

// La de `carrito/piezas` es de cliente y esta pantalla se dibuja en el servidor.
const dinero = (monto: number, moneda: string) => precioCorto(monto.toFixed(2), moneda)

const enLinea = (t: string | null | undefined) =>
  (t ?? '')
    .split(/\r?\n/)
    .map((l) => l.replace(/^[\s•·\-*]+/, '').trim())
    .filter(Boolean)
    .join(', ')

/** «Tu boleto» de la demo: el código para abordar y los datos de la salida. Se paga en el punto de salida. */
export function BoletoNuevo({ b, negocio, imagen, cambiar, notas }: { b: Boleto; negocio: string; imagen: string | null; cambiar: { reserva: ReservaParaCambiar; puede: boolean; porQueNo: string | null } | null; notas: string | null }) {
  const { reserva, excursion, saldo, checkinAt } = b
  const cerrada = ESTADOS_CERRADOS.includes(reserva.estado as EstadoReserva)
  const pagable = !cerrada || reserva.estado === 'COMPLETADA'
  const estado = estadoDelBoleto(reserva.estado)
  const hora = (reserva.hora || excursion?.horaSalida)?.trim().slice(0, 5) || null
  const regreso = hora && excursion?.duracionMin ? formatoMinutosAHora(minutosDesdeMedianoche(hora) + excursion.duracionMin) : (excursion?.horaRegreso?.trim().slice(0, 5) ?? null)
  const personas = personasDichas(reserva.adultos + reserva.ninos)
  const nombre = excursion?.nombre ?? 'Tu excursión'
  const incluye = enLinea(excursion?.incluye)
  const condiciones = [excursion?.politicas, notas].map((t) => t?.trim()).filter((t): t is string => Boolean(t))
  // En un combo cada actividad tiene su hora, y a veces su día: sin eso no se sabe a cuál ir.
  const pasos = excursion?.tipoItem === 'COMBO' ? reserva.items : []
  const filas: [string, string | null][] = [
    ['Punto de salida', excursion?.puntoSalida ?? excursion?.ubicacion ?? null],
    ['Regreso', regreso ? horaDicha(regreso) : null],
    ['Pasajeros', personas],
    ['Total', dinero(Number(reserva.total), reserva.moneda)],
    ['Pagado', dinero(saldo.pagado, reserva.moneda)],
    ['Falta', pagable && saldo.saldo > 0 ? dinero(saldo.saldo, reserva.moneda) : null],
  ]
  return (
    <div className="ini des mem-vio exc-boleto" data-sin-encabezado="boleto">
      <Titulo texto="Tu boleto" volver="/cliente/mis-excursiones" />
      <div className="des-pad">
        <section className="ped-qr mem-boleto" aria-label={nombre}>
          <div className="exc-talon">
            <h2>{nombre}</h2>
            <span className="ini-mut">{negocio}</span>
          </div>
          {cerrada ? (
            <span className="ped-estado">{estado.texto}</span>
          ) : checkinAt ? (
            <b>Ya abordaste</b>
          ) : imagen ? (
            <QrDePedido src={imagen} alt={`Tu código para abordar ${nombre}`} />
          ) : null}
          <b>{reserva.numero}</b>
          <dl className="exc-datos">
            {[
              ['Fecha', fechaDeBoleto(reserva.fecha)],
              ['Hora', horaDeSalida(hora) ?? 'Todo el día'],
              ['Personas', String(reserva.adultos + reserva.ninos)],
              ['Falta por pagar', pagable && saldo.saldo > 0 ? dinero(saldo.saldo, reserva.moneda) : 'Nada'],
            ].map(([de, es]) => (
              <div key={de}>
                <dt className="ini-mut">{de}</dt>
                <dd>{es}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="ped-qr mem-boleto exc-detalle" aria-labelledby="exc-tu-excursion">
          <h2 className="des-sec" id="exc-tu-excursion">
            Tu excursión
          </h2>
          <dl className="des-caja">
            {pasos.map((p) => (
              <div key={p.id}>
                <dt>{p.actividad.nombre}</dt>
                <dd>{[p.fecha.getTime() === reserva.fecha.getTime() ? null : fechaDeBoleto(p.fecha), p.actividad.tipoItem === 'PASE_DIA' ? 'Todo el día' : horaDeSalida(p.hora ?? hora)].filter(Boolean).join(', ')}</dd>
              </div>
            ))}
            {filas.map(([de, es]) =>
              es ? (
                <div key={de}>
                  <dt>{de}</dt>
                  <dd>{es}</dd>
                </div>
              ) : null
            )}
          </dl>
          {incluye || condiciones.length > 0 ? (
            <p className="ini-mut">{[incluye ? `Incluye: ${incluye}${/[.!?]$/.test(incluye) ? '' : '.'}` : null, ...condiciones].filter(Boolean).join(' ')}</p>
          ) : null}
          {cambiar ? cambiar.puede ? <CambiarPasajeros reservaId={reserva.id} moneda={reserva.moneda} r={cambiar.reserva} /> : cambiar.porQueNo ? <p className="ini-mut">{cambiar.porQueNo}</p> : null : null}
        </section>
      </div>
    </div>
  )
}
