import Link from 'next/link'
import { MapPin, Navigation, Star } from 'lucide-react'
import { Foto } from '@/components/cliente/inicio/Modulo'
import { formatearDistancia } from '@/modules/geo/cercanos/distancia'
import type { SucursalCercana } from '@/modules/geo/cercanos/tipos'

/**
 * Una fila de «Cerca de mí», como la de la demo: foto, nombre, qué es y a cuántos kilómetros. Debajo, lo que la app sabe y la
 * demo no dibuja (abierto, ofertas, si ya eres cliente) y las dos acciones de siempre.
 */
export function FilaCercana({ s, activa, onAbrir }: { s: SucursalCercana; activa: boolean; onAbrir: (s: SucursalCercana) => void }) {
  const datos = [
    s.abierto === true ? 'Abierto' : s.abierto === false ? 'Cerrado' : null,
    s.cantidadOfertas > 0 ? `${s.cantidadOfertas} ${s.cantidadOfertas === 1 ? 'oferta' : 'ofertas'}` : null,
    s.esCliente ? 'Ya eres cliente' : null,
    s.esFavorita ? 'Favorita' : null,
  ].filter((t): t is string => !!t)
  const destino = `https://www.google.com/maps/dir/?api=1&destination=${s.latitud},${s.longitud}`

  return (
    <li id={`cercano-${s.id}`} className="des-c cer-fila" data-activa={activa ? '' : undefined}>
      <Link href={s.urlDetalle} className="des-plan">
        <Foto src={s.portadaUrl ?? s.logoUrl} nombre={s.empresaNombre} sizes="3.5rem" className="des-mini" />
        <span className="des-x">
          <b>{s.empresaNombre}</b>
          <span className="ini-mut">{s.descripcion || (s.sector ?? s.ciudad ?? s.direccion ?? s.nombre)}</span>
          {s.promedioRating !== null ? (
            <span className="cer-nota">
              <Star aria-hidden />
              <span className="sr-only">Calificación </span>
              {s.promedioRating.toFixed(1)}
            </span>
          ) : null}
        </span>
        <b className="cer-km">{formatearDistancia(s.distanciaM)}</b>
      </Link>
      {datos.length > 0 ? (
        <p className="cer-datos">
          {datos.map((d) => (
            <span key={d}>{d}</span>
          ))}
        </p>
      ) : null}
      {s.ofertaDestacada ? <p className="cer-oferta">{s.ofertaDestacada}</p> : null}
      <div className="cer-acciones">
        <button type="button" data-mapa onClick={() => onAbrir(s)} aria-label={`Centrar ${s.empresaNombre} en el mapa`}>
          <MapPin aria-hidden /> Ver en el mapa
        </button>
        <a href={destino} target="_blank" rel="noopener noreferrer">
          <Navigation aria-hidden /> Cómo llegar
          <span className="sr-only"> a {s.empresaNombre} (se abre en otra pestaña)</span>
        </a>
      </div>
    </li>
  )
}
