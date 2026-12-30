'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Gift, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { reclamarOferta } from '@/modules/deals/cliente-actions'
import { Button } from '@/components/ui/button'

const campoSelector = 'h-9 w-full rounded-lg border border-input bg-background px-3 text-sm'

interface Props {
  dealId: string
  campaignId?: string
  /** Adónde volver tras iniciar sesión. */
  retorno: string
  sucursales: { id: string; nombre: string }[]
  /** Diseño nuevo: el botón de la demo. */
  nuevo?: boolean
}

/**
 * «Obtener oferta». Funciona sin saber si hay sesión (las páginas públicas son estáticas): si no
 * la hay, la acción lo dice y se manda a la persona a iniciar sesión y volver aquí. Si ya la
 * había obtenido, se le lleva a su pedido (su cupón con el QR).
 */
export function ReclamarOfertaBoton({ dealId, campaignId, retorno, sucursales, nuevo = false }: Props) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [sucursalId, setSucursalId] = useState(sucursales.length === 1 ? sucursales[0].id : '')

  function obtener() {
    if (!sucursalId) {
      toast.error('Elige la sucursal donde la vas a canjear.')
      return
    }
    start(async () => {
      const r = await reclamarOferta({ dealId, sucursalId, campaignId })
      if (!r.ok) {
        if (r.sinSesion) {
          router.push(`/login?redirect=${encodeURIComponent(retorno)}`)
          return
        }
        toast.error(r.error)
        // Falta el vehículo: se registra en ese negocio y se vuelve a la oferta.
        if (r.requiereVehiculo && r.empresaId) {
          router.push(`/cliente/vehiculos/nuevo?empresa=${encodeURIComponent(r.empresaId)}&next=${encodeURIComponent(retorno)}`)
        }
        return
      }
      toast.success(r.repetido ? 'Ya tenías esta oferta: aquí está tu cupón.' : `Oferta obtenida${r.code ? ` (${r.code})` : ''}. Muestra tu QR al canjearla.`)
      router.push(`/cliente/pedidos/${r.pedidoId}`)
    })
  }

  return (
    <div className={nuevo ? 'des-obtener' : 'space-y-2'}>
      {sucursales.length > 1 && (
        <select aria-label="Sucursal donde la canjearás" value={sucursalId} onChange={(e) => setSucursalId(e.target.value)} className={nuevo ? 'des-campo' : campoSelector}>
          <option value="">Elige la sucursal…</option>
          {sucursales.map((s) => (
            <option key={s.id} value={s.id}>
              {s.nombre}
            </option>
          ))}
        </select>
      )}
      <Button type="button" className={nuevo ? 'des-cta' : 'w-full'} disabled={pending} onClick={obtener}>
        {pending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : nuevo ? null : <Gift className="mr-2 h-4 w-4" />}
        Obtener oferta
      </Button>
    </div>
  )
}
