import { SelectNativo } from '@/components/ui/select-nativo'
import { crearReglaRecompensa } from '@/modules/admin/recompensaActions'
import { FormAccion, type Accion } from '../diario/FormAccion'
import { Cabecera } from '../diario/piezas'
import { Campo } from '../diario/productos/campos'
import { RUTA_PROGRAMA } from './rutas'

const crear: Accion = async (_, datos) => {
  'use server'
  return crearReglaRecompensa({}, datos)
}

export const PremioPorCantidadNuevo = () => (
  <div className="emp-pantalla">
    <Cabecera titulo="Agregar premio por cantidad" volver={RUTA_PROGRAMA} />
    <FormAccion accion={crear} exito="Premio agregado." boton="Guardar" volver={RUTA_PROGRAMA} cancelar="Cancelar">
      <div className="emp-dos">
        <Campo etiqueta="Nombre" nombre="nombre" required placeholder="Ej: 3 referidos, 1 uso gratis" />
        <Campo etiqueta="¿Cuántos referidos?" nombre="valorCondicion" type="number" min={1} step={1} required />
        <label className="emp-fl">
          Tipo
          <SelectNativo name="tipoRecompensa" defaultValue="LAVADOS_GRATIS">
            <option value="LAVADOS_GRATIS">Usos gratis</option>
            <option value="DESCUENTO_PORCENTAJE">Descuento (%)</option>
            <option value="DESCUENTO_MONTO">Descuento (RD$)</option>
          </SelectNativo>
        </label>
        <Campo etiqueta="Valor" nombre="valorRecompensa" type="number" min={0} step="0.01" required />
      </div>
    </FormAccion>
  </div>
)
