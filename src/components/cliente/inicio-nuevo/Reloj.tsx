'use client'

import { useEffect, useState } from 'react'
import { partesDelReloj } from '@/modules/home/inicio-nuevo'

/** El reloj de Relámpago: horas, minutos y segundos hasta la fecha real de la primera oferta que vence. */
export function Reloj({ hasta, ahora }: { hasta: string; ahora: string }) {
  // Arranca con la hora del servidor para que lo primero que se pinta coincida.
  const [momento, setMomento] = useState(() => new Date(ahora).getTime())
  useEffect(() => {
    const t = setInterval(() => setMomento(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  return (
    <div className="ini-reloj" role="timer" aria-label="Tiempo que queda para la primera oferta">
      {partesDelReloj(hasta, momento).map((p, i) => (
        <b key={i}>{p}</b>
      ))}
    </div>
  )
}
