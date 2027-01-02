'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SelectNativo } from '@/components/ui/select-nativo'
import { Switch } from '@/components/ui/switch'
import { useEditorDeImagen } from '@/components/imagen/useEditorDeImagen'
import { TarjetaPortada } from '@/components/cliente/inicio-nuevo/TarjetaPortada'
import { FotoProducto } from '@/components/cliente/inicio-nuevo/FotoProducto'
import { Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { RUTA_PORTADA } from '@/components/admin/marketing/rutas'
import { FORMATOS } from '@/lib/imagen/formatos'
import { subirImagenBanner } from '@/modules/home/imagen-banner-accion'
import { BOTONES_PORTADA, MAX_LINEA_PORTADA, MAX_TITULO_PORTADA } from '@/modules/home/portada'
import { NOMBRE_DE_TIPO, TIPOS_DESTINO, type TipoDestino } from '@/modules/home/tarjetas-portada'
import { guardarTarjeta } from '@/modules/home/tarjetas-portada-acciones'

export interface TarjetaEnEdicion {
  destino: string
  foto: string
  titulo: string
  linea: string
  boton: (typeof BOTONES_PORTADA)[number]
  letrasOscuras: boolean
  sinLetras: boolean
  desde: string
  hasta: string
}

export interface OpcionDeDestino {
  valor: string
  tipo: TipoDestino
  nombre: string
}

const LISTA = RUTA_PORTADA

/**
 * AGREGAR O EDITAR UNA TARJETA DE PORTADA, como en la demo: la foto sin letras, el texto aparte y a dónde lleva, con la vista
 * previa en vivo pintada por la MISMA pieza que ve el cliente.
 */
export function FormularioTarjeta({
  id,
  inicial,
  destinos,
  fotos,
  negocio,
  eliminar,
}: {
  id: string | null
  inicial: TarjetaEnEdicion
  destinos: readonly OpcionDeDestino[]
  /** Fotos sin letras que la empresa ya tiene (las de sus productos, planes y excursiones). */
  fotos: readonly { url: string; nombre: string }[]
  negocio: { nombre: string; logo: string | null; color: string | null }
  /** El botón de quitarla, que lo pinta el servidor: lleva a su propia pantalla. */
  eliminar?: React.ReactNode
}) {
  const router = useRouter()
  const [t, setT] = useState(inicial)
  const [subiendo, setSubiendo] = useState(false)
  const [ocupado, empezar] = useTransition()
  const poner = <K extends keyof TarjetaEnEdicion>(k: K, v: TarjetaEnEdicion[K]) => setT((a) => ({ ...a, [k]: v }))
  // Cambiar de foto obliga a volver a confirmar que no tiene letras.
  const ponerFoto = (foto: string) => setT((a) => ({ ...a, foto, sinLetras: false }))

  const { elegir, dialogo } = useEditorDeImagen({
    formato: FORMATOS.portadaInicio,
    alAplicar: async (archivo) => {
      setSubiendo(true)
      try {
        const datos = new FormData()
        datos.set('archivo', archivo)
        const r = await subirImagenBanner(datos)
        if ('error' in r) toast.error(r.error)
        else ponerFoto(r.url)
      } catch {
        toast.error('No se pudo subir la foto. Inténtalo de nuevo.')
      } finally {
        setSubiendo(false)
      }
    },
  })

  const publicar = () =>
    empezar(async () => {
      const r = await guardarTarjeta(id, { ...t, desde: t.desde || null, hasta: t.hasta || null })
      if (!r.ok) return void toast.error(r.error)
      toast.success(id ? 'Cambios guardados' : 'Ya está en la portada')
      router.push(LISTA)
    })

  return (
    <div className="emp-al-lado">
      <form
        className="emp-form-suelto emp-form-ancho"
        onSubmit={(e) => {
          e.preventDefault()
          publicar()
        }}
      >
        <Tarjeta id="portada-foto" titulo="1. La foto, sin letras">
          <p className="emp-mut">Sube solo la foto. El texto lo escribes abajo y la app lo pone encima.</p>
          <div className="emp-acciones">
            {t.foto ? <FotoProducto src={t.foto} nombre="Foto elegida" sizes="96px" className="emp-mini emp-mini-alta" /> : null}
            <Button asChild variant="secondary">
              <label>
                {subiendo ? 'Subiendo…' : 'Subir foto'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  disabled={subiendo}
                  onChange={(e) => {
                    elegir(e.target.files?.[0])
                    e.target.value = ''
                  }}
                />
              </label>
            </Button>
          </div>
          {fotos.length > 0 ? (
            <>
              <p className="emp-mut">O usa una de las tuyas:</p>
              <div className="emp-chips">
                {fotos.map((f) => (
                  <Button key={f.url} type="button" variant="ghost" aria-label={`Usar la foto de ${f.nombre}`} aria-pressed={t.foto === f.url} onClick={() => ponerFoto(f.url)} className="emp-mini">
                    <FotoProducto src={f.url} nombre="" sizes="49px" className="emp-mini" />
                  </Button>
                ))}
              </div>
            </>
          ) : null}
          <label className="emp-li emp-interruptor">
            <span>La foto no tiene letras, precios ni logos</span>
            <Switch checked={t.sinLetras} onCheckedChange={(v) => poner('sinLetras', v)} />
          </label>
        </Tarjeta>

        <Tarjeta id="portada-texto" titulo="2. El texto">
          <label className="emp-fl">
            Título
            <Input required maxLength={MAX_TITULO_PORTADA} value={t.titulo} placeholder="Tu segundo lavado al 50 %" onChange={(e) => poner('titulo', e.target.value)} />
          </label>
          <label className="emp-fl">
            Línea corta
            <Input required maxLength={MAX_LINEA_PORTADA} value={t.linea} placeholder="Desde RD$850" onChange={(e) => poner('linea', e.target.value)} />
          </label>
          <div className="emp-fl" role="group" aria-labelledby="portada-color">
            <span id="portada-color">Color de las letras</span>
            <div className="emp-chips">
              <Button type="button" variant="secondary" aria-pressed={!t.letrasOscuras} onClick={() => poner('letrasOscuras', false)}>
                Blancas
              </Button>
              <Button type="button" variant="secondary" aria-pressed={t.letrasOscuras} onClick={() => poner('letrasOscuras', true)}>
                Oscuras
              </Button>
            </div>
          </div>
        </Tarjeta>

        <Tarjeta id="portada-destino" titulo="3. ¿A dónde lleva?">
          <label className="emp-fl">
            Al tocarla se abre la ficha de
            <SelectNativo required value={t.destino} onChange={(e) => poner('destino', e.target.value)}>
              {TIPOS_DESTINO.map((tipo) => {
                const deTipo = destinos.filter((d) => d.tipo === tipo)
                return deTipo.length === 0 ? null : (
                  <optgroup key={tipo} label={NOMBRE_DE_TIPO[tipo]}>
                    {deTipo.map((d) => (
                      <option key={d.valor} value={d.valor}>
                        {d.nombre}
                      </option>
                    ))}
                  </optgroup>
                )
              })}
            </SelectNativo>
          </label>
          <label className="emp-fl">
            Botón
            <SelectNativo value={t.boton} onChange={(e) => poner('boton', e.target.value as TarjetaEnEdicion['boton'])}>
              {BOTONES_PORTADA.map((b) => (
                <option key={b}>{b}</option>
              ))}
            </SelectNativo>
          </label>
        </Tarjeta>

        <Tarjeta id="portada-fechas" titulo="Fechas (opcional)">
          <div className="emp-dos">
            <label className="emp-fl">
              Desde
              <Input type="date" value={t.desde} onChange={(e) => poner('desde', e.target.value)} />
            </label>
            <label className="emp-fl">
              Hasta
              <Input type="date" value={t.hasta} min={t.desde || undefined} onChange={(e) => poner('hasta', e.target.value)} />
            </label>
          </div>
        </Tarjeta>

        {t.sinLetras ? null : (
          <p role="status" className="emp-aviso" data-tono="ojo">
            Confirma que la foto no tiene letras para poder publicarla.
          </p>
        )}
        <Button type="submit" className="emp-cta" disabled={!t.sinLetras || !t.foto || ocupado || subiendo}>
          {id ? 'Guardar cambios' : 'Publicar en la portada'}
        </Button>
        {eliminar}
      </form>

      <aside>
        <Tarjeta id="portada-previa" titulo="Así la verá el cliente">
          <div className="ini ini-previa">
            <TarjetaPortada t={{ foto: t.foto, titulo: t.titulo || 'Escribe el título', linea: t.linea || 'Línea corta', boton: t.boton, negocio: negocio.nombre, logo: negocio.logo, colorNegocio: negocio.color, letrasOscuras: t.letrasOscuras }} />
          </div>
        </Tarjeta>
      </aside>
      {dialogo}
    </div>
  )
}
