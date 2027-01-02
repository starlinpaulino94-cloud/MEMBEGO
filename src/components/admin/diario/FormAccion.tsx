'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { startTransition, useActionState } from 'react'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'

/** Lo que responde cualquier acción del panel: unas dicen `ok`, otras `success`; el fallo siempre trae `error`. */
export interface Respuesta {
  ok?: boolean
  success?: unknown
  error?: string
  /** Lo que de verdad pasó, cuando el texto depende del resultado («Se enviaron 12 avisos»). Si no viene, se dice `exito`. */
  mensaje?: string
  /** A dónde ir cuando la acción creó algo que conviene enseñar (un comprobante). Manda sobre `volver`. */
  ir?: string
}
export type Accion = (previo: Respuesta, datos: FormData) => Promise<Respuesta>

/**
 * Un formulario que hace UNA cosa y dice cómo salió: el error se queda escrito aquí, con lo que la persona puso, y si sale bien
 * avisa y vuelve. Lo que se envía y quién puede enviarlo lo decide la acción del servidor.
 */
export function FormAccion({
  accion,
  exito,
  boton,
  volver,
  cancelar,
  atras = volver,
  peligro,
  suave,
  className = 'emp-k emp-form',
  children,
}: {
  accion: Accion
  exito: string
  boton: string
  /** A dónde va cuando sale bien. Sin él, se queda y se actualiza. */
  volver?: string
  /** El texto del botón para no hacerlo; lleva a `atras`, que si no se dice es `volver`. */
  cancelar?: string
  atras?: string
  peligro?: boolean
  suave?: boolean
  className?: string
  children?: React.ReactNode
}) {
  const router = useRouter()
  const [respuesta, enviar, enviando] = useActionState(async (previo: Respuesta, datos: FormData) => {
    const r = await accion(previo, datos)
    // Aquí y no en un efecto: si lo que se borró o se vendió era esta misma pantalla, el formulario ya no está para avisar.
    if (!r.error) {
      toast.success(r.mensaje ?? exito)
      const destino = r.ir ?? volver
      if (destino) router.push(destino)
      router.refresh()
    }
    return r
  }, {})

  return (
    <form
      action={enviar}
      className={className}
      // Enviado a mano: con `action` a secas, React vacía los campos aunque la acción haya fallado.
      onSubmit={(e) => {
        e.preventDefault()
        const datos = new FormData(e.currentTarget)
        startTransition(() => enviar(datos))
      }}
    >
      {children}
      {respuesta.error ? (
        <p role="alert" className="emp-aviso" data-tono="mal">
          {respuesta.error}
        </p>
      ) : null}
      <Button type="submit" className="emp-cta" variant={peligro ? 'destructive' : suave ? 'secondary' : 'default'} data-peligro={peligro || undefined} disabled={enviando} aria-busy={enviando}>
        {enviando ? <Loader2 className="animate-spin" aria-hidden /> : null}
        {boton}
      </Button>
      {cancelar && atras ? (
        <Button asChild variant="secondary" className="emp-cta">
          <Link href={atras}>{cancelar}</Link>
        </Button>
      ) : null}
    </form>
  )
}
