'use client'

import { startTransition, useActionState, useEffect, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { toast } from 'sonner'
import { useSubirFoto } from '@/components/cliente/useSubirFoto'
import { useEditorDeImagen } from '@/components/imagen/useEditorDeImagen'
import { Button } from '@/components/ui/button'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { FORMATOS } from '@/lib/imagen/formatos'
import { actualizarPerfil } from '@/modules/cliente/profileActions'
import { Campo, Pantalla } from './piezas'
import { Retrato } from './Retrato'

export interface MiPerfil {
  readonly clienteId: string
  readonly nombre: string
  readonly telefono: string | null
  /** AAAA-MM-DD */
  readonly nacimiento: string | null
  readonly genero: string | null
  readonly correo: string
  readonly foto: string | null
  readonly numero: string | null
  /** No se editan aquí, pero la acción los escribe siempre: viajan tal como están para no borrarlos. */
  readonly ciudad: string | null
  readonly promos: boolean
  readonly recordatorios: boolean
}

function Compartir({ numero }: { numero: string }) {
  const { copy } = useCopyToClipboard()
  const compartir = async () => {
    const texto = `Mi número en Membego es @${numero}. Úsalo para enviarme un regalo.`
    if (!navigator.share) return copy(texto, { successMessage: 'Mensaje copiado para compartir.', errorMessage: 'No se pudo copiar.' })
    // Cerrar la hoja de compartir sin elegir nada no es un fallo.
    await navigator.share({ text: texto }).catch(() => {})
  }
  return (
    <button type="button" className="ini-pill des-claro" onClick={() => void compartir()}>
      Compartir
    </button>
  )
}

export function PerfilNuevo({ p }: { p: MiPerfil }) {
  const [estado, guardar, guardando] = useActionState(actualizarPerfil, {})
  const [foto, setFoto] = useState<{ url: string; fresca: string } | null>(null)
  const { subiendo, subir } = useSubirFoto(p.clienteId, setFoto, 'Foto lista. Toca Guardar.')
  const { elegir, dialogo } = useEditorDeImagen({ formato: FORMATOS.avatar, alAplicar: subir })

  useEffect(() => {
    if (estado.success) toast.success('Perfil guardado')
    if (estado.error) toast.error(estado.error)
  }, [estado])

  return (
    <Pantalla clave="perfil" titulo="Mi perfil" volver="/cliente/menu/opciones">
      <form
        className="ped-formulario"
        onSubmit={(e) => {
          // Sin `action`: React vaciaría lo escrito al terminar, también cuando el servidor lo rechaza.
          e.preventDefault()
          const datos = new FormData(e.currentTarget)
          startTransition(() => guardar(datos))
        }}
      >
        <label className="cue-foto">
          <Retrato nombre={p.nombre} foto={foto?.fresca ?? p.foto} grande />
          <span className="ini-lnk">{subiendo ? 'Subiendo…' : 'Cambiar foto'}</span>
          <input
            type="file"
            className="sr-only"
            accept="image/jpeg,image/png,image/webp"
            disabled={subiendo}
            onChange={(e) => {
              elegir(e.target.files?.[0])
              e.target.value = ''
            }}
          />
        </label>
        <input type="hidden" name="avatarUrl" value={foto?.url ?? ''} />
        <input type="hidden" name="ciudad" value={p.ciudad ?? ''} />
        <input type="hidden" name="notifPromos" value={p.promos ? 'on' : 'off'} />
        <input type="hidden" name="notifRecordatorios" value={p.recordatorios ? 'on' : 'off'} />
        <Campo etiqueta="Nombre completo">
          <input name="nombre" required autoComplete="name" defaultValue={p.nombre} />
        </Campo>
        <Campo etiqueta="Teléfono">
          <input name="telefono" type="tel" inputMode="tel" autoComplete="tel" defaultValue={p.telefono ?? ''} />
        </Campo>
        <Campo etiqueta="Fecha de nacimiento">
          <input name="fechaNacimiento" type="date" autoComplete="bday" defaultValue={p.nacimiento ?? ''} />
        </Campo>
        <label className="pag-campo">
          Género
          <span className="pag-lista">
            <select name="genero" defaultValue={p.genero ?? ''}>
              <option value="">Prefiero no decir</option>
              <option value="F">Femenino</option>
              <option value="M">Masculino</option>
              <option value="otro">Otro</option>
            </select>
            <ChevronDown aria-hidden />
          </span>
        </label>
        <Campo etiqueta="Correo">
          <input type="email" disabled value={p.correo} readOnly aria-describedby="correo-fijo" />
        </Campo>
        <p id="correo-fijo" className="ini-mut">
          El correo no se puede cambiar aquí.
        </p>
        <Button type="submit" className="des-cta" loading={guardando} disabled={guardando || subiendo}>
          Guardar
        </Button>
      </form>
      {dialogo}
      {p.numero ? (
        <section className="des-c cue-numero" aria-label="Tu número Membego">
          <div className="des-entre-filas">
            <span>Tu número Membego</span>
            <b>@{p.numero}</b>
          </div>
          <p className="ini-mut">Con él te envían regalos o te pasan sus lavados.</p>
          <Compartir numero={p.numero} />
        </section>
      ) : null}
    </Pantalla>
  )
}
