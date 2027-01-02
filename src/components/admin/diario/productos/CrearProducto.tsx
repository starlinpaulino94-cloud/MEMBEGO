'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useId, useState, useTransition } from 'react'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { DestacarEnInicio } from '@/components/admin/destacar-a-demanda'
import { Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { subirImagenDeCatalogo } from '@/components/catalogo/subir-imagen'
import { Button } from '@/components/ui/button'
import { SelectNativo } from '@/components/ui/select-nativo'
import { Textarea } from '@/components/ui/textarea'
import type { Encuadre } from '@/lib/imagen/formatos'
import { cambiarEstadoItemCatalogo } from '@/modules/catalog/actions'
import { ETIQUETA_TIPO } from '@/modules/catalog/formato'
import { separarNombres } from '@/modules/catalog/producto-nuevo'
import { crearProducto } from '@/modules/comercio/producto-acciones'
import { Campo, CampoDinero, CLASES, Opciones } from './campos'
import { ElegirFoto } from './Fotos'

type Opcion = { id: string; nombre: string }

/**
 * «Agregar producto»: una sola pantalla que crea el producto con todo. La foto se sube después de crearlo (su sitio en el
 * almacén lleva el nombre del producto) y publicarlo es lo último: si algo falla a mitad, queda un borrador completo, nunca
 * un producto a medias a la vista de los clientes.
 */
export function CrearProducto({ categorias, sucursales, deFabrica, puede }: { categorias: Opcion[]; sucursales: Opcion[]; deFabrica: Record<string, Record<string, boolean>>; puede: { publicar: boolean; contar: boolean; categorias: boolean } }) {
  const router = useRouter()
  const grupo = useId()
  const [tipo, setTipo] = useState<string>('PHYSICAL_PRODUCT')
  const [nombres, setNombres] = useState('')
  const [foto, setFoto] = useState<{ archivo: File; encuadre: Encuadre; url: string } | null>(null)
  const [error, setError] = useState<string>()
  const [enviando, empezar] = useTransition()
  const [publicado, setPublicado] = useState<string | null>(null)
  const url = foto?.url
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url])

  const fisico = tipo === 'PHYSICAL_PRODUCT'
  const varias = separarNombres(nombres).length > 1

  function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    const publicar = (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') !== 'borrador' && puede.publicar
    setError(undefined)
    empezar(async () => {
      const r = await crearProducto({}, fd)
      if (r.error || !r.id) return setError(r.error ?? 'No se pudo guardar. Intenta de nuevo.')
      const ficha = `/admin/catalogo/${r.id}`
      const sinFoto = foto ? await subirImagenDeCatalogo(r.id, foto.archivo, foto.encuadre) : null
      if (sinFoto) {
        // Sin la foto que eligió no se publica solo: queda en borrador y se dice por qué.
        toast.error(`Quedó guardado como borrador, pero la foto no subió. ${sinFoto}`)
        return router.push(`${ficha}?ver=fotos`)
      }
      if (publicar) {
        const p = await cambiarEstadoItemCatalogo(r.id, 'ACTIVE')
        if (!p.ok) {
          toast.error(`Quedó guardado como borrador. ${p.error}`)
          return router.push(ficha)
        }
        toast.success('Producto publicado.')
        return setPublicado(ficha)
      }
      toast.success('Guardado como borrador.')
      router.push(ficha)
    })
  }

  return (
    <form onSubmit={enviar} className="emp-lista">
      <div className="emp-cols">
        <div className="emp-k emp-form">
          <fieldset className="emp-ops">
            <legend className="sr-only">Qué vas a vender</legend>
            {CLASES.map(([valor, nombre, detalle]) => (
              <label key={valor} className="emp-op">
                <input type="radio" name={grupo} className="sr-only" checked={tipo === valor} onChange={() => setTipo(valor)} />
                <b>{nombre}</b>
                <span>{detalle}</span>
              </label>
            ))}
          </fieldset>
          <Campo etiqueta="Nombre" nombre="nombre" required maxLength={160} />
          <div className="emp-dos">
            <CampoDinero etiqueta="Precio en RD$" nombre="precio" required />
            {fisico && puede.contar && sucursales.length > 0 ? (
              <Campo etiqueta={varias ? 'Cuántos tienes de cada uno' : 'Cuántos tienes'} nombre="cantidad" type="number" inputMode="numeric" min="0" step="1" />
            ) : null}
          </div>
          {fisico && puede.contar && sucursales.length > 1 ? (
            <label className="emp-fl">
              En qué sucursal están
              <SelectNativo name="sucursal">
                {sucursales.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nombre}
                  </option>
                ))}
              </SelectNativo>
            </label>
          ) : (
            <input type="hidden" name="sucursal" value={sucursales[0]?.id ?? ''} />
          )}
          {fisico ? <Campo etiqueta="Tallas, colores o tamaños" nombre="variantes" placeholder="Separados por coma" value={nombres} onChange={(e) => setNombres(e.target.value)} /> : null}
          {puede.categorias && categorias.length > 0 ? (
            <label className="emp-fl">
              Categoría
              <SelectNativo name="categoria" defaultValue="">
                <option value="">Sin categoría</option>
                {categorias.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                  </option>
                ))}
              </SelectNativo>
            </label>
          ) : null}
          <label className="emp-fl">
            Descripción
            <Textarea name="descripcion" rows={3} />
          </label>
          {error ? (
            <p role="alert" className="emp-aviso" data-tono="mal">
              {error}
            </p>
          ) : null}
          {puede.publicar ? (
            <Button type="submit" value="publicar" className="emp-cta" disabled={enviando} aria-busy={enviando}>
              {enviando ? <Loader2 className="animate-spin" aria-hidden /> : null}
              Publicar producto
            </Button>
          ) : null}
          <Button type="submit" value="borrador" variant={puede.publicar ? 'secondary' : 'default'} className="emp-cta" disabled={enviando}>
            Guardar como borrador
          </Button>
        </div>
        <Tarjeta id="foto" titulo="Foto">
          {foto ? (
            <span className="emp-foto">
              {/* eslint-disable-next-line @next/next/no-img-element -- es un archivo del propio teléfono, aún sin subir */}
              <img src={foto.url} alt="La foto que elegiste" />
            </span>
          ) : null}
          <ElegirFoto texto={foto ? 'Cambiar la foto' : 'Subir mi foto'} confirmar="Usar esta foto" onFoto={(archivo, encuadre) => setFoto({ archivo, encuadre, url: URL.createObjectURL(archivo) })} />
        </Tarjeta>
      </div>
      <nav className="emp-subs" aria-label="Secciones del producto">
        <a href="#mas-datos" aria-current="page">
          Más datos
        </a>
      </nav>
      <div className="emp-cols" id="mas-datos">
        <div className="emp-lista">
          <Tarjeta id="que-es" titulo="Qué es y cómo se comporta">
            <div className="emp-dos">
              <label className="emp-fl">
                Tipo
                <SelectNativo name="tipo" value={tipo} onChange={(e) => setTipo(e.target.value)}>
                  {Object.entries(ETIQUETA_TIPO).map(([valor, nombre]) => (
                    <option key={valor} value={valor}>
                      {nombre}
                    </option>
                  ))}
                </SelectNativo>
              </label>
              <CampoDinero etiqueta="Precio anterior en RD$" nombre="anterior" placeholder="Para mostrar el descuento" />
              <CampoDinero etiqueta="Costo en RD$" nombre="costo" placeholder="Solo lo ves tú" />
            </div>
          </Tarjeta>
          <Tarjeta id="opciones" titulo="Opciones">
            {/* Cada tipo trae las suyas encendidas: al cambiarlo, vuelven a las de ese tipo. */}
            <Opciones key={tipo} valores={deFabrica[tipo] ?? {}} />
          </Tarjeta>
        </div>
        <Tarjeta id="codigos" titulo="Códigos">
          <div className="emp-dos">
            <Campo etiqueta="SKU" nombre="sku" placeholder="Automático si lo dejas vacío" />
            <Campo etiqueta="Código de barras" nombre="barras" />
          </div>
        </Tarjeta>
      </div>
      {publicado ? <DestacarEnInicio origen="CATALOGO" id={publicado.split('/').at(-1) ?? ''} abierto alCerrar={() => router.push(publicado)} /> : null}
    </form>
  )
}
