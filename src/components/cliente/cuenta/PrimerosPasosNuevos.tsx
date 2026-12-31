import Link from 'next/link'
import { Check } from 'lucide-react'
import type { PasoDeLaGuia } from '@/modules/cliente/cuenta-nucleo'
import { Pantalla } from './piezas'

export function PrimerosPasosNuevos({ pasos }: { pasos: readonly PasoDeLaGuia[] }) {
  const hechos = pasos.filter((p) => p.hecho).length
  return (
    <Pantalla clave="primeros-pasos" titulo="Primeros pasos" volver="/cliente/menu/opciones">
      <p>Con esto le sacas más a Membego.</p>
      <div className="ped-barras" aria-hidden>
        {pasos.map((p, i) => (
          <i key={p.titulo} data-hecho={i < hechos ? '' : undefined} />
        ))}
      </div>
      <ol className="des-lista-c">
        {pasos.map((p) => (
          <li key={p.titulo}>
            <Link href={p.href} className="des-c des-plan">
              <Check className="cue-paso" data-hecho={p.hecho ? '' : undefined} aria-hidden />
              <b className="des-x">{p.titulo}</b>
              <span className="ini-mut">{p.hecho ? 'Listo' : 'Hacer'}</span>
            </Link>
          </li>
        ))}
      </ol>
      <Link href="/cliente/inicio" className="des-cta des-claro">
        Dejar para después
      </Link>
    </Pantalla>
  )
}
