import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SelectNativo } from '@/components/ui/select-nativo'
import { SelectorColor } from '@/components/ui/selector-color'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { paletaDelPlan } from '@/components/admin/paleta-del-plan'
import { PlanImagenUpload } from '@/components/admin/PlanImagenUpload'
import { Ir, Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { actualizarPlan, crearPlan } from '@/modules/admin/planActions'
import { NOMBRE_PLAN_MAX, type ValoresPlan } from '@/modules/planes/formulario'
import { COLOR_MARCA_POR_DEFECTO, normalizeCompanyBrandColor } from '@/lib/company-branding'
import { FormAccion, type Accion } from '../diario/FormAccion'
import { Cabecera } from '../diario/piezas'
import { RUTA_PLANES, RUTA_PLANTILLAS } from './rutas'

/** Crear y editar: los mismos campos que lee la acción de siempre, repartidos como en la demo. */
export function FormularioDePlan({ planId, valores, companyId, simbolo, plantilla }: { planId?: string; valores: ValoresPlan; companyId: string | null; simbolo: string; plantilla?: string }) {
  const crear = !planId
  const guardar: Accion = async (_, datos) => {
    'use server'
    if (planId) datos.set('planId', planId)
    const r = await (planId ? actualizarPlan : crearPlan)({}, datos)
    // Con varios campos mal, se dice cuáles: «Hay 3 campos por corregir» no ayuda a encontrarlos.
    const fallos = Object.values(r.campos ?? {})
    return { success: r.success, error: fallos.length > 1 ? fallos.join(' ') : r.error }
  }
  const color = normalizeCompanyBrandColor(valores.color) ?? (crear ? COLOR_MARCA_POR_DEFECTO : null)
  const boton = crear ? 'Publicar plan' : 'Guardar cambios'
  return (
    <div className="emp-pantalla">
      <Cabecera titulo={crear ? 'Crear plan' : valores.nombre} volver={RUTA_PLANES} />
      {plantilla ? (
        <p className="emp-aviso">
          Parte de la plantilla «{plantilla}». Es una copia tuya: cámbiala como quieras antes de publicarla.
        </p>
      ) : null}
      <FormAccion accion={guardar} exito={crear ? 'Plan publicado.' : 'Plan guardado.'} volver={RUTA_PLANES} boton={crear ? boton : 'Guardar opciones'} suave className="emp-pantalla">
        <div className="emp-k emp-form">
          <label className="emp-fl">
            Nombre del plan
            <Input name="nombre" required maxLength={NOMBRE_PLAN_MAX} defaultValue={valores.nombre} placeholder="Plan familiar" autoComplete="off" />
          </label>
          <div className="emp-dos">
            <label className="emp-fl">
              Precio, en {simbolo}
              <Input name="precio" type="number" inputMode="decimal" min="0" step="0.01" required defaultValue={valores.precio} autoComplete="off" />
            </label>
            <label className="emp-fl">
              Usos que incluye
              <Input name="lavados" type="number" inputMode="numeric" min="0" defaultValue={valores.lavados} autoComplete="off" />
            </label>
          </div>
          <Button type="submit" className="emp-cta">
            {boton}
          </Button>
        </div>
        <div className="emp-cols" data-dos>
          <Tarjeta id="plan-opciones" titulo="Más opciones del plan">
            <div className="emp-dos">
              <label className="emp-fl">
                Vigencia (días)
                <Input name="vigenciaDias" type="number" inputMode="numeric" min="1" defaultValue={valores.vigenciaDias} autoComplete="off" />
              </label>
              <label className="emp-fl">
                Usos incluidos
                <SelectNativo name="esIlimitado" defaultValue={valores.esIlimitado ? 'on' : ''}>
                  <option value="">Con límite</option>
                  <option value="on">Ilimitados</option>
                </SelectNativo>
              </label>
            </div>
            <label className="emp-fl">
              Descripción breve
              <Input name="descripcion" defaultValue={valores.descripcion} autoComplete="off" />
            </label>
            <label className="emp-fl">
              Beneficios, uno por línea
              <Textarea name="beneficios" rows={4} defaultValue={valores.beneficios} />
            </label>
          </Tarjeta>
          <Tarjeta id="plan-aspecto" titulo="Cómo se ve">
            <div className="emp-fl" role="group" aria-label="Imagen del plan">
              Imagen del plan
              <PlanImagenUpload companyId={companyId} planId={planId ?? null} currentUrl={valores.imagenUrl || null} />
            </div>
            <div className="emp-fl">
              Color del plan
              <SelectorColor nombre="color" valor={color} paleta={paletaDelPlan(valores.color)} />
            </div>
          </Tarjeta>
          <Tarjeta id="plan-disponible" titulo="Disponibilidad">
            {crear ? null : (
              <label className="emp-li emp-interruptor">
                <span>
                  Plan activo
                  <small>Si lo apagas, no se vende. Los miembros actuales siguen igual.</small>
                </span>
                <Switch name="activo" defaultChecked={valores.activo} />
              </label>
            )}
            <label className="emp-fl">
              Condiciones
              <Textarea name="condiciones" rows={3} defaultValue={valores.condiciones} placeholder="Ej: no aplica con otras promociones" />
            </label>
            <label className="emp-fl">
              Orden
              <Input name="orden" type="number" inputMode="numeric" defaultValue={valores.orden} autoComplete="off" />
              <small>El número menor sale primero.</small>
            </label>
          </Tarjeta>
        </div>
      </FormAccion>
      <div className="emp-acciones">
        <Ir href={RUTA_PLANTILLAS}>{plantilla ? 'Elegir otra plantilla' : 'Empezar desde una plantilla'}</Ir>
      </div>
    </div>
  )
}

// ── Plantillas ──────────────────────────────────────────────────────────────
