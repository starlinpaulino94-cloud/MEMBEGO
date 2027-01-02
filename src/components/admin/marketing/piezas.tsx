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
