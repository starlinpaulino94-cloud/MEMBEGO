'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Banknote, ChevronDown, Landmark, MapPin } from 'lucide-react'
import { Vacio } from '@/components/cliente/descubrir/ExplorarNuevo'
import { BotonVolver } from '@/components/cliente/descubrir/PiezasDeFicha'
import { hacerCheckout } from '@/modules/checkout/actions'
import { formasDePago, juntarNombres, montoDelPedido, porTienda, sePuedePedir, totales, unidades, type Fila } from '@/modules/checkout/carrito-nuevo'
import { fijarCantidad, quitarVarios, type MetodoCheckout } from '@/modules/checkout/domain'
import { RUTA_CARRITO, RUTA_PAGO, rutaDeLogin, rutaDePago, rutaDePedidoEnviado } from '@/modules/comercio/rutas'
import { HojaResumen } from '../Hojas'
import { Ahorro, CambioDePrecio, Cantidad, FotoDelCarrito, Precio, TotalElegido } from '../piezas'
import { useCarritoAlDetalle } from '../useCarritoAlDetalle'
import { usePreparar } from './usePreparar'

function nuevaClave(): string {
  const c = globalThis.crypto
  if (c && typeof c.randomUUID === 'function') return c.randomUUID()
  return `k-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`
}

const FORMAS: Record<MetodoCheckout, { icono: ReactNode; nombre: string; detalle: string; alPie: string }> = {
  TRANSFERENCIA: { icono: <Landmark aria-hidden />, nombre: 'Transferencia', detalle: 'Te damos la cuenta del negocio', alPie: 'Con transferencia' },
  AL_RECOGER: { icono: <Banknote aria-hidden />, nombre: 'Efectivo', detalle: 'Pagas en la tienda', alPie: 'Pagas en la tienda' },
}

interface NoSalio {
  readonly slug: string
  readonly nombre: string
  readonly error: string
  /** Falta registrar el vehículo en este negocio. */
  readonly vehiculoEn: string | null
}

interface Props {
  /** Solo lo de este negocio; sin él, todo lo elegido en el carrito. */
  tienda?: string
  /** Lo que ya se eligió en la ficha de un servicio. */
  sucursalInicial?: string
  notaInicial?: string
}

/**
 * PAGAR, como en la demo: todo lo elegido de una vez y un pedido por tienda. No cobra: cada tienda acepta su pedido y se le paga al recoger o
 * por transferencia. Si una tienda no puede, lo de las demás sigue su camino y lo de esa se queda en el carrito, con el motivo.
 */
