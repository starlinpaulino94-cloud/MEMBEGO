'use client'

import { useEffect } from 'react'
import { alFrente, MAX_VISTOS } from '@/modules/descubrir/reglas'
import { guardarRecuerdos, leerRecuerdos } from './almacen'

/** Anota en el teléfono que esta persona abrió este producto. No pinta nada. */
export function RegistrarVisto({ id, quien }: { id: string; quien: string }) {
  useEffect(() => {
    guardarRecuerdos('vistos', quien, alFrente(leerRecuerdos('vistos', quien), id, MAX_VISTOS))
  }, [id, quien])
  return null
}
