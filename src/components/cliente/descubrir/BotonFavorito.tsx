'use client'

import { useState, useTransition } from 'react'
import { Star } from 'lucide-react'
import { toast } from 'sonner'
import { toggleFavoritaEmpresa } from '@/modules/social/actions'

/** La favorita de siempre: en la tienda queda solo «Seguir», y se marca desde «Mis negocios». */
export function BotonFavorito({ companyId, nombre, favorita }: { companyId: string; nombre: string; favorita: boolean }) {
  const [marcada, setMarcada] = useState(favorita)
  const [pending, start] = useTransition()
  return (
    <button
      type="button"
      className="des-ico des-favorito"
      aria-pressed={marcada}
      aria-label={marcada ? `Quitar ${nombre} de favoritas` : `Marcar ${nombre} como favorita`}
      disabled={pending}
      onClick={() =>
        start(async () => {
          const r = await toggleFavoritaEmpresa(companyId)
          if (r.error) {
            toast.error(r.error)
            return
          }
          setMarcada(r.esFavorita ?? false)
          toast.success(r.esFavorita ? 'Marcada como favorita.' : 'Quitada de favoritas.')
        })
      }
    >
      <Star aria-hidden />
    </button>
  )
}
