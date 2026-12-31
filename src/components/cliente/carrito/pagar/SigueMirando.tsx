'use client'

import { useEffect, useState } from 'react'
import { leerRecuerdos } from '@/components/cliente/descubrir/almacen'
import { Vitrina } from '@/components/cliente/descubrir/Vitrina'
import { sigueMirando } from '@/modules/descubrir/actions'
import type { ProductoDelInicio } from '@/modules/home/inicio-nuevo'

/** La vitrina que cierra «Pedido enviado» y, como «Para ti», la Cuenta. Si falla, la pantalla se queda sin ella. */
export function SigueMirando({ quien, comprados, titulo = 'Sigue mirando' }: { quien: string; comprados: readonly string[]; titulo?: string }) {
  const [productos, setProductos] = useState<readonly ProductoDelInicio[]>([])
  const sin = comprados.join(' ')
  useEffect(() => {
    let vigente = true
    sigueMirando(leerRecuerdos('vistos', quien), sin ? sin.split(' ') : [])
      .then((r) => vigente && setProductos(r))
      .catch(() => {})
    return () => {
      vigente = false
    }
  }, [quien, sin])
  return <Vitrina titulo={titulo} productos={productos} />
}
