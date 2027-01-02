import { Campo } from '@/components/ui/campo'
import { Input } from '@/components/ui/input'
import { guardarUmbralesRetencion } from '@/modules/riesgo/actions'
import type { UmbralesRetencion } from '@/modules/riesgo/semaforo'
import { Cabecera } from '../diario/piezas'
import { FormAccion, type Accion } from '../diario/FormAccion'

const CAMPOS: readonly (readonly [keyof UmbralesRetencion, string, string])[] = [
  ['riesgoDias', 'En riesgo a los (días)', 'Sin venir, con la membresía vigente.'],
  ['dormidoDias', 'Dormido a los (días)', 'Sin venir. Siempre más que el anterior.'],
  ['perdidoDias', 'Perdido a los (días)', 'Desde que venció su membresía sin renovar.'],
  ['venceDias', 'Aviso de vencimiento (días antes)', 'A quien todavía le quedan usos.'],
]

/** «Cuándo un cliente cambia de estado». Los mismos números valen para Riesgo, la ficha y los avisos automáticos. */
export function Umbrales({ umbrales, volver }: { umbrales: UmbralesRetencion; volver: string }) {
  return (
    <div className="emp-pantalla">
      <Cabecera titulo="Cuándo un cliente cambia de estado" texto="Se usa en la lista de clientes, en su ficha, en Riesgo y en los avisos automáticos." volver={volver} />
      <FormAccion accion={guardarUmbralesRetencion as Accion} exito="Umbrales guardados." boton="Guardar" volver={volver}>
        {CAMPOS.map(([clave, etiqueta, ayuda]) => (
          <Campo key={clave} id={clave} etiqueta={etiqueta} ayuda={ayuda}>
            {(control) => <Input type="number" inputMode="numeric" name={clave} defaultValue={umbrales[clave]} min={1} max={365} required {...control} />}
          </Campo>
        ))}
      </FormAccion>
    </div>
  )
}
