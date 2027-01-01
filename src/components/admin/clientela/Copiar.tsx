'use client'

import { Button } from '@/components/ui/button'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'

export function Copiar({ texto, children, etiqueta, grande }: { texto: string; children: string; etiqueta?: string; grande?: boolean }) {
  const { copied, copy } = useCopyToClipboard()
  return (
    <Button type="button" variant="secondary" className={grande ? 'emp-cta' : undefined} aria-label={etiqueta} onClick={() => copy(texto, { successMessage: 'Enlace copiado', errorMessage: 'No se pudo copiar' })}>
      {copied ? 'Copiado' : children}
    </Button>
  )
}
