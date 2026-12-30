'use client'

import { useTransition } from 'react'
import { toast } from 'sonner'
import { cambiarEmpresaActiva } from '@/modules/admin/empresaActivaActions'
import { Button } from '@/components/ui/button'

export function OtrasEmpresas({ empresas, destino }: { empresas: { id: string; name: string }[]; destino: string }) {
  const [pendiente, iniciar] = useTransition()
  return (
    <div className="w-full space-y-2">
      <p className="text-sm font-medium text-foreground">Seguir trabajando en:</p>
      {empresas.map((e) => (
        <Button
          key={e.id}
          type="button"
          className="w-full"
          disabled={pendiente}
          onClick={() =>
            iniciar(async () => {
              const r = await cambiarEmpresaActiva(e.id)
              if (r.error) {
                toast.error(r.error)
                return
              }
              // Navegación completa: la sesión cambia de empresa.
              window.location.assign(destino)
            })
          }
        >
          {e.name}
        </Button>
      ))}
    </div>
  )
}
