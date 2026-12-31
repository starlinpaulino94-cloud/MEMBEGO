'use client'

import { Button } from '@/components/ui/button'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { registrarShareCampana } from '@/modules/invitaciones/clienteActions'

/** Copiar el enlace o mandarlo por WhatsApp. Las dos quedan contadas en la campaña, como hoy. */
export function CompartirEnlace({ campanaId, url, mensaje, boton }: { campanaId: string; url: string; mensaje: string; boton: string }) {
  const { copied, copy } = useCopyToClipboard()
  const contar = (canal: string) => void registrarShareCampana(campanaId, canal).catch(() => undefined)
  const copiar = async () => {
    if (await copy(url, { successMessage: 'Enlace copiado', errorMessage: 'No se pudo copiar' })) contar('copy')
  }
  return (
    <>
      <Button className="des-cta" onClick={copiar}>
        {copied ? 'Copiado' : boton}
      </Button>
      <a className="des-cta des-claro" href={`https://wa.me/?text=${encodeURIComponent(`${mensaje} ${url}`)}`} target="_blank" rel="noopener noreferrer" onClick={() => contar('whatsapp')}>
        Enviar por WhatsApp
      </a>
    </>
  )
}
