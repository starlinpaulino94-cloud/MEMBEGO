'use client'

import { Button } from '@/components/ui/button'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { DIAS_DEL_ENLACE_COMPARTIDO } from '@/modules/cliente/actividad-nucleo'

/** El enlace abre sin cuenta: se dice cuánto dura y quién puede verlo. */
export function CopiarEnlace({ enlace, texto, claro }: { enlace: string | null; texto: string; claro?: boolean }) {
  const { copied, copy } = useCopyToClipboard()
  if (!enlace) return null
  return (
    <>
      <Button className={claro ? 'des-cta des-claro' : 'des-cta'} onClick={() => copy(enlace, { successMessage: 'Enlace copiado', errorMessage: 'No se pudo copiar' })}>
        {copied ? 'Copiado' : texto}
      </Button>
      <p className="ini-mut">Quien tenga el enlace puede verlo durante {DIAS_DEL_ENLACE_COMPARTIDO} días.</p>
    </>
  )
}
