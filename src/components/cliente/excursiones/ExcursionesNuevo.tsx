'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Search } from 'lucide-react'
import { Vacio } from '@/components/cliente/descubrir/ExplorarNuevo'
import { Titulo } from '@/components/cliente/descubrir/Titulo'
import { FotoProducto } from '@/components/cliente/inicio-nuevo/FotoProducto'
import { ESTA_SEMANA, filtrarExcursiones, TODAS, type ExcursionDeLista } from '@/modules/excursiones/pantalla-nueva'

/** «Excursiones» de la demo: se filtra mientras se escribe, sin volver a cargar. Sirve también para las de un solo negocio. */
export function ExcursionesNuevo({ lista, titulo = 'Excursiones', volver, texto = '', filtro = TODAS }: { lista: readonly ExcursionDeLista[]; titulo?: string; volver: string; texto?: string; filtro?: string }) {
  const [q, setQ] = useState(texto)
  const categorias = [...new Set(lista.flatMap((e) => (e.categoria ? [e.categoria] : [])))].sort((a, b) => a.localeCompare(b, 'es'))
  const [elegido, setElegido] = useState(categorias.find((c) => c.toLowerCase() === filtro.toLowerCase()) ?? TODAS)
  const visibles = filtrarExcursiones(lista, q, elegido)
  return (
    <div className="ini des exc-lista" data-sin-encabezado="excursiones">
      <Titulo texto={titulo} volver={volver} />
      <div className="des-pad">
        <label className="des-busca exc-busca">
          <Search aria-hidden />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar excursión" placeholder="¿A dónde quieres ir?" autoComplete="off" />
        </label>
        {lista.length > 0 ? (
          <div className="des-chips" role="group" aria-label="Filtrar excursiones">
            {[TODAS, ...categorias, ESTA_SEMANA].map((c) => (
              <button key={c} type="button" className="des-chip" aria-pressed={c === elegido} onClick={() => setElegido(c)}>
                {c}
              </button>
            ))}
          </div>
        ) : null}
        {visibles.length > 0 ? (
          <ul className="exc-tarjetas" aria-label={titulo}>
            {visibles.map((e, i) => (
              <li key={e.id}>
                <Link href={e.href} className="des-edi" data-sin-foto={e.foto ? undefined : ''} data-testid="excursion-de-la-lista">
                  {e.foto ? <FotoProducto src={e.foto} nombre={e.nombre} alt="" sizes="(min-width: 64rem) 30rem, 100vw" className="des-edi-foto" priority={i === 0} /> : null}
                  <h2>{e.nombre}</h2>
                  <span>{e.frase}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <Vacio texto={lista.length === 0 ? 'No hay excursiones por ahora' : q ? 'No hay excursiones con ese nombre' : 'No hay excursiones así por ahora'} />
        )}
        <Link href="/cliente/mis-excursiones" className="des-cta des-claro">
          Mis boletos
        </Link>
      </div>
    </div>
  )
}
