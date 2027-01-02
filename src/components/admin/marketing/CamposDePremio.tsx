'use client'

import { useState } from 'react'
import { SelectNativo } from '@/components/ui/select-nativo'
import { Campo } from '../diario/productos/campos'

export function CamposDePremio({ p, promociones }: { p: { nombre: string; tipo: string; promocionId: string; peso: number }; promociones: { id: string; titulo: string }[] }) {
  const [tipo, setTipo] = useState(p.tipo)
  const entrega = tipo === 'PROMOCION'
  return (
    <div className="emp-dos">
      <Campo etiqueta="Nombre del premio" nombre="nombre" required maxLength={60} defaultValue={p.nombre} placeholder="Ej: Lavado GRATIS" />
      <label className="emp-fl">
        Qué entrega
        <SelectNativo name="tipo" value={tipo} onChange={(e) => setTipo(e.target.value)}>
          <option value="PROMOCION">Una promoción</option>
          <option value="NADA">Nada, sigue participando</option>
        </SelectNativo>
      </label>
      <label className="emp-fl">
        Promoción que se entrega
        <SelectNativo name="promocionId" defaultValue={p.promocionId} disabled={!entrega} required={entrega}>
          <option value="">Elige una promoción</option>
          {promociones.map((x) => (
            <option key={x.id} value={x.id}>
              {x.titulo}
            </option>
          ))}
        </SelectNativo>
      </label>
      <Campo etiqueta="Probabilidad (peso)" nombre="probabilidad" type="number" min={1} step={1} required defaultValue={p.peso} nota="Peso 3 sale el triple que peso 1." />
    </div>
  )
}
