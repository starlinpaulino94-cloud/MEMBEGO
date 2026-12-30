'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, Search, Trash2, X } from 'lucide-react'
import { Foto } from '@/components/cliente/inicio/Modulo'
import { Avatar } from '@/components/cliente/inicio-nuevo/TarjetaPortada'
import { TarjetaProducto } from '@/components/cliente/inicio-nuevo/Tarjeta'
import { BotonVoz } from '@/components/layout/BotonVoz'
import { productosVistos } from '@/modules/descubrir/actions'
import type { Vocabulario } from '@/modules/descubrir/datos'
import { alFrente, fotoDeBusqueda, MAX_RECIENTES, normalizar, partesDeSugerencia, sugerencias } from '@/modules/descubrir/reglas'
import type { ProductoDelInicio } from '@/modules/home/inicio-nuevo'
import { guardarRecuerdos, leerRecuerdos, useRecuerdos } from './almacen'

const CAMPO = 'buscar-membego'
const aResultados = (q: string) => `/cliente/buscar?q=${encodeURIComponent(q)}`

/** Los productos abiertos, pedidos de nuevo al servidor: precio de hoy y solo lo que sigue publicado. */
function useVistos(quien: string): ProductoDelInicio[] | null {
  const ids = useRecuerdos('vistos', quien)
  const [vistos, setVistos] = useState<ProductoDelInicio[] | null>(null)
  const pedido = ids.join(',')
  useEffect(() => {
    let vigente = true
    const lista = pedido ? pedido.split(',') : []
    const respuesta = lista.length > 0 ? productosVistos(lista) : Promise.resolve<ProductoDelInicio[]>([])
    respuesta.then((p) => vigente && setVistos(p)).catch(() => vigente && setVistos([]))
    return () => {
      vigente = false
    }
  }, [pedido])
  return vistos
}

/**
 * BUSCAR, igual a la demo: al entrar, lo reciente y el historial; mientras se escribe, sugerencias con nombres reales; y al enviar,
 * los resultados que arma el servidor (`children`). La demo trae además «Popular ahora»: no hay con qué saberlo y no se muestra.
 */
