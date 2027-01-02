'use client'

import { Button } from '@/components/ui/button'

export function Imprimir() {
  return (
    <Button type="button" variant="secondary" onClick={() => window.print()}>
      Imprimir
    </Button>
  )
}
