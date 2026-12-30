'use client'

import Image from 'next/image'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { SelectNativo } from '@/components/ui/select-nativo'
import { Switch } from '@/components/ui/switch'
import { useEditorDeImagen } from '@/components/imagen/useEditorDeImagen'
import { TarjetaPortada } from '@/components/cliente/inicio-nuevo/TarjetaPortada'
import { FORMATOS } from '@/lib/imagen/formatos'
import { subirImagenBanner } from '@/modules/home/imagen-banner-accion'
import { BOTONES_PORTADA, MAX_LINEA_PORTADA, MAX_TITULO_PORTADA } from '@/modules/home/portada'
import { NOMBRE_DE_TIPO, TIPOS_DESTINO, type TipoDestino } from '@/modules/home/tarjetas-portada'
import { eliminarTarjeta, guardarTarjeta } from '@/modules/home/tarjetas-portada-acciones'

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

const LISTA = '/admin/personalizacion/portada'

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
}: {
  id: string | null
  inicial: TarjetaEnEdicion
  destinos: readonly OpcionDeDestino[]
  /** Fotos sin letras que la empresa ya tiene (las de sus productos, planes y excursiones). */
  fotos: readonly { url: string; nombre: string }[]
  negocio: { nombre: string; logo: string | null; color: string | null }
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

  const eliminar = () => {
    if (!id || !window.confirm('¿Eliminar esta tarjeta de la portada?')) return
    empezar(async () => {
      const r = await eliminarTarjeta(id)
      if (!r.ok) return void toast.error(r.error)
      toast.success('Tarjeta eliminada')
      router.push(LISTA)
    })
  }

  const caja = 'space-y-3 rounded-2xl border border-border bg-card p-4'
  const opcion = (activa: boolean) => (activa ? 'default' : 'outline') as 'default' | 'outline'

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,1fr)_19.5rem]">
      <form
        className="min-w-0 space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          publicar()
        }}
      >
        <section className={caja}>
          <h2 className="text-h3">1. La foto, sin letras</h2>
          <p className="text-small text-muted-foreground">Sube solo la foto. El texto lo escribes abajo y la app lo pone encima.</p>
          <div className="flex items-center gap-3.5">
            <span className="relative block h-30 w-24 shrink-0 overflow-hidden rounded-xl bg-muted">
              {t.foto ? <Image src={t.foto} alt="Foto elegida" fill sizes="96px" className="object-cover" /> : null}
            </span>
            <Button asChild variant="secondary" size="sm">
              <label className="cursor-pointer">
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
              <p className="text-small text-muted-foreground">O usa una de las tuyas:</p>
              <div className="flex gap-2 overflow-x-auto p-0.5">
                {fotos.map((f) => (
                  <Button
                    key={f.url}
                    type="button"
                    variant="ghost"
                    aria-label={`Usar la foto de ${f.nombre}`}
                    aria-pressed={t.foto === f.url}
                    onClick={() => ponerFoto(f.url)}
                    className="relative size-14 shrink-0 overflow-hidden !rounded-xl bg-muted p-0 aria-pressed:ring-2 aria-pressed:ring-primary"
                  >
                    <Image src={f.url} alt="" fill sizes="56px" className="object-cover" />
                  </Button>
                ))}
              </div>
            </>
          ) : null}
          <div className="flex items-center justify-between gap-3">
            <Label htmlFor="sin-letras" className="font-semibold">
              La foto no tiene letras, precios ni logos
            </Label>
            <Switch id="sin-letras" checked={t.sinLetras} onCheckedChange={(v) => poner('sinLetras', v)} />
          </div>
        </section>

        <section className={caja}>
          <h2 className="text-h3">2. El texto</h2>
          <div className="space-y-1.5">
            <Label htmlFor="titulo">Título</Label>
            <Input id="titulo" required maxLength={MAX_TITULO_PORTADA} value={t.titulo} placeholder="Tu segundo lavado al 50 %" onChange={(e) => poner('titulo', e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="linea">Línea corta</Label>
            <Input id="linea" required maxLength={MAX_LINEA_PORTADA} value={t.linea} placeholder="Desde RD$850" onChange={(e) => poner('linea', e.target.value)} />
          </div>
          <fieldset className="space-y-1.5">
            <legend className="text-sm font-medium">Color de las letras</legend>
            <div className="flex gap-2 pt-1.5">
              <Button type="button" size="sm" variant={opcion(!t.letrasOscuras)} aria-pressed={!t.letrasOscuras} onClick={() => poner('letrasOscuras', false)}>
                Blancas
              </Button>
              <Button type="button" size="sm" variant={opcion(t.letrasOscuras)} aria-pressed={t.letrasOscuras} onClick={() => poner('letrasOscuras', true)}>
                Oscuras
              </Button>
            </div>
          </fieldset>
        </section>

        <section className={caja}>
          <h2 className="text-h3">3. ¿A dónde lleva?</h2>
          <div className="space-y-1.5">
            <Label htmlFor="destino">Al tocarla se abre la ficha de</Label>
            <SelectNativo id="destino" required value={t.destino} onChange={(e) => poner('destino', e.target.value)}>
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
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="boton">Botón</Label>
            <SelectNativo id="boton" value={t.boton} onChange={(e) => poner('boton', e.target.value as TarjetaEnEdicion['boton'])}>
              {BOTONES_PORTADA.map((b) => (
                <option key={b}>{b}</option>
              ))}
            </SelectNativo>
          </div>
        </section>

        <section className={caja}>
          <h2 className="text-h3">Fechas (opcional)</h2>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="desde">Desde</Label>
              <Input id="desde" type="date" value={t.desde} onChange={(e) => poner('desde', e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="hasta">Hasta</Label>
              <Input id="hasta" type="date" value={t.hasta} min={t.desde || undefined} onChange={(e) => poner('hasta', e.target.value)} />
            </div>
          </div>
        </section>

        {t.sinLetras ? null : (
          <p role="status" className="rounded-2xl bg-warning-soft px-4 py-3 text-sm font-semibold text-foreground">
            Confirma que la foto no tiene letras para poder publicarla.
          </p>
        )}
        <Button type="submit" size="lg" className="w-full" disabled={!t.sinLetras || !t.foto || ocupado || subiendo}>
          {id ? 'Guardar cambios' : 'Publicar en la portada'}
        </Button>
        {id ? (
          <Button type="button" variant="link" className="text-destructive" disabled={ocupado} onClick={eliminar}>
            Eliminar tarjeta
          </Button>
        ) : null}
      </form>

      <aside className={`${caja} lg:sticky lg:top-4`}>
        <h2 className="text-h3">Así la verá el cliente</h2>
        <div className="ini ini-previa">
          <TarjetaPortada t={{ foto: t.foto, titulo: t.titulo || 'Escribe el título', linea: t.linea || 'Línea corta', boton: t.boton, negocio: negocio.nombre, logo: negocio.logo, colorNegocio: negocio.color, letrasOscuras: t.letrasOscuras }} />
        </div>
      </aside>
      {dialogo}
    </div>
  )
}
