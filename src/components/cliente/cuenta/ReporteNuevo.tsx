'use client'

import type { ReactNode } from 'react'
import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { responderTicketCliente } from '@/modules/soporte/actions'
import { Burbujas, type Mensaje } from './Burbujas'
import { Campo, Pantalla } from './piezas'

/** Un reporte abierto: la misma tarjeta de la lista con toda la conversación y, si sigue abierto, dónde contestar. */
export function ReporteNuevo({ id, asunto, negocio, sello, adjunto, mensajes, cerrado }: { id: string; asunto: string; negocio: string | null; sello: ReactNode; adjunto: ReactNode; mensajes: readonly Mensaje[]; cerrado: boolean }) {
  const router = useRouter()
  const [ocupado, empezar] = useTransition()
  return (
    <Pantalla clave="reporte" titulo="Mi reporte" volver="/cliente/ayuda">
      <article className="des-c cue-reporte">
        <div className="des-entre-filas">
          <b>{asunto}</b>
          {sello}
        </div>
        {negocio ? <p className="ini-mut">{negocio}</p> : null}
        {adjunto}
        <Burbujas mensajes={mensajes} />
      </article>
      {cerrado ? (
        <p className="ini-mut">Este reporte está cerrado. Si necesitas más ayuda, crea uno nuevo desde Ayuda.</p>
      ) : (
        <form
          className="ped-formulario"
          onSubmit={(e) => {
            e.preventDefault()
            const hoja = e.currentTarget
            const datos = new FormData(hoja)
            empezar(async () => {
              const r = await responderTicketCliente({}, datos).catch(() => ({ error: 'No se pudo enviar. Revisa tu conexión.', success: false }))
              if (!r.success) return void toast.error(r.error ?? 'No se pudo enviar.')
              toast.success('Mensaje enviado')
              hoja.reset()
              router.refresh()
            })
          }}
        >
          <input type="hidden" name="ticketId" value={id} />
          <Campo etiqueta="Tu mensaje">
            <textarea name="cuerpo" required rows={3} />
          </Campo>
          <Button type="submit" className="des-cta" loading={ocupado} disabled={ocupado}>
            Enviar
          </Button>
        </form>
      )}
    </Pantalla>
  )
}
