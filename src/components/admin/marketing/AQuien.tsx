'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { SelectNativo } from '@/components/ui/select-nativo'
import { Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { VER_SEGMENTO, type SegmentoValue } from '@/modules/admin/segmentos-def'

/** El grupo que recibe el aviso. «Plan» solo cuenta cuando el grupo es por plan; «Ver quiénes son» abre el directorio ya filtrado. */
export function AQuien({ grupos, planes, children }: { grupos: readonly (readonly [string, string])[]; planes: { id: string; nombre: string }[]; children: React.ReactNode }) {
  const [grupo, setGrupo] = useState<string>('todos')
  const ver = VER_SEGMENTO[grupo as SegmentoValue]
  return (
    <div className="emp-cols" data-dos>
      <Tarjeta id="aviso-quien" titulo="A quién">
        <div className="emp-dos">
          <label className="emp-fl">
            Segmento destinatario
            <SelectNativo name="segmento" value={grupo} onChange={(e) => setGrupo(e.target.value)}>
              {grupos.map(([v, t]) => (
                <option key={v} value={v}>
                  {t}
                </option>
              ))}
            </SelectNativo>
          </label>
          <label className="emp-fl">
            Plan
            <SelectNativo name="planId" defaultValue="" disabled={grupo !== 'plan'} required={grupo === 'plan'}>
              <option value="">Selecciona un plan</option>
              {planes.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre}
                </option>
              ))}
            </SelectNativo>
          </label>
        </div>
      </Tarjeta>
      {children}
      {ver ? (
        <Tarjeta id="aviso-antes" titulo="Antes de enviar">
          <div className="emp-acciones">
            {/* En otra pestaña: en esta se perdería el mensaje que ya está escrito. */}
            <Button asChild>
              <a href={ver} target="_blank" rel="noopener">
                Ver quiénes son
              </a>
            </Button>
          </div>
        </Tarjeta>
      ) : null}
    </div>
  )
}
