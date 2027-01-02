import { Dato } from '@/components/admin/inicio-nuevo/piezas'
import { Cabecera } from '../diario/piezas'
import { FormAccion, type Accion } from '../diario/FormAccion'

/** «¿Seguro?», en su propia pantalla: qué va a pasar, el botón que lo hace y el que vuelve. */
export function Confirmar({
  titulo,
  volver,
  despues = volver,
  pregunta,
  dice,
  boton,
  exito,
  peligro,
  accion,
  children,
}: {
  titulo: string
  volver: string
  /** A dónde va al terminar, si no es de donde vino (lo que se borró ya no tiene ficha). */
  despues?: string
  pregunta: string
  dice?: string
  boton: string
  exito: string
  peligro?: boolean
  accion: Accion
  children?: React.ReactNode
}) {
  return (
    <div className="emp-pantalla">
      <Cabecera titulo={titulo} volver={volver} />
      <FormAccion accion={accion} exito={exito} volver={despues} boton={boton} cancelar="No, volver" atras={volver} peligro={peligro}>
        <h2>{pregunta}</h2>
        {dice ? <p>{dice}</p> : null}
        {children}
      </FormAccion>
    </div>
  )
}

/** Barras acostadas: cada una contra la mayor. El número va escrito: el dibujo solo ayuda. `escrito`: cómo se escribe (dinero, %). */
export function Tramos({ datos, escrito = (n) => n.toLocaleString('en-US') }: { datos: readonly (readonly [string, number])[]; escrito?: (n: number) => string }) {
  const mayor = Math.max(...datos.map(([, n]) => n), 1)
  return (
    <ul className="emp-tramos">
      {datos.map(([texto, n]) => (
        <li key={texto}>
          <span>
            {texto} <b>{escrito(n)}</b>
          </span>
          <i style={{ '--parte': `${(n / mayor) * 100}%` } as React.CSSProperties} aria-hidden />
        </li>
      ))}
    </ul>
  )
}

/** Columnas, con sus números también en «Ver los datos» para quien no ve el dibujo. `pie`: lo que cabe debajo de la columna; `arriba`: lo que cabe encima, si no es el número tal cual. */
export function Columnas({ datos }: { datos: readonly { texto: string; pie: string; n: number; arriba?: string; detalle?: string }[] }) {
  const mayor = Math.max(...datos.map((d) => d.n), 1)
  return (
    <>
      <div className="emp-barras" aria-hidden>
        {datos.map((d) => (
          <div key={d.texto}>
            <span>{d.arriba ?? (d.n > 0 ? d.n : '')}</span>
            <i style={{ height: `${(d.n / mayor) * 72}%` }} />
            <span>{d.pie || '\u00a0'}</span>
          </div>
        ))}
      </div>
      <details className="emp-datos">
        <summary>Ver los datos</summary>
        <dl>
          {datos.map((d) => (
            <Dato key={d.texto} etiqueta={d.texto}>
              {d.detalle ?? d.n}
            </Dato>
          ))}
        </dl>
      </details>
    </>
  )
}
