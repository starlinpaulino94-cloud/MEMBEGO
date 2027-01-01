import type { SerieResumen } from '@/modules/admin/resumen/consultas'
import { Tarjeta } from './piezas'

const TITULO = { canjes: 'Canjes, últimos 14 días', registros: 'Registros nuevos, últimos 14 días' } as const

/** Las barras de la demo, una por día. El dibujo se esconde al lector de pantalla: los números están en «Ver los datos». */
export function Serie14({ serie, idioma, children }: { serie: SerieResumen; idioma: string; children?: React.ReactNode }) {
  const maximo = Math.max(...serie.dias.map((d) => d.total), 1)
  const dia = (fecha: string) => new Intl.DateTimeFormat(idioma, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${fecha}T12:00:00Z`))
  return (
    <Tarjeta id={`inicio-${serie.tipo}`} titulo={TITULO[serie.tipo]}>
      <div className="emp-barras" aria-hidden>
        {serie.dias.map((d) => (
          <div key={d.fecha}>
            <span>{d.total > 0 ? d.total : ''}</span>
            <i style={{ height: `${(d.total / maximo) * 72}%` }} />
            <span>{Number(d.fecha.slice(8))}</span>
          </div>
        ))}
      </div>
      <details className="emp-datos">
        <summary>Ver los datos</summary>
        <dl>
          {serie.dias.map((d) => (
            <div key={d.fecha} className="emp-dato">
              <dt>{dia(d.fecha)}</dt>
              <dd>{d.total}</dd>
            </div>
          ))}
        </dl>
      </details>
      {children}
    </Tarjeta>
  )
}