export function BuscadorNuevo({
  q,
  ver,
  quien,
  vocabulario,
  children,
}: {
  q: string
  ver: 'vistos' | null
  quien: string
  vocabulario: Vocabulario
  children?: ReactNode
}) {
  const router = useRouter()
  const campo = useRef<HTMLInputElement>(null)
  const [texto, setTexto] = useState(q)
  const [editando, setEditando] = useState(!q)
  const recientes = useRecuerdos('busquedas', quien)
  const vistos = useVistos(quien)

  // Lo que llega por el buscador del encabezado o por un enlace también cuenta como búsqueda reciente.
  useEffect(() => {
    if (q) guardarRecuerdos('busquedas', quien, alFrente(leerRecuerdos('busquedas', quien), q, MAX_RECIENTES))
  }, [q, quien])

  const buscar = (termino: string) => {
    const t = termino.trim()
    if (!t) return
    setTexto(t)
    setEditando(false)
    campo.current?.blur()
    guardarRecuerdos('busquedas', quien, alFrente(leerRecuerdos('busquedas', quien), t, MAX_RECIENTES))
    router.push(aResultados(t))
  }
  const enviar = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    // Del formulario y no del estado: el micrófono escribe en el campo sin pasar por React.
    buscar(String(new FormData(e.currentTarget).get('q') ?? ''))
  }
  const volver = () => {
    if (editando && q) {
      setTexto(q)
      setEditando(false)
    } else if (window.history.length > 1) router.back()
    else router.push('/cliente/inicio')
  }

  if (ver === 'vistos') {
    return (
      <div className="ini des" data-sin-encabezado="buscar">
        <div className="des-tit">
          <button type="button" className="des-ico" onClick={volver} aria-label="Volver">
            <ChevronLeft aria-hidden />
          </button>
          <h1>Lo que viste</h1>
          {vistos && vistos.length > 0 ? (
            <button type="button" className="des-ico" onClick={() => guardarRecuerdos('vistos', quien, [])} aria-label="Borrar historial">
              <Trash2 aria-hidden />
            </button>
          ) : null}
        </div>
        {vistos === null ? null : vistos.length > 0 ? (
          <div className="ini-mas">
            {vistos.map((p) => (
              <TarjetaProducto key={p.id} p={p} />
            ))}
          </div>
        ) : (
          <div className="ini-vacio">
            <h2 className="des-sec">Aún no has visto productos</h2>
            <Link href="/cliente/inicio" className="ini-pill">
              Ver inicio
            </Link>
          </div>
        )}
      </div>
    )
  }

  const escribiendo = editando && normalizar(texto) !== ''
  const enResultados = !editando && q !== ''
  const frases = escribiendo
    ? sugerencias(texto, [...recientes, ...vocabulario.productos.map((p) => p.nombre), ...vocabulario.categorias])
    : []
  const negocios = escribiendo
    ? vocabulario.negocios.filter((n) => ` ${normalizar(n.nombre)}`.includes(` ${normalizar(texto)}`)).slice(0, 2)
    : []

  return (
    <div className="ini des" data-sin-encabezado="buscar" data-oculta-barra={enResultados ? undefined : ''}>
      <h1 className="sr-only">{enResultados ? `Resultados para «${q}»` : 'Buscar en MembeGo'}</h1>
      <div className="des-tit">
        <button type="button" className="des-ico" onClick={volver} aria-label="Volver">
          <ChevronLeft aria-hidden />
        </button>
        <form className="des-bq" role="search" onSubmit={enviar} action="/cliente/buscar">
          <label htmlFor={CAMPO} className="sr-only">
            Buscar productos o negocios
          </label>
          <input
            ref={campo}
            id={CAMPO}
            name="q"
            type="search"
            enterKeyHint="search"
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            autoFocus={!q}
            // Como en la demo, un ejemplo de qué pedir: el nombre de un producto que existe hoy.
            placeholder={vocabulario.productos[0]?.nombre.split(',')[0].toLowerCase() ?? 'Buscar productos o negocios'}
            value={texto}
            onFocus={() => setEditando(true)}
            onChange={(e) => {
              setTexto(e.target.value)
              setEditando(true)
            }}
          />
          {editando && texto ? (
            <button
              type="button"
              className="des-bx"
              aria-label="Borrar lo escrito"
              onClick={() => {
                setTexto('')
                campo.current?.focus()
              }}
            >
              <X aria-hidden />
            </button>
          ) : (
            <BotonVoz inputId={CAMPO} className="des-voz size-10 text-(--ini-tinta)" />
          )}
          <button type="submit" className="des-bir" aria-label="Buscar">
            <Search aria-hidden />
          </button>
        </form>
      </div>

      {escribiendo ? (
        <ul className="des-bsl" aria-label="Sugerencias">
          {frases.map((frase) => (
            <li key={frase}>
              <button type="button" onClick={() => buscar(frase)}>
                <Search aria-hidden />
                <span>
                  {partesDeSugerencia(frase, texto).map((p, i) => (p.negrita ? <b key={i}>{p.texto}</b> : <span key={i}>{p.texto}</span>))}
                </span>
              </button>
            </li>
          ))}
          {negocios.map((n) => (
            <li key={n.href}>
              <Link href={n.href}>
                <Avatar nombre={n.nombre} logo={n.logo} />
                <span>
                  {n.nombre}
                  <span className="ini-mut">{n.ciudad ? `Negocio en ${n.ciudad}` : 'Negocio'}</span>
                </span>
              </Link>
            </li>
          ))}
          {frases.length === 0 && negocios.length === 0 ? (
            <li>
              <button type="button" onClick={() => buscar(texto)}>
                <Search aria-hidden />
                <span>
                  Buscar <b>{texto.trim()}</b>
                </span>
              </button>
            </li>
          ) : null}
        </ul>
      ) : enResultados ? (
        children
      ) : (
        <>
          {recientes.length > 0 ? (
            <section className="des-bs" aria-labelledby="des-recientes">
              <div className="des-bs-cabeza">
                <h2 id="des-recientes">Búsquedas recientes</h2>
                <button type="button" className="des-ico" onClick={() => guardarRecuerdos('busquedas', quien, [])} aria-label="Borrar búsquedas recientes">
                  <Trash2 aria-hidden />
                </button>
              </div>
              <ul className="ini-rail">
                {recientes.map((t) => {
                  const foto = fotoDeBusqueda(t, vocabulario.productos)
                  return (
                    <li key={t}>
                      <button type="button" className="des-bt" onClick={() => buscar(t)}>
                        {foto ? (
                          <Foto src={foto} nombre={t} sizes="4.25rem" className="des-bt-foto" />
                        ) : (
                          <span className="des-bt-foto des-sin-foto">
                            <Search aria-hidden />
                          </span>
                        )}
                        <span>{t}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </section>
          ) : null}
          {vistos && vistos.length > 0 ? (
            <section className="des-bs" aria-labelledby="des-vistos">
              <Link href="/cliente/buscar?ver=vistos" className="des-bs-cabeza">
                <h2 id="des-vistos">Historial de navegación</h2>
                <ChevronRight className="size-4" aria-hidden />
              </Link>
              <ul className="ini-rail">
                {vistos.slice(0, 10).map((p) => (
                  <li key={p.id}>
                    <Link href={p.href} className="des-bv" aria-label={p.precio ? `${p.nombre}, ${p.precio}` : p.nombre}>
                      <span className="des-bv-foto">
                        {p.imagen ? <Image src={p.imagen} alt="" fill sizes="6rem" /> : null}
                      </span>
                      {p.precio ? <span className="ini-pt">{p.precio}</span> : null}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      )}
    </div>
  )
}
