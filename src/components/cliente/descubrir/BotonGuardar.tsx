'use client'

import { useState, useTransition } from 'react'
import { Heart } from 'lucide-react'
import { toast } from 'sonner'
import { guardarProducto } from '@/modules/descubrir/actions'
import type { TipoGuardado } from '@/modules/descubrir/reglas'

/** El corazón de la demo sobre la foto de un producto, un servicio o una excursión. */
export function BotonGuardar({ tipo, id, guardado }: { tipo: TipoGuardado; id: string; guardado: boolean }) {
  const [marcado, setMarcado] = useState(guardado)
  const [pending, start] = useTransition()
  return (
    <button
      type="button"
      className="des-ico des-bola des-corazon"
      aria-pressed={marcado}
      aria-label={marcado ? 'Quitar de guardados' : 'Guardar'}
      disabled={pending}
      onClick={() =>
        start(async () => {
          const r = await guardarProducto(tipo, id, !marcado).catch(() => ({ error: 'No se pudo guardar. Revisa tu conexión.' }) as { guardado?: boolean; error?: string })
          if (r.guardado === undefined) {
            toast.error(r.error)
            return
          }
          setMarcado(r.guardado)
          toast.success(r.guardado ? 'Guardado' : 'Quitado de guardados')
        })
      }
    >
      <Heart aria-hidden />
    </button>
  )
}