export function PagarNuevo({ tienda, sucursalInicial, notaInicial = '' }: Props) {
  const router = useRouter()
  const { listo, cambiar, eleccion, ids, filas, cargando, error, preguntar } = useCarritoAlDetalle()
  const [sucursales, setSucursales] = useState<Readonly<Record<string, string>>>(tienda && sucursalInicial ? { [tienda]: sucursalInicial } : {})
  const [metodo, setMetodo] = useState<MetodoCheckout>('AL_RECOGER')
  const [nota, setNota] = useState(notaInicial)
  const [resumen, setResumen] = useState(false)
  const [version, setVersion] = useState(0)
  // Lo que se está enviando: mientras tanto no se mueve de la pantalla, aunque ya vaya saliendo del carrito.
  const [enviando, setEnviando] = useState<readonly Fila[] | null>(null)
  const [enviados, setEnviados] = useState<readonly string[]>([])
  const [noSalieron, setNoSalieron] = useState<readonly NoSalio[]>([])
  const ocupado = useRef(false)
  const claves = useRef(new Map<string, { llave: string; valor: string }>())
  const aviso = useRef<HTMLDivElement>(null)

  const elegidas = enviando ?? filas.filter((f) => sePuedePedir(f) && !eleccion.fuera.includes(f.varianteId) && (!tienda || f.slug === tienda))
  const grupos = porTienda(elegidas).map((g) => ({ ...g, lineas: g.filas.map((f) => ({ varianteId: f.varianteId, cantidad: f.cantidad })) }))
  const p = usePreparar(
    grupos.map((g) => ({ slug: g.slug, lineas: g.lineas, sucursalId: sucursales[g.slug] ?? null })),
    version
  )

  useEffect(() => {
    if (noSalieron.length > 0) aviso.current?.scrollIntoView({ block: 'center' })
  }, [noSalieron])

  const aqui = tienda ? rutaDePago(tienda) : RUTA_PAGO
  const titulo = (
    <div className="des-tit car-tit pag-tit">
      <BotonVolver respaldo={RUTA_CARRITO} className="des-ico" />
      <h1>Pagar{elegidas.length > 0 ? ` (${unidades(elegidas)})` : ''}</h1>
    </div>
  )
  const fallo = error ?? (p.tiendas.length === 0 ? p.error : null)
  if (fallo) {
    return (
      <>
        {titulo}
        <div className="ini-vacio">
          <p role="alert">{fallo}</p>
          <button type="button" className="ini-pill" onClick={() => (error ? void preguntar(ids) : setVersion((v) => v + 1))}>
            Intentar de nuevo
          </button>
        </div>
      </>
    )
  }
  if (listo && !cargando && elegidas.length === 0) {
    return (
      <>
        {titulo}
        {filas.length > 0 ? <Vacio texto="Elige primero qué quieres pedir" href={RUTA_CARRITO} accion="Ir al carrito" /> : <Vacio texto="No hay nada que pagar" href="/cliente/inicio" accion="Ir al inicio" />}
      </>
    )
  }
  if (!listo || cargando || p.cargando) {
    return (
      <div aria-busy>
        {titulo}
        <p className="car-aviso" role="status">
          Cargando tu pedido…
        </p>
      </div>
    )
  }

  const tiendas = grupos.flatMap((g) => p.tiendas.find((t) => t.slug === g.slug) ?? [])
  const datos = new Map(tiendas.map((t) => [t.slug, t]))
  const nombreDe = (slug: string) => datos.get(slug)?.nombre ?? slug
  const { metodos, sinTransferencia } = formasDePago(tiendas)
  const elegido = metodos.includes(metodo) ? metodo : 'AL_RECOGER'
  const cuenta = totales(elegidas)
  const plazos = elegidas.flatMap((f) => (f.articulo?.oferta ? [f.articulo.oferta.dias] : []))
  const plazo = plazos.length > 0 ? Math.min(...plazos) : null
  const conProblema = grupos.some((g) => !datos.has(g.slug) || g.filas.some((f) => datos.get(g.slug)!.problemas[f.varianteId]))
  const puede = p.alDia && !conProblema && enviando === null

  async function finalizar() {
    if (ocupado.current || !puede) return
    ocupado.current = true
    setEnviando(elegidas)
    setNoSalieron([])
    const hechos = [...enviados]
    const malos: NoSalio[] = []
    let precioCambio = false
    for (const g of grupos) {
      // Un envío = una clave: tocar dos veces, o repetir porque se cortó la red, no crea otro pedido.
      const llave = JSON.stringify(g.lineas)
      if (claves.current.get(g.slug)?.llave !== llave) claves.current.set(g.slug, { llave, valor: nuevaClave() })
      const r = await hacerCheckout({
        lineas: g.lineas,
        sucursalId: datos.get(g.slug)!.sucursalId,
        metodo: elegido,
        notas: nota.trim() || undefined,
        origen: 'navegacion',
        clave: claves.current.get(g.slug)!.valor,
        montoVisto: montoDelPedido(g.filas),
      }).catch(() => null)
      if (r?.ok) {
        hechos.push(r.pedidoId)
        claves.current.delete(g.slug)
        cambiar((c) => quitarVarios(c, new Set(g.lineas.map((l) => l.varianteId))))
        continue
      }
      if (r?.sinSesion) {
        router.push(rutaDeLogin(aqui))
        return
      }
      precioCambio ||= r?.precioCambio === true
      malos.push({
        slug: g.slug,
        nombre: nombreDe(g.slug),
        error: r?.error ?? 'No pudimos confirmar tu pedido. Vuelve a tocar «Finalizar compra»: si ya había salido, no se repite.',
        vehiculoEn: r?.requiereVehiculo && r.empresaId ? r.empresaId : null,
      })
    }
    if (malos.length === 0) {
      // En el lugar de esta pantalla: volver atrás lleva al carrito, no a pagar algo que ya se pidió.
      router.replace(rutaDePedidoEnviado(hechos))
      return
    }
    const soloVehiculo = malos.length === 1 && hechos.length === 0 ? malos[0]!.vehiculoEn : null
    if (soloVehiculo) {
      router.push(rutaDelVehiculo(soloVehiculo, aqui))
      return
    }
    setEnviados(hechos)
    setNoSalieron(malos)
    setEnviando(null)
    ocupado.current = false
    // Se vuelve a leer todo: lo que falló pudo cambiar de precio o de existencias.
    if (precioCambio) void preguntar(ids)
    setVersion((v) => v + 1)
  }

  return (
    <div data-oculta-barra className="car pag">
      {titulo}
      <p className="pag-banda">Puedes cancelar antes de que la tienda acepte</p>

      {noSalieron.length > 0 ? (
        <div ref={aviso} className="pag-fallo" role="alert">
          <b>{enviados.length > 0 ? 'Una parte de tu compra no salió' : 'Tu compra no salió'}</b>
          <ul>
            {noSalieron.map((x) => (
              <li key={x.slug}>
                <b>{x.nombre}:</b> {x.error}{' '}
                {x.vehiculoEn ? (
                  <Link className="ini-lnk" href={rutaDelVehiculo(x.vehiculoEn, aqui)}>
                    Registrar mi vehículo
                  </Link>
                ) : null}
              </li>
            ))}
          </ul>
          <p>Sigue en tu carrito. No se te cobró nada.</p>
          {enviados.length > 0 ? (
            <Link className="ini-lnk" href={rutaDePedidoEnviado(enviados)}>
              Ver lo que sí se envió
            </Link>
          ) : null}
        </div>
      ) : null}

      <section className="pag-seccion" aria-label="Dónde lo recoges">
        <div className="pag-donde">
          <MapPin aria-hidden />
          <span>
            <b>Recoges en {juntarNombres(grupos.map((g) => nombreDe(g.slug)))}</b>
            <span className="ini-mut">Te avisamos cuando esté listo.{tiendas.length === 1 && tiendas[0]!.horario ? ` ${tiendas[0]!.horario}` : ''}</span>
          </span>
        </div>
        {tiendas
          .filter((t) => t.sucursales.length > 1)
          .map((t) => (
            <label key={t.slug} className="pag-campo">
              {grupos.length > 1 ? `Sucursal de ${t.nombre}` : '¿En cuál sucursal?'}
              <span className="pag-lista">
                <select value={sucursales[t.slug] ?? t.sucursalId} onChange={(e) => setSucursales((s) => ({ ...s, [t.slug]: e.target.value }))} disabled={enviando !== null}>
                  {t.sucursales.map((s) => (
                    <option key={s.id} value={s.id}>
                      {[s.nombre, s.direccion].filter(Boolean).join(', ')}
                    </option>
                  ))}
                </select>
                <ChevronDown aria-hidden />
              </span>
            </label>
          ))}
      </section>
      <div className="pag-raya" aria-hidden />

      <section className="pag-seccion" aria-labelledby="pag-detalles">
        <h2 id="pag-detalles">Detalles del pedido ({unidades(elegidas)})</h2>
        {grupos.map((g) => (
          <div key={g.slug} data-testid={`pago-${g.slug}`}>
            {grupos.length > 1 ? <h3>{nombreDe(g.slug)}</h3> : null}
            {datos.has(g.slug) ? null : <p className="car-falta">Este negocio no recibe pedidos por ahora.</p>}
            <ul>
              {g.filas.map((f) => (
                <FilaDePago
                  key={f.varianteId}
                  f={f}
                  precioAlEntrar={eleccion.precios[f.varianteId]}
                  problema={datos.get(g.slug)?.problemas[f.varianteId]}
                  apagada={enviando !== null}
                  alCambiarCantidad={(n) => cambiar((c) => fijarCantidad(c, f.slug, f.varianteId, n))}
                />
              ))}
            </ul>
          </div>
        ))}
        {plazo !== null ? (
          <p className="ini-mut" data-testid="pago-plazo">
            El precio de oferta se mantiene {plazo === 1 ? '1 día' : `${plazo} días`}: si no recoges tu pedido en ese plazo, se cancela.
          </p>
        ) : null}
        <label className="pag-campo">
          Nota para la tienda
          <input value={nota} onChange={(e) => setNota(e.target.value)} maxLength={120} placeholder="Opcional" autoComplete="off" disabled={enviando !== null} />
        </label>
        {grupos.length > 1 ? <p className="ini-mut">Son {grupos.length} pedidos, uno por tienda.</p> : null}
      </section>

      <fieldset className="pag-seccion" disabled={enviando !== null}>
        <legend>Formas de pago</legend>
        {metodos.map((m) => (
          <label key={m} className="pag-forma">
            <input type="radio" name="forma-de-pago" value={m} checked={elegido === m} onChange={() => setMetodo(m)} />
            <span className="pag-icono">{FORMAS[m].icono}</span>
            <span>
              <b>{FORMAS[m].nombre}</b>
              <span className="ini-mut">{FORMAS[m].detalle}</span>
            </span>
          </label>
        ))}
        {sinTransferencia.length > 0 ? (
          <p className="ini-mut">
            {juntarNombres(sinTransferencia)} no {sinTransferencia.length === 1 ? 'recibe' : 'reciben'} transferencia.
          </p>
        ) : null}
      </fieldset>

      <div className="pag-pie">
        {p.error ? (
          <p className="car-falta" role="alert">
            {p.error}{' '}
            <button type="button" className="ini-lnk" onClick={() => setVersion((v) => v + 1)}>
              Intentar de nuevo
            </button>
          </p>
        ) : null}
        <div>
          <TotalElegido cuenta={cuenta} prueba="pago-total" abrir={() => setResumen(true)} />
          <div className="car-ir">
            <Ahorro cuenta={cuenta} />
            <button type="button" className="des-cta" disabled={!puede} aria-busy={enviando !== null || !p.alDia} onClick={() => void finalizar()}>
              <span>
                {enviando ? 'Enviando tu pedido…' : `Finalizar compra (${unidades(elegidas)})`}
                <small>{FORMAS[elegido].alPie}</small>
              </span>
            </button>
          </div>
        </div>
      </div>
      {resumen ? <HojaResumen totales={cuenta} cerrar={() => setResumen(false)} /> : null}
    </div>
  )
}

