import { SelectorColor } from '@/components/ui/selector-color'
import { Switch } from '@/components/ui/switch'
import { paletaDelPlan } from '@/components/admin/paleta-del-plan'
import { Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { actualizarRuletaPremio, cambiarActivoRuletaPremio, crearRuletaPremio } from '@/modules/gamificacion/ruletaActions'
import { FormAccion, type Accion } from '../diario/FormAccion'
import { Peligro } from '../diario/pedidos/PedidoNuevo'
import { Cabecera } from '../diario/piezas'
import { CamposDePremio } from './CamposDePremio'
import type { PremioDeRuleta } from './Ruleta'
import { premioDeRuleta, RUTA_RULETA } from './rutas'

const COLOR = paletaDelPlan('')[0]?.valor ?? ''

export function FormularioDePremio({ p, nombre, promociones }: { p?: PremioDeRuleta; nombre?: string; promociones: { id: string; titulo: string }[] }) {
  const id = p?.id
  const estaba = p?.activo
  const guardar: Accion = async (_, datos) => {
    'use server'
    if (!id) return crearRuletaPremio({}, datos)
    datos.set('id', id)
    const r = await actualizarRuletaPremio({}, datos)
    const activo = datos.get('activo') === 'on'
    if (r.error || activo === estaba) return r
    return (await cambiarActivoRuletaPremio(id, activo)).ok ? r : { error: 'El premio se guardó, pero no se pudo encender o apagar.' }
  }
  return (
    <div className="emp-pantalla">
      <Cabecera titulo={p ? p.nombre : 'Premio'} volver={RUTA_RULETA} />
      <FormAccion accion={guardar} exito="Premio guardado." boton="Guardar premio" volver={RUTA_RULETA} className="emp-form-suelto">
        <Tarjeta>
          <CamposDePremio p={{ nombre: p?.nombre ?? nombre ?? '', tipo: p?.tipo ?? 'PROMOCION', promocionId: p?.promocionId ?? '', peso: p?.probabilidad ?? 1 }} promociones={promociones} />
          <div className="emp-fl">
            Color
            <SelectorColor nombre="color" valor={p?.color ?? COLOR} paleta={paletaDelPlan(p?.color ?? COLOR)} />
          </div>
          <input type="hidden" name="orden" value={p?.orden ?? 0} />
          {p ? (
            <label className="emp-li emp-interruptor">
              <span>Premio activo</span>
              <Switch name="activo" defaultChecked={p.activo} />
            </label>
          ) : null}
        </Tarjeta>
      </FormAccion>
      {p ? (
        <Tarjeta>
          <div className="emp-acciones">
            <Peligro href={premioDeRuleta(p.id, 'eliminar')}>Eliminar premio</Peligro>
          </div>
        </Tarjeta>
      ) : null}
    </div>
  )
}
