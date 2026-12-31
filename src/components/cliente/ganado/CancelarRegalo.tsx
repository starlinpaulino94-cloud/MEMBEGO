'use client'

import { formulario, useAccion } from '@/components/cliente/membresias/usarAccion'
import { cancelarRegalo } from '@/modules/regalos/actions'

/** Mientras nadie lo ha aceptado, quien lo envió puede recuperarlo. */
export function CancelarRegalo({ id }: { id: string }) {
  const { ocupado, hacer } = useAccion()
  return (
    <button type="button" className="ini-lnk mem-rojo gan-cancelar" disabled={ocupado} onClick={() => hacer(() => cancelarRegalo({}, formulario({ regaloId: id })), 'Regalo cancelado')}>
      Cancelar este regalo
    </button>
  )
}