const rutaDelVehiculo = (empresaId: string, volver: string) => `/cliente/vehiculos/nuevo?empresa=${encodeURIComponent(empresaId)}&next=${encodeURIComponent(volver)}`

function FilaDePago({ f, precioAlEntrar, problema, apagada, alCambiarCantidad }: { f: Fila; precioAlEntrar?: number; problema?: string; apagada: boolean; alCambiarCantidad: (n: number) => void }) {
  const a = f.articulo!
  return (
    <li className="car-fila pag-fila" data-testid="pago-renglon">
      <FotoDelCarrito f={f} />
      <div className="car-datos">
        <span className="car-nombre">
          <span>{a.nombre}</span>
        </span>
        {a.opcion ? <span className="ini-mut">Opción: {a.opcion}</span> : null}
        <CambioDePrecio a={a} alEntrar={precioAlEntrar} />
        <div className="car-pie">
          <div>
            <Precio a={a} cantidad={f.cantidad} />
          </div>
          <Cantidad a={a} cantidad={f.cantidad} alCambiar={alCambiarCantidad} apagada={apagada} />
        </div>
        {a.nota ? <span className="ini-mut">{a.nota}</span> : null}
        {problema ? (
          <span className="car-falta" role="alert">
            {problema}
          </span>
        ) : null}
      </div>
    </li>
  )
}
