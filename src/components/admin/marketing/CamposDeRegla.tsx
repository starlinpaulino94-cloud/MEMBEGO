'use client'

import { useState } from 'react'
import { SelectNativo } from '@/components/ui/select-nativo'
import { Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { BENEFICIARIO_LABEL, TIPO_LABEL, TRIGGER_LABEL } from '@/modules/growth/reglas'
import { Campo } from '../diario/productos/campos'

export interface ReglaParaEditar {
  nombre: string
  trigger: string
  valorCondicion: number
  planId: string | null
  beneficiario: string
  recompensaTipo: string
  recompensaValor: number
  recompensaPromocionId: string | null
}
const opciones = (de: Record<string, string>) =>
  Object.entries(de).map(([v, t]) => (
    <option key={v} value={v}>
      {t}
    </option>
  ))

/** Los campos que no aplican a lo elegido se apagan (no se mandan): un beneficio digital no lleva valor, y solo «N referidos» pide cuántos. */
export function CamposDeRegla({ r, promociones, planes }: { r?: ReglaParaEditar; promociones: { id: string; titulo: string }[]; planes: { id: string; nombre: string }[] }) {
  const [cuando, setCuando] = useState(r?.trigger ?? 'REGISTRO')
  const [tipo, setTipo] = useState(r?.recompensaTipo ?? 'PUNTOS')
  const digital = tipo === 'BENEFICIO'
  return (
    <div className="emp-cols" data-dos>
      <Tarjeta id="regla-nombre" titulo="La regla">
        <Campo etiqueta="Nombre de la regla" nombre="nombre" required maxLength={80} defaultValue={r?.nombre} placeholder="Ej: Bono por registro" />
      </Tarjeta>
      <Tarjeta id="regla-cuando" titulo="Cuándo se entrega">
        <div className="emp-dos">
          <label className="emp-fl">
            Cuando el referido
            <SelectNativo name="trigger" value={cuando} onChange={(e) => setCuando(e.target.value)}>
              {opciones(TRIGGER_LABEL)}
            </SelectNativo>
          </label>
          <Campo etiqueta="¿Cuántos referidos?" nombre="valorCondicion" type="number" min={1} step={1} defaultValue={r?.valorCondicion ?? 3} disabled={cuando !== 'N_REFERIDOS'} />
        </div>
        <label className="emp-fl">
          Solo si compró este plan
          <SelectNativo name="planId" defaultValue={r?.planId ?? ''}>
            <option value="">Cualquier plan</option>
            {planes.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre}
              </option>
            ))}
          </SelectNativo>
        </label>
      </Tarjeta>
      <Tarjeta id="regla-que" titulo="Qué se entrega">
        <div className="emp-dos">
          <label className="emp-fl">
            A quién se recompensa
            <SelectNativo name="beneficiario" defaultValue={r?.beneficiario ?? 'REFERENTE'}>
              {opciones(BENEFICIARIO_LABEL)}
            </SelectNativo>
          </label>
          <label className="emp-fl">
            Tipo
            <SelectNativo name="recompensaTipo" value={tipo} onChange={(e) => setTipo(e.target.value)}>
              {opciones(TIPO_LABEL)}
            </SelectNativo>
          </label>
          <Campo etiqueta="Valor" nombre="recompensaValor" type="number" min={0} step="0.01" max={tipo === 'DESCUENTO_PORCENTAJE' ? 100 : undefined} defaultValue={r?.recompensaValor || ''} disabled={digital} required={!digital} />
          <label className="emp-fl">
            Cuál beneficio digital
            <SelectNativo name="recompensaPromocionId" defaultValue={r?.recompensaPromocionId ?? ''} disabled={!digital} required={digital}>
              <option value="">Elige uno</option>
              {promociones.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.titulo}
                </option>
              ))}
            </SelectNativo>
          </label>
        </div>
      </Tarjeta>
    </div>
  )
}
