'use client'

// LAS PIEZAS QUE USA CASI TODO EL PANEL, cargadas una sola vez con su marco.
//
// Turbopack no vuelve a mandar en una página lo que el layout ya trajo. Sin esto,
// piezas pequeñas (interruptor, etiquetas, tarjeta, confirmación, formularios) se
// pegaban a los trozos de cada página: el interruptor llegó a estar copiado 46
// veces y una persona lo bajaba de nuevo en cada pantalla. Medidas el 2027-01-02,
// en `docs/REDISENO_INTERRUPTOR.md`.
//
// Aquí solo entran piezas PEQUEÑAS y comunes de verdad. Una pesada o de una sola
// pantalla no: la pagaría quien nunca la usa.

export { Alert } from '@/components/ui/alert'
export { Badge } from '@/components/ui/badge'
export { Campo } from '@/components/ui/campo'
export { Card } from '@/components/ui/card'
export { ConfirmDialog } from '@/components/ui/confirm-dialog'
export { Label } from '@/components/ui/label'
export { Switch } from '@/components/ui/switch'
export { Textarea } from '@/components/ui/textarea'
export { FormAccion } from '@/components/admin/diario/FormAccion'
export { FormFiltros } from '@/components/admin/diario/FormFiltros'

/** No pinta nada: existe para que el marco del panel nombre este archivo. */
export function PiezasDelPanel() {
  return null
}
