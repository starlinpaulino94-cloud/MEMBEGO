'use client'

import Link from 'next/link'
import { useState, useTransition, type ReactNode } from 'react'
import { Heart, Search, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { FotoProducto } from '@/components/cliente/inicio-nuevo/FotoProducto'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { compartirMiCarrito } from '@/modules/checkout/carrito-actions'
import { cuentaDeFila, ponerOfertas, sePuedePedir, type Fila, type TotalPorMoneda } from '@/modules/checkout/carrito-nuevo'
import type { CarritoParaCompartir } from '@/modules/checkout/compartir'
import { rutaDeCarritoCompartido, rutaDePago } from '@/modules/comercio/rutas'
import { Casillero, dinero, dineros, FilaSencilla } from './piezas'

/** La hoja que sube desde abajo, igual para todo el carrito. */
export function Hoja({ titulo, centrado, cerrar, children }: { titulo: string; centrado?: boolean; cerrar: () => void; children: ReactNode }) {
  return (
    <Sheet open onOpenChange={(abierta) => (abierta ? undefined : cerrar())}>
      <SheetContent side="bottom" aria-describedby={undefined} className={`ini des des-capa car-hoja${centrado ? ' car-centrada' : ''}`}>
        <SheetTitle>{titulo}</SheetTitle>
        {children}
      </SheetContent>
    </Sheet>
  )
}

const Renglon = ({ de, es, bueno }: { de: string; es: string; bueno?: boolean }) => (
  <div className="car-renglon" data-bueno={bueno ? '' : undefined}>
    <span>{de}</span>
    <span>{es}</span>
  </div>
)
const Final = ({ de, es }: { de: string; es: string }) => (
  <div className="car-renglon car-final">
    <b>{de}</b>
    <b className="ini-pr">{es}</b>
  </div>
)

export function HojaResumen({ totales, cerrar }: { totales: readonly TotalPorMoneda[]; cerrar: () => void }) {
  const rebajados = totales.filter((t) => t.normal > t.paga)
  return (
    <Hoja titulo="Resumen" cerrar={cerrar}>
      <Renglon de="Precio normal" es={dineros(totales, 'normal')} />
      {rebajados.length > 0 ? <Renglon de="Ofertas" es={rebajados.map((t) => `-${dinero(t.normal - t.paga, t.moneda)}`).join(' ')} bueno /> : null}
      <Final de="Total" es={dineros(totales, 'paga')} />
    </Hoja>
  )
}

export function HojaDescuento({ f, cerrar }: { f: Fila; cerrar: () => void }) {
  const a = f.articulo!
  const c = cuentaDeFila(a, f.cantidad)
  // La oferta rebaja una sola unidad: con varias, el porcentaje de la oferta no es el del renglón, y se dice.
  const porUna = Math.round(((c.normal - c.paga) / (a.oferta ? a.precio : c.normal)) * 100)
  return (
    <Hoja titulo="Tu descuento" cerrar={cerrar}>
      <Renglon de={f.cantidad > 1 ? `Precio normal, ${f.cantidad} unidades` : 'Precio normal'} es={dinero(c.normal, a.moneda)} />
      <Renglon de={`Oferta: ${porUna} % menos${a.oferta && f.cantidad > 1 ? ' en 1 unidad' : ''}`} es={`-${dinero(c.normal - c.paga, a.moneda)}`} bueno />
      <Final de="Pagas" es={dinero(c.paga, a.moneda)} />
    </Hoja>
  )
}

export function HojaMenu({ f, alGuardar, alQuitar, cerrar }: { f: Fila; alGuardar: () => Promise<void>; alQuitar: () => void; cerrar: () => void }) {
  const [guardando, guardar] = useTransition()
  const a = f.articulo
  return (
    <Hoja titulo={a?.nombre ?? 'Producto no disponible'} cerrar={cerrar}>
      <ul className="car-menu">
        {a ? (
          <>
            <li>
              <button type="button" onClick={() => guardar(alGuardar)} disabled={guardando}>
                <Heart aria-hidden /> Guardar para después
              </button>
            </li>
            <li>
              <Link href={`/cliente/explorar${a.categoria ? `?category=${encodeURIComponent(a.categoria)}` : ''}`}>
                <Search aria-hidden /> Ver parecidos
              </Link>
            </li>
          </>
        ) : null}
        <li>
          <button type="button" onClick={alQuitar}>
            <Trash2 aria-hidden /> Quitar del carrito
          </button>
        </li>
      </ul>
    </Hoja>
  )
}

export function HojaOpcion({ f, alElegir, cerrar }: { f: Fila; alElegir: (varianteId: string) => Promise<void>; cerrar: () => void }) {
  const [cambiando, cambiar] = useTransition()
  const a = f.articulo!
  return (
    <Hoja titulo={a.nombre} cerrar={cerrar}>
      <div className="des-plan car-de-que" aria-hidden>
        <FotoProducto src={a.imagen} nombre="" sizes="3.0625rem" className="des-mini" />
        <b>{a.nombre}</b>
      </div>
      <div className="des-chips des-varias">
        {a.opciones.map((o) => (
          <button key={o.id} type="button" className="des-chip" aria-pressed={o.id === f.varianteId} disabled={cambiando || !o.disponible} onClick={() => cambiar(() => alElegir(o.id))}>
            {o.nombre}
          </button>
        ))}
      </div>
    </Hoja>
  )
}

/** Son varias tiendas: cada una tiene su pedido y se paga por separado. */
export function HojaTiendas({ tiendas, cerrar }: { tiendas: readonly { slug: string; nombre: string; total: string }[]; cerrar: () => void }) {
  return (
    <Hoja titulo={`Son ${tiendas.length} pedidos, uno por tienda.`} cerrar={cerrar}>
      <ul className="car-menu">
        {tiendas.map((t) => (
          <li key={t.slug}>
            <Link href={rutaDePago(t.slug)}>
              <span>{t.nombre}</span>
              <b className="ini-pr">{t.total}</b>
            </Link>
          </li>
        ))}
      </ul>
    </Hoja>
  )
}

/** Las filas con su círculo y, abajo, «Todos» y los botones: administrar y compartir son la misma hoja. */
function HojaDeMarcar({ titulo, filas, marcadas, setMarcadas, pie, cerrar }: { titulo: string; filas: readonly Fila[]; marcadas: ReadonlySet<string>; setMarcadas: (m: ReadonlySet<string>) => void; pie: ReactNode; cerrar: () => void }) {
  const todas = filas.length > 0 && filas.every((f) => marcadas.has(f.varianteId))
  const alternar = (id: string) => {
    const m = new Set(marcadas)
    if (!m.delete(id)) m.add(id)
    setMarcadas(m)
  }
  return (
    <Hoja titulo={titulo} centrado cerrar={cerrar}>
      <ul>
        {filas.map((f) => (
          <FilaSencilla key={f.varianteId} f={f} marcado={marcadas.has(f.varianteId)} alTocar={() => alternar(f.varianteId)} />
        ))}
      </ul>
      <div className="car-hoja-pie">
        <span className="car-todos">
          <Casillero marcado={todas} nombre="Elegir todos" alTocar={() => setMarcadas(new Set(todas ? [] : filas.map((f) => f.varianteId)))} />
          <span aria-hidden>Todos</span>
        </span>
        {pie}
      </div>
    </Hoja>
  )
}

export function HojaAdministrar({ filas, alGuardar, alEliminar, cerrar }: { filas: readonly Fila[]; alGuardar: (f: readonly Fila[]) => Promise<void>; alEliminar: (f: readonly Fila[]) => void; cerrar: () => void }) {
  const [marcadas, setMarcadas] = useState<ReadonlySet<string>>(new Set())
  const [guardando, guardar] = useTransition()
  const elegidas = filas.filter((f) => marcadas.has(f.varianteId))
  return (
    <HojaDeMarcar
      titulo="Administrar carrito"
      filas={filas}
      marcadas={marcadas}
      setMarcadas={setMarcadas}
      cerrar={cerrar}
      pie={
        <>
          <Button className="des-cta des-claro" disabled={guardando || !elegidas.some((f) => f.articulo)} onClick={() => guardar(() => alGuardar(elegidas))}>
            Guardar
          </Button>
          <Button className="des-cta car-rojo" disabled={guardando || elegidas.length === 0} onClick={() => alEliminar(elegidas)}>
            Eliminar{elegidas.length > 0 ? ` (${elegidas.length})` : ''}
          </Button>
        </>
      }
    />
  )
}

export function HojaCompartir({ filas, elegidas, cerrar }: { filas: readonly Fila[]; elegidas: readonly string[]; cerrar: () => void }) {
  // Lo que ya no se vende no se comparte: quien lo reciba tampoco podría pedirlo.
  const vivas = ponerOfertas(filas.filter(sePuedePedir))
  const [marcadas, setMarcadas] = useState<ReadonlySet<string>>(new Set(elegidas.length > 0 ? elegidas : vivas.map((f) => f.varianteId)))
  const [creando, crear] = useTransition()
  const [lista, setLista] = useState<CarritoParaCompartir | null>(null)
  const suyas = vivas.filter((f) => marcadas.has(f.varianteId))
  if (lista) return <HojaListaPara lista={lista} fotos={suyas} cerrar={cerrar} />
  return (
    <HojaDeMarcar
      titulo="Compartir carrito"
      filas={vivas}
      marcadas={marcadas}
      setMarcadas={setMarcadas}
      cerrar={cerrar}
      pie={
        <Button
          className="des-cta"
          disabled={creando || suyas.length === 0}
          onClick={() =>
            crear(async () => {
              const r = await compartirMiCarrito(suyas.map((f) => ({ varianteId: f.varianteId, cantidad: f.cantidad }))).catch(() => ({ ok: false as const, error: 'No se pudo crear el enlace. Revisa tu conexión.' }))
              if (r.ok) setLista(r)
              else toast.error(r.error)
            })
          }
        >
          {suyas.length > 0 ? `Compartir ahora (${suyas.length})` : 'Elige qué compartir'}
        </Button>
      }
    />
  )
}

function HojaListaPara({ lista, fotos, cerrar }: { lista: CarritoParaCompartir; fotos: readonly Fila[]; cerrar: () => void }) {
  const { copy } = useCopyToClipboard()
  return (
    <Hoja titulo="Tu lista está lista" cerrar={cerrar}>
      <div className="car-fotos" aria-hidden>
        {fotos.slice(0, 4).map((f) => (
          <span key={f.varianteId} className="car-foto-lista">
            <FotoProducto src={f.articulo?.imagen ?? null} nombre="" sizes="6rem" className="car-foto-img" />
          </span>
        ))}
      </div>
      <p className="car-enlace" data-testid="enlace-del-carrito">
        {lista.url.replace(/^https?:\/\/(www\.)?/, '')}
      </p>
      <Button className="des-cta" onClick={() => void copy(lista.url, { successMessage: 'Enlace copiado' })}>
        Copiar enlace
      </Button>
      <Button className="des-cta des-claro" onClick={() => void copy(lista.texto, { successMessage: 'Lista copiada', errorMessage: 'No se pudo copiar la lista.' })}>
        Copiar como texto para WhatsApp
      </Button>
      <Link href={rutaDeCarritoCompartido(lista.codigo)} className="ini-lnk des-centro">
        Ver cómo le llega a la otra persona
      </Link>
      <p className="ini-mut des-nota">Quien lo abra verá los productos y el precio de ese momento. No ve tu dirección ni cómo pagas.</p>
    </Hoja>
  )
}
