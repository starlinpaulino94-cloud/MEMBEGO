'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Check, LayoutGrid } from 'lucide-react'
import { toast } from 'sonner'
import { ICONOS } from '@/components/cliente/inicio/VibeCategorias'
import { Foto } from '@/components/cliente/inicio/Modulo'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { colorDeCategoria } from '@/modules/home/categorias-color'
import { guardarIntereses } from '@/modules/social/interesesActions'
import { Pantalla } from './piezas'

interface Categoria {
  readonly id: string
  readonly name: string
  readonly slug: string
  readonly foto: string | null
}

/** Sin foto publicada en la categoría sale su color y su dibujo, los mismos del Inicio: nunca una foto de muestra. */
function Fondo({ c }: { c: Categoria }) {
  if (c.foto) return <Foto src={c.foto} nombre={c.name} sizes="(min-width: 64rem) 20rem, 50vw" className="cue-fondo" />
  const Icono = ICONOS[c.slug.toLowerCase()] ?? LayoutGrid
  return (
    <span className={cn('cue-fondo cue-sin-foto text-vibe-deep', colorDeCategoria(c.slug))}>
      <Icono strokeWidth={1.6} aria-hidden />
    </span>
  )
}

export function InteresesNuevos({ categorias, elegidas }: { categorias: readonly Categoria[]; elegidas: readonly string[] }) {
  const router = useRouter()
  const [marcadas, setMarcadas] = useState<ReadonlySet<string>>(new Set(elegidas))
  const [ocupado, empezar] = useTransition()

  const tocar = (id: string) =>
    setMarcadas((antes) => {
      const nueva = new Set(antes)
      if (!nueva.delete(id)) nueva.add(id)
      return nueva
    })

  const guardar = () =>
    empezar(async () => {
      const datos = new FormData()
      for (const id of marcadas) datos.append('categoryIds', id)
      const r = await guardarIntereses({}, datos).catch(() => ({ error: 'No se pudo guardar. Revisa tu conexión.' }))
      if (r.error) return void toast.error(r.error)
      toast.success('Intereses guardados')
      router.push('/cliente/inicio')
    })

  return (
    <Pantalla clave="intereses" titulo="Mis intereses" volver="/cliente/menu/opciones">
      <p>Elige lo que quieres ver primero.</p>
      <div className="cue-dos" role="group" aria-label="Categorías">
        {categorias.map((c) => (
          <button key={c.id} type="button" className="cue-interes" data-sin-foto={c.foto ? undefined : ''} aria-pressed={marcadas.has(c.id)} onClick={() => tocar(c.id)}>
            <Fondo c={c} />
            <b>{c.name}</b>
            {marcadas.has(c.id) ? (
              <i aria-hidden>
                <Check />
              </i>
            ) : null}
          </button>
        ))}
      </div>
      <Button className="des-cta" loading={ocupado} disabled={ocupado} onClick={guardar}>
        Listo
      </Button>
    </Pantalla>
  )
}
