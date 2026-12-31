'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { Check, ChevronRight, ChevronUp, Clock, List } from 'lucide-react'
import { toast } from 'sonner'
import { cambiarEleccion } from '@/components/checkout/eleccion'
import { Vacio } from '@/components/cliente/descubrir/ExplorarNuevo'
import { BotonVolver } from '@/components/cliente/descubrir/PiezasDeFicha'
import { Titulo } from '@/components/cliente/descubrir/Titulo'
import { Vitrina } from '@/components/cliente/descubrir/Vitrina'
import { useExcursionCart } from '@/components/excursiones/ExcursionCarritoContext'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { avisosDelCarrito, elegir, sePuedePedir, totales, unidades, type Fila } from '@/modules/checkout/carrito-nuevo'
import { cambiarOpcion, fijarCantidad, quitarVarios } from '@/modules/checkout/domain'
import { rutaDeEmpresa, rutaDePago } from '@/modules/comercio/rutas'
import { combinaConMiCarrito, guardarVarios } from '@/modules/descubrir/actions'
import type { ProductoDelInicio } from '@/modules/home/inicio-nuevo'
import { ExcursionesDelCarrito } from './ExcursionesDelCarrito'
import { FilaDelCarrito, type HojaDeFila } from './FilaDelCarrito'
import { HojaAdministrar, HojaCompartir, HojaDescuento, HojaMenu, HojaOpcion, HojaResumen, HojaTiendas } from './Hojas'
import { Casillero, dinero, dineros } from './piezas'
import { useCarritoAlDetalle } from './useCarritoAlDetalle'

type Abierta = { de: 'administrar' | 'compartir' | 'resumen' | 'tiendas' } | { de: HojaDeFila; varianteId: string }

