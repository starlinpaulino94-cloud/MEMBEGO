'use client'

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { aceptarPedido, marcarPedidoListo } from '@/modules/orders/actions'

const PASOS = {
  aceptar: { texto: 'Aceptar', correr: aceptarPedido, exito: 'Pedido aceptado.' },
  listo: { texto: 'Marcar listo', correr: marcarPedidoListo, exito: 'Pedido listo: el cliente ya puede ver su QR.' },
} as const

/** El paso que le toca a un pedido, con las mismas acciones de su ficha. El servidor vuelve a comprobar el permiso y el estado. */
export function AccionPedido({ pedidoId, codigo, paso, principal }: { pedidoId: string; codigo: string; paso: keyof typeof PASOS; /** El botón grande de la ficha. */ principal?: boolean }) {
  const router = useRouter()
  const [enviando, empezar] = useTransition()
  const { texto, correr, exito } = PASOS[paso]
  return (
    <Button
      variant={principal ? 'default' : 'secondary'}
      className={principal ? 'emp-cta' : undefined}
      disabled={enviando}
      aria-busy={enviando}
      aria-label={`${texto}, pedido ${codigo}`}
      onClick={() =>
        empezar(async () => {
          const r = await correr(pedidoId).catch(() => ({ ok: false as const, error: 'No se pudo guardar. Revisa tu conexión e intenta de nuevo.' }))
          if (r.ok) toast.success(exito)
          else toast.error(r.error)
          router.refresh()
        })
      }
    >
      {enviando ? <Loader2 className="animate-spin" aria-hidden /> : null}
      {texto}
    </Button>
  )
}
