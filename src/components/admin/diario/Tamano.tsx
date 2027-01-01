'use client'

import { useId } from 'react'
import type { Papel } from '@/components/impresion/AreaDeImpresion'

const PAPELES: readonly [Papel, string, string][] = [
  [58, 'Térmica 58 mm', 'Rollo pequeño'],
  [80, 'Térmica 80 mm', 'Rollo normal'],
  ['carta', 'Carta', 'Hoja completa'],
]

/** «Papel»: las tres tarjetas de la demo. El nombre del grupo sale de `useId`: uno fijo se desmarca al llegar la página por partes. */
export function Tamano({ papel, alElegir }: { papel: Papel; alElegir: (p: Papel) => void }) {
  const grupo = useId()
  return (
    <fieldset className="emp-ops">
      <legend>Papel</legend>
      {PAPELES.map(([valor, nombre, detalle]) => (
        <label key={valor} className="emp-op">
          <input type="radio" name={grupo} className="sr-only" checked={papel === valor} onChange={() => alElegir(valor)} />
          <b>{nombre}</b>
          <span>{detalle}</span>
        </label>
      ))}
    </fieldset>
  )
}
