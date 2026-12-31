'use client'

import type { ReactNode } from 'react'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'

/** La hoja que sube desde abajo, igual en todas las pantallas.
 * Vive sola: quien la pide no debe arrastrar las hojas del carrito. */
export function Hoja({ titulo, centrado, cerrar, children }: { titulo: string; centrado?: boolean; cerrar: () => void; children: ReactNode }) {
  return (
    <Sheet open onOpenChange={(abierta) => (abierta ? undefined : cerrar())}>
      <SheetContent side="bottom" aria-describedby={undefined} className={`ini des des-capa car-hoja${centrado ? ' car-centrada' : ''}`}>
        <SheetTitle>{titulo}</SheetTitle>
        {children}
      </SheetContent>
    </Sheet>
  )
}
