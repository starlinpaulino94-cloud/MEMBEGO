'use client'

import Link from 'next/link'
import { useActivaALaVista } from '@/components/layout/useActivaALaVista'
import { PESTANAS, type Pestana } from '@/modules/catalog/producto-nuevo'

export function PestanasDeFicha({ ruta, activa }: { ruta: string; activa: Pestana }) {
  const tira = useActivaALaVista(activa)
  return (
    <nav ref={tira} className="emp-subs" aria-label="Secciones del producto">
      {PESTANAS.map(([clave, nombre]) => (
        <Link key={clave} href={clave ? `${ruta}?ver=${clave}` : ruta} prefetch={false} scroll={false} aria-current={clave === activa ? 'page' : undefined}>
          {nombre}
        </Link>
      ))}
    </nav>
  )
}
