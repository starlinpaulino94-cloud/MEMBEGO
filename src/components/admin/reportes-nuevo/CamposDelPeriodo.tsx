'use client'

import { useRef } from 'react'
import { Input } from '@/components/ui/input'
import { SelectNativo } from '@/components/ui/select-nativo'

/** «Periodo», «Desde» y «Hasta». Tocar una fecha pasa el periodo a «Personalizado» antes de que el formulario se aplique. */
export function CamposDelPeriodo({ periodos, periodo, desde, hasta }: { periodos: readonly (readonly [string, string])[]; periodo: string; desde: string; hasta: string }) {
  const lista = useRef<HTMLSelectElement>(null)
  const personalizar = () => {
    if (lista.current) lista.current.value = 'personalizado'
  }
  return (
    <>
      <label className="emp-fl">
        Periodo
        <SelectNativo ref={lista} name="rango" defaultValue={periodo} key={`${periodo} ${desde} ${hasta}`}>
          {periodos.map(([clave, texto]) => (
            <option key={clave} value={clave}>
              {texto}
            </option>
          ))}
        </SelectNativo>
      </label>
      <label className="emp-fl">
        Desde
        <Input type="date" name="desde" required defaultValue={desde} key={desde} onChange={personalizar} />
      </label>
      <label className="emp-fl">
        Hasta
        <Input type="date" name="hasta" required defaultValue={hasta} key={hasta} onChange={personalizar} />
      </label>
    </>
  )
}
