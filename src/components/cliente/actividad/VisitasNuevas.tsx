import Link from 'next/link'
import { Pantalla } from '@/components/cliente/cuenta/piezas'
import { Vacio } from '@/components/cliente/descubrir/ExplorarNuevo'
import { Foto } from '@/components/cliente/inicio/Modulo'
import type { VisitaMia } from '@/modules/cliente/actividad'
import { cuandoFue, estadoDeVisita, visitaPorConfirmar } from '@/modules/cliente/actividad-nucleo'
import { precioCorto } from '@/modules/home/inicio-nuevo'
import type { VisitaDetalle } from '@/modules/visitas-membego/queries'
import { Datos, Sello } from './piezas'
import { ResponderVisita } from './ResponderVisita'

/** «Mis visitas» de la demo: una tarjeta por visita, con lo que se usó, el día y su estado. */
export function VisitasNuevas({ visitas }: { visitas: readonly VisitaMia[] }) {
  const ahora = new Date()
  return (
    <Pantalla clave="visitas" titulo="Mis visitas" volver="/cliente/menu/opciones">
      {visitas.length === 0 ? (
        <Vacio texto="Todavía no tienes visitas" />
      ) : (
        <ul className="des-lista-c" data-testid="mis-visitas">
          {visitas.map((v) => (
            <li key={v.id}>
              <Link href={`/cliente/visitas/${v.id}`} className="des-c des-plan" data-testid="visita-fila">
                <Foto src={v.foto} nombre={v.empresa} sizes="3.0625rem" className="des-mini" />
                <span className="des-x">
                  <b>{v.empresa}</b>
                  <span className="ini-mut">{[v.incluido, cuandoFue(v.openedAt, ahora)].filter(Boolean).join(', ')}</span>
                </span>
                <Sello estado={estadoDeVisita(v)} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Pantalla>
  )
}

/** «Tu visita»: lo que el negocio anotó además y si es correcto. Las comisiones del negocio nunca salen aquí. */
export function VisitaNueva({ v, foto }: { v: VisitaDetalle; foto: string | null }) {
  const dinero = (n: string) => precioCorto(n, v.currency)
  const abiertas = v.disputas.filter((d) => d.status === 'OPEN' || d.status === 'UNDER_REVIEW')
  const resuelta = v.disputas.find((d) => d.resolution)
  const paraDecir = { status: v.status, ancillaryTotal: v.ancillaryTotal, customerConfirmedAt: v.customerConfirmedAt, disputasAbiertas: abiertas.length }
  const compro = Number(v.ancillaryTotal) > 0
  return (
    <Pantalla clave="visita" titulo="Tu visita" volver="/cliente/visitas">
      <Foto src={foto} nombre={v.empresa} sizes="(min-width: 64rem) 40rem, 100vw" className="des-foto" />
      <h2 className="act-titulo">{v.empresa}</h2>
      <p data-testid="visita-incluido">{[v.incluido ? `${v.incluido.producto}${v.incluido.cantidad > 1 ? `, ${v.incluido.cantidad}` : ''}` : null, cuandoFue(v.openedAt, new Date())].filter(Boolean).join(', ')}</p>
      {compro ? (
        <div className="des-c act-ademas">
          <Datos filas={[['Compraste además', dinero(v.ancillaryTotal)]]} />
          {/* Sin ver qué se anotó no se puede decir si es correcto. */}
          {v.ventas
            .filter((s) => s.status !== 'REVERSED')
            .flatMap((s) => s.lineas)
            .map((l, i) => (
              <p key={i} className="ini-mut des-entre-filas">
                <span>
                  {l.description}
                  {l.quantity > 1 ? `, ${l.quantity}` : ''}
                </span>
                <span>{dinero(l.lineTotal)}</span>
              </p>
            ))}
        </div>
      ) : null}
      {visitaPorConfirmar(paraDecir) ? (
        <ResponderVisita visitId={v.id} total={v.ancillaryTotal} />
      ) : (
        <span className="act-sello" data-testid={v.customerConfirmedAt ? 'visita-confirmada' : abiertas.length > 0 ? 'visita-reportada' : undefined}>
          <Sello estado={estadoDeVisita(paraDecir)} />
        </span>
      )}
      {abiertas.length > 0 ? <p className="des-aviso des-amarillo">Recibimos tu reporte. Membego lo está revisando con el negocio.</p> : null}
      {resuelta ? <p className="des-aviso">Revisamos tu reporte. {resuelta.resolution}</p> : null}
    </Pantalla>
  )
}
