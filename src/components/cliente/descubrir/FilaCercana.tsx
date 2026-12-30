import Link from 'next/link'
import { Foto } from '@/components/cliente/inicio/Modulo'
import type { SucursalCercana } from '@/modules/geo/cercanos/tipos'

/** Una fila de «Cerca de mí», la de la demo: foto, nombre, qué es, a cuánto está, su estado y «Cómo llegar». */
export function FilaCercana({ s, activa, miembro }: { s: SucursalCercana; activa: boolean; miembro: boolean }) {
  const datos = [
    s.cantidadOfertas > 0 ? `${s.cantidadOfertas} ${s.cantidadOfertas === 1 ? 'oferta' : 'ofertas'}` : null,
    miembro ? 'Eres miembro' : null,
  ].filter((t): t is string => t !== null)
  return (
    <li id={`cercano-${s.id}`} className="des-c cer-fila" data-activa={activa ? '' : undefined}>
      <Link href={s.urlDetalle} className="des-plan">
        <Foto src={s.portadaUrl ?? s.logoUrl} nombre={s.empresaNombre} sizes="3.125rem" className="des-mini" />
        <span className="des-x">
          <b>{s.empresaNombre}</b>
          <span className="ini-mut">{s.descripcion || (s.sector ?? s.ciudad ?? s.direccion ?? s.nombre)}</span>
        </span>
        {s.distanciaM === null ? null : <b className="cer-km">{Math.max(0.1, s.distanciaM / 1000).toFixed(1)} km</b>}
      </Link>
      <div className="des-entre-filas">
        <span className="cer-datos">
          {s.abierto === null ? null : s.abierto ? <b>Abierto</b> : 'Cerrado'}
          {s.abierto !== null && datos.length > 0 ? ' · ' : null}
          {datos.join(' · ')}
        </span>
        <a href={`https://www.google.com/maps/dir/?api=1&destination=${s.latitud},${s.longitud}`} target="_blank" rel="noopener noreferrer" className="ini-lnk">
          Cómo llegar<span className="sr-only"> a {s.empresaNombre} (se abre en otra pestaña)</span>
        </a>
      </div>
    </li>
  )
}
