'use client'

import { useState } from 'react'
import { AreaDeImpresion, type Papel } from '@/components/impresion/AreaDeImpresion'
import { Button } from '@/components/ui/button'
import { Tamano } from './Tamano'

/** Un papel sencillo: el nombre del negocio y sus líneas. Sale por el mismo canal que los tickets, en una sola hoja. */
export function ImprimirFilas({ negocio, filas }: { negocio: string; filas: readonly (readonly [string, string])[] }) {
  const [papel, setPapel] = useState<Papel>(80)
  const [solicitud, setSolicitud] = useState(0)
  const [imprimiendo, setImprimiendo] = useState(false)
  return (
    <>
      <div className="emp-k emp-form">
        <h2>Tamaño</h2>
        <Tamano papel={papel} alElegir={setPapel} />
      </div>
      <Button
        className="emp-cta"
        disabled={imprimiendo}
        onClick={() => {
          setImprimiendo(true)
          setSolicitud((n) => n + 1)
        }}
      >
        Imprimir
      </Button>
      <AreaDeImpresion papel={papel} solicitud={solicitud} onImpreso={() => setImprimiendo(false)}>
        <div style={{ color: '#000', fontFamily: 'sans-serif', fontSize: papel === 58 ? '10px' : papel === 80 ? '12px' : '14px', lineHeight: 1.5 }}>
          <p style={{ margin: '0 0 6px', fontWeight: 700, fontSize: '1.2em' }}>{negocio}</p>
          {filas.map(([nombre, valor], i) => (
            <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              <span>{nombre}</span>
              <b style={{ textAlign: 'right' }}>{valor}</b>
            </div>
          ))}
        </div>
      </AreaDeImpresion>
    </>
  )
}
