'use client'

import { useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronDown } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { createClient } from '@/lib/supabase/client'
import type { TicketCategoriaT } from '@/lib/soporte'
import { crearTicket } from '@/modules/soporte/actions'
import { pedirSubidaComprobante } from '@/modules/storage/comprobantes'
import { Campo } from './piezas'

/** Los temas que la app guarda, dichos como en la demo. */
const TEMAS: readonly (readonly [TicketCategoriaT, string])[] = [
  ['PAGO', 'Un pago'],
  ['MEMBRESIA', 'Una membresía'],
  ['BENEFICIOS', 'Un beneficio'],
  ['APP', 'La app'],
  ['OTRO', 'Otra cosa'],
]
const EXTENSION: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' }
const MAX_MB = 5

async function subir(archivo: File): Promise<{ ruta: string } | { error: string }> {
  const { subida, error } = await pedirSubidaComprobante('soporte', 'yo', EXTENSION[archivo.type]!)
  if (!subida) return { error: error ?? 'No se pudo subir la captura.' }
  const r = await createClient().storage.from('comprobantes').uploadToSignedUrl(subida.path, subida.token, archivo, { contentType: archivo.type })
  return r.error ? { error: 'No se pudo subir la captura. Intenta de nuevo.' } : { ruta: subida.path }
}

export function ReportarNuevo() {
  const router = useRouter()
  const formulario = useRef<HTMLFormElement>(null)
  const [archivo, setArchivo] = useState<File | null>(null)
  const [ocupado, empezar] = useTransition()

  const elegir = (f: File | undefined) => {
    if (!f) return
    const error = !EXTENSION[f.type] ? 'Ese archivo no sirve. Usa JPG, PNG o PDF.' : f.size > MAX_MB * 1024 * 1024 ? `El archivo pesa más de ${MAX_MB} MB.` : null
    if (error) toast.error(error)
    setArchivo(error ? null : f)
  }

  const enviar = (datos: FormData) =>
    empezar(async () => {
      // La captura se sube al enviar: si la persona se arrepiente, no queda nada subido.
      if (archivo) {
        const r = await subir(archivo).catch(() => ({ error: 'No se pudo subir la captura. Revisa tu conexión.' }))
        if ('error' in r) return void toast.error(r.error)
        datos.set('adjuntoUrl', r.ruta)
      }
      const r = await crearTicket({}, datos).catch(() => ({ error: 'No se pudo enviar. Revisa tu conexión.', success: false }))
      if (!r.success) return void toast.error(r.error ?? 'No se pudo enviar.')
      toast.success('Reporte enviado')
      formulario.current?.reset()
      setArchivo(null)
      router.refresh()
    })

  return (
    <form
      ref={formulario}
      className="des-c ped-formulario ped-comprobante"
      aria-labelledby="reportar-problema"
      onSubmit={(e) => {
        e.preventDefault()
        enviar(new FormData(e.currentTarget))
      }}
    >
      <h2 id="reportar-problema">Reportar un problema</h2>
      <label className="pag-campo">
        Tema
        <span className="pag-lista">
          <select name="categoria">
            {TEMAS.map(([valor, texto]) => (
              <option key={valor} value={valor}>
                {texto}
              </option>
            ))}
          </select>
          <ChevronDown aria-hidden />
        </span>
      </label>
      <Campo etiqueta="Asunto">
        <input name="asunto" required />
      </Campo>
      <Campo etiqueta="Qué pasó">
        <textarea name="descripcion" required rows={3} />
      </Campo>
      <label className="des-op">
        <input type="file" className="sr-only" accept={Object.keys(EXTENSION).join(',')} disabled={ocupado} onChange={(e) => elegir(e.target.files?.[0])} />
        <b>{archivo ? 'Captura lista' : 'Agregar una captura'}</b>
        <span className="ini-mut">{archivo ? 'Toca para cambiarla' : `JPG, PNG o PDF, hasta ${MAX_MB} MB`}</span>
      </label>
      <Button type="submit" className="des-cta" loading={ocupado} disabled={ocupado}>
        Enviar
      </Button>
    </form>
  )
}
