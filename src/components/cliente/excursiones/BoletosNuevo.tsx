import Link from 'next/link'
import { Pantalla } from '@/components/cliente/cuenta/piezas'
import { Vacio } from '@/components/cliente/descubrir/ExplorarNuevo'
import { FotoProducto } from '@/components/cliente/inicio-nuevo/FotoProducto'
import { diaDeSalida, estadoDelBoleto, horaDeSalida, personasDichas } from '@/modules/excursiones/pantalla-nueva'
import type { BoletoDeLista } from '@/modules/excursiones/reservas/boletos'

/** «Mis boletos» de la demo: una fila por reserva, lo que viene primero. */
export function BoletosNuevo({ boletos, hoy }: { boletos: readonly BoletoDeLista[]; hoy: string }) {
  return (
    <Pantalla clave="boletos" titulo="Mis boletos" volver="/cliente/menu">
      {boletos.length === 0 ? (
        <Vacio texto="No tienes excursiones" href="/cliente/excursiones" accion="Ver excursiones" />
      ) : (
        <>
          <ul className="exc-tarjetas" aria-label="Mis boletos">
            {boletos.map((b) => {
              const estado = estadoDelBoleto(b.estado)
              return (
                <li key={b.id}>
                  <Link href={`/cliente/mis-excursiones/${b.id}`} className="des-c des-plan" data-testid="mi-boleto">
                    <FotoProducto src={b.foto} nombre={b.nombre} sizes="3.0625rem" className="des-mini" />
                    <span className="des-x">
                      <b>{b.nombre}</b>
                      <span className="ini-mut">{[diaDeSalida(b.fecha.toISOString(), hoy), horaDeSalida(b.hora), personasDichas(b.personas)].filter(Boolean).join(', ')}</span>
                    </span>
                    <span className="ped-estado" data-tono={estado.tono}>
                      {estado.texto}
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
          <Link href="/cliente/excursiones" className="des-cta des-claro">
            Buscar excursiones
          </Link>
        </>
      )}
    </Pantalla>
  )
}
