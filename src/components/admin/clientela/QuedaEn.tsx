'use client'

import { useEffect, useRef, useState } from 'react'

/** «Queda en»: lo que tendrá al aplicar lo que está escrito en el formulario de esta pantalla. Decide el servidor; esto lo adelanta. */
export function QuedaEn({ tiene }: { tiene: number }) {
  const fila = useRef<HTMLDivElement>(null)
  const [queda, setQueda] = useState<number | null>(tiene + 1)
  useEffect(() => {
    const form = fila.current?.closest('.emp-pantalla')?.querySelector('form')
    if (!form) return
    const calcular = () => {
      const datos = new FormData(form)
      const n = Number(datos.get('cantidad'))
      const r = datos.get('que') === 'restar' ? tiene - n : tiene + n
      setQueda(Number.isInteger(n) && n > 0 && r >= 0 ? r : null)
    }
    calcular()
    form.addEventListener('input', calcular)
    return () => form.removeEventListener('input', calcular)
  }, [tiene])
  return (
    <div ref={fila} className="emp-dato" aria-live="polite">
      <dt>Queda en</dt>
      <dd>{queda ?? '—'}</dd>
    </div>
  )
}