/** EL CARRITO DE LA DEMO: se elige qué pedir ahora y lo demás se queda guardado aquí. */
export function CarritoNuevo() {
  const router = useRouter()
  const { listo, cambiar, eleccion, ids, filas, nombres, en, cargando, error, preguntar } = useCarritoAlDetalle()
  const excursiones = useExcursionCart().items.length
  const [vista, setVista] = useState<'todos' | 'elegido'>('todos')
  const [hoja, setHoja] = useState<Abierta | null>(null)
  const vitrina = useCombinan(listo && !cargando, filas)

  const marcada = (f: Fila) => sePuedePedir(f) && !eleccion.fuera.includes(f.varianteId)
  const elegidas = filas.filter(marcada)
  const cuantas = unidades(filas)
  const marcar = (fs: readonly Fila[], si: boolean) => cambiarEleccion((e) => elegir(e, fs.map((f) => f.varianteId), si))
  const sacar = (fs: readonly Fila[]) => cambiar((c) => quitarVarios(c, new Set(fs.map((f) => f.varianteId))))

  /** Guarda en la cuenta y solo saca del carrito lo que de verdad quedó guardado. */
  const guardar = async (fs: readonly Fila[]) => {
    const r = await guardarVarios(fs.flatMap((f) => (f.articulo ? [f.articulo.itemId] : []))).catch(() => ({ guardados: [] as string[], error: 'No se pudo guardar. Revisa tu conexión.' }))
    sacar(fs.filter((f) => f.articulo && r.guardados.includes(f.articulo.itemId)))
    if (r.error) return void toast.error(r.error)
    setHoja(null)
    toast.success('Está en Guardados, en tu cuenta')
  }

  if (!listo || (cargando && filas.length === 0)) {
    return (
      <div aria-busy>
        <Titulo texto="Carrito" />
        <p className="car-aviso" role="status">
          Cargando tu carrito…
        </p>
      </div>
    )
  }
  if (error && filas.length === 0) {
    return (
      <>
        <Titulo texto="Carrito" />
        <div className="ini-vacio">
          <p role="alert">{error}</p>
          <button type="button" className="ini-pill" onClick={() => void preguntar(ids)}>
            Intentar de nuevo
          </button>
        </div>
        <ExcursionesDelCarrito />
      </>
    )
  }
  if (filas.length === 0) {
    return (
      <>
        <Titulo texto={excursiones > 0 ? `Carrito (${excursiones})` : 'Carrito'} />
        {excursiones > 0 ? null : <Vacio texto="Tu carrito está vacío" href="/cliente/ofertas" accion="Ver ofertas" />}
        <ExcursionesDelCarrito />
        <Vitrina titulo={vitrina.titulo} productos={vitrina.productos} />
      </>
    )
  }

  const pedibles = filas.filter(sePuedePedir)
  const cuenta = totales(elegidas)
  const ahorro = cuenta.filter((t) => t.normal > t.paga)
  const avisos = avisosDelCarrito(filas, en)
  const tiendas = [...new Set(filas.map((f) => f.slug))]
  const deUna = hoja && 'varianteId' in hoja ? filas.find((f) => f.varianteId === hoja.varianteId) : undefined
  const cerrar = () => setHoja(null)

  const pedir = () => {
    const suyas = [...new Set(elegidas.map((f) => f.slug))]
    // Lo que ya no está disponible se queda en el carrito: si fuera al pago, lo detendría.
    marcar(filas.filter((f) => !sePuedePedir(f)), false)
    if (suyas.length === 1) router.push(rutaDePago(suyas[0]!))
    else setHoja({ de: 'tiendas' })
  }

  const fila = (f: Fila) => (
    <FilaDelCarrito
      key={f.varianteId}
      f={f}
      marcada={marcada(f)}
      precioAlEntrar={eleccion.precios[f.varianteId]}
      alMarcar={() => marcar([f], !marcada(f))}
      alCambiarCantidad={(n) => cambiar((c) => fijarCantidad(c, f.slug, f.varianteId, n))}
      abrir={(de) => setHoja({ de, varianteId: f.varianteId })}
    />
  )
  const fueras = filas.filter((f) => !marcada(f))
  const todas = pedibles.length > 0 && pedibles.every(marcada)

  return (
    <div data-oculta-barra className="car">
      <div className="des-tit car-tit">
        <BotonVolver respaldo="/cliente/inicio" className="des-ico" />
        <span className="car-todos">
          <Casillero marcado={todas} nombre="Elegir todos" alTocar={() => marcar(pedibles, !todas)} apagado={pedibles.length === 0} />
          <span aria-hidden>Todos</span>
        </span>
        <h1>Carrito ({cuantas + excursiones})</h1>
        <DropdownMenu>
          <DropdownMenuTrigger className="des-ico" aria-label="Más opciones">
            <List aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="car-lista-menu">
            <DropdownMenuItem onSelect={() => setHoja({ de: 'administrar' })}>Administrar carrito</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setHoja({ de: 'compartir' })} disabled={pedibles.length === 0}>
              Compartir carrito
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div className="des-chips car-vistas">
        <button type="button" className="car-vista" aria-pressed={vista === 'todos'} onClick={() => setVista('todos')}>
          Todos ({cuantas})
        </button>
        <button type="button" className="car-vista" aria-pressed={vista === 'elegido'} onClick={() => setVista('elegido')}>
          Seleccionado ({unidades(elegidas)})
        </button>
      </div>
      {error ? (
        <p className="car-aviso" role="alert">
          {error}{' '}
          <button type="button" className="ini-lnk" onClick={() => void preguntar(ids)}>
            Intentar de nuevo
          </button>
        </p>
      ) : null}

      {vista === 'todos' ? (
        tiendas.map((slug) => {
          const suyas = filas.filter((f) => f.slug === slug)
          const vivas = suyas.filter(sePuedePedir)
          const nombre = nombres.get(slug) ?? 'Negocio no disponible'
          const toda = vivas.length > 0 && vivas.every(marcada)
          return (
            <section key={slug} className="car-tienda" aria-label={nombre} data-testid={`carrito-${slug}`}>
              <div className="car-tienda-cabeza">
                <Casillero marcado={toda} nombre={`Elegir todo de ${nombre}`} alTocar={() => marcar(vivas, !toda)} apagado={vivas.length === 0} />
                {nombres.get(slug) ? (
                  <Link href={rutaDeEmpresa('app', slug)}>
                    <b>{nombre}</b>
                    <ChevronRight aria-hidden />
                  </Link>
                ) : (
                  <b>{nombre}</b>
                )}
              </div>
              <ul>{suyas.map(fila)}</ul>
            </section>
          )
        })
      ) : (
        <>
          <section className="car-tienda" aria-label="Seleccionado">
            {elegidas.length > 0 ? <ul>{elegidas.map(fila)}</ul> : <p className="car-aviso">Toca el círculo de lo que quieres pedir.</p>}
          </section>
          {fueras.length > 0 ? (
            <>
              <h2 className="car-separa">
                <span>Sin seleccionar</span>
              </h2>
              <section className="car-tienda" aria-label="Sin seleccionar">
                <ul>{fueras.map(fila)}</ul>
              </section>
            </>
          ) : null}
        </>
      )}

      <ExcursionesDelCarrito />
      {avisos.length > 0 ? (
        <section className="car-acaba" aria-labelledby="car-acaba">
          <h2 id="car-acaba">
            <Clock aria-hidden /> Antes de que se acabe
          </h2>
          <ul>
            {avisos.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </section>
      ) : null}
      <Vitrina titulo={vitrina.titulo} productos={vitrina.productos} />

      <div className="car-barra">
        <button type="button" className="car-total" onClick={() => setHoja({ de: 'resumen' })} aria-label={`Total ${dineros(cuenta, 'paga')}, ver detalle`}>
          {ahorro.length > 0 ? <s className="car-antes">{dineros(cuenta, 'normal')}</s> : null}
          <span>
            <b className="ini-pr" data-testid="carrito-total">
              {dineros(cuenta, 'paga')}
            </b>
            <ChevronUp aria-hidden />
          </span>
        </button>
        <div className="car-ir">
          {ahorro.length > 0 ? (
            <span className="car-ahorro">
              <Check aria-hidden /> Ahorras {ahorro.map((t) => dinero(t.normal - t.paga, t.moneda)).join(' + ')}
            </span>
          ) : null}
          <button type="button" className="des-cta" disabled={elegidas.length === 0} onClick={pedir}>
            {elegidas.length > 0 ? `Hacer pedido (${unidades(elegidas)})` : 'Elige qué pedir'}
          </button>
        </div>
      </div>

      {hoja?.de === 'administrar' ? (
        <HojaAdministrar
          filas={filas}
          cerrar={cerrar}
          alGuardar={guardar}
          alEliminar={(fs) => {
            sacar(fs)
            cerrar()
            toast.success(fs.length === 1 ? 'Quitamos 1 producto' : `Quitamos ${fs.length} productos`)
          }}
        />
      ) : null}
      {hoja?.de === 'compartir' ? <HojaCompartir filas={filas} elegidas={elegidas.map((f) => f.varianteId)} cerrar={cerrar} /> : null}
      {hoja?.de === 'resumen' ? <HojaResumen totales={cuenta} cerrar={cerrar} /> : null}
      {hoja?.de === 'tiendas' ? (
        <HojaTiendas
          cerrar={cerrar}
          tiendas={[...new Set(elegidas.map((f) => f.slug))].map((slug) => ({ slug, nombre: nombres.get(slug) ?? slug, total: dineros(totales(elegidas.filter((f) => f.slug === slug)), 'paga') }))}
        />
      ) : null}
      {deUna && hoja?.de === 'menu' ? (
        <HojaMenu
          f={deUna}
          cerrar={cerrar}
          alGuardar={() => guardar([deUna])}
          alQuitar={() => {
            sacar([deUna])
            cerrar()
            toast.success('Quitado del carrito')
          }}
        />
      ) : null}
      {deUna?.articulo && hoja?.de === 'descuento' ? <HojaDescuento f={deUna} cerrar={cerrar} /> : null}
      {deUna?.articulo && hoja?.de === 'opcion' ? (
        <HojaOpcion
          f={deUna}
          cerrar={cerrar}
          alElegir={async (nueva) => {
            // Primero se sabe cuánto vale la nueva opción; así la fila cambia de una vez, sin desaparecer.
            if (nueva !== deUna.varianteId && !(await preguntar([...new Set([...ids, nueva])]))) return void toast.error('No se pudo cambiar la opción. Intenta de nuevo.')
            if (marcada(deUna)) cambiarEleccion((e) => elegir(e, [nueva], true))
            else if (!ids.includes(nueva)) cambiarEleccion((e) => elegir(e, [nueva], false))
            cambiar((c) => cambiarOpcion(c, deUna.slug, deUna.varianteId, nueva))
            cerrar()
          }}
        />
      ) : null}
    </div>
  )
}

const NADA = { titulo: '', productos: [] as ProductoDelInicio[] }

/** «Combina con tu carrito»: se vuelve a pedir solo cuando cambia QUÉ hay en el carrito. Si falla, la pantalla sigue sin ella. */
function useCombinan(sePuede: boolean, filas: readonly Fila[]) {
  const [r, setR] = useState(NADA)
  const clave = sePuede ? [...new Set(filas.flatMap((f) => (f.articulo ? [f.articulo.itemId] : [])))].sort().join(' ') : null
  useEffect(() => {
    if (clave === null) return
    let vigente = true
    combinaConMiCarrito(clave ? clave.split(' ') : [])
      .then((v) => vigente && setR(v))
      .catch(() => {})
    return () => {
      vigente = false
    }
  }, [clave])
  return r
}
