'use client'

import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { Gift, Loader2 } from 'lucide-react'
import { guardarBienvenidaPlataforma } from '@/modules/superadmin/bienvenidaPlataformaActions'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'

export interface PromoOpcion {
  id: string
  titulo: string
  empresa: string
}

/**
 * Elegir la promoción que recibe todo el que abre su cuenta en MEMBEGO y
 * encender o pausar el regalo. Pausar NO borra la elección.
 */
export function BienvenidaPlataformaForm({
  promociones,
  inicial,
}: {
  promociones: PromoOpcion[]
  inicial: { promocionId: string | null; activa: boolean }
}) {
  const [promocionId, setPromocionId] = useState(inicial.promocionId ?? '')
  const [activa, setActiva] = useState(inicial.activa)
  const [pending, startTransition] = useTransition()

  function guardar() {
    startTransition(async () => {
      const res = await guardarBienvenidaPlataforma({ promocionId: promocionId || null, activa })
      if (res.error) toast.error(res.error)
      else toast.success(activa ? 'Regalo de bienvenida activado.' : 'Guardado (en pausa).')
    })
  }

  return (
    <div className="space-y-5 rounded-2xl border border-border/70 bg-card p-5">
      <div className="space-y-2">
        <Label htmlFor="promo-bienvenida">Promoción que se regala</Label>
        <select
          id="promo-bienvenida"
          value={promocionId}
          onChange={(e) => setPromocionId(e.target.value)}
          className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm"
        >
          <option value="">— Ninguna —</option>
          {promociones.map((p) => (
            <option key={p.id} value={p.id}>
              {p.titulo} · {p.empresa}
            </option>
          ))}
        </select>
        <p className="text-xs text-muted-foreground">
          Se canjea en la empresa dueña de la promoción. No importa si tiene precio, fechas de venta,
          stock o límite por cliente: el regalo no tiene reglas de promoción y se entrega sin pagar.
          Su única condición es que sea la primera vez que la persona abre su cuenta. Si el negocio
          trabaja con vehículos, la persona registra el suyo para adquirirla y usarla.
        </p>
      </div>

      <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border p-4">
        <input
          type="checkbox"
          checked={activa}
          onChange={(e) => setActiva(e.target.checked)}
          className="mt-0.5 h-4 w-4"
        />
        <span>
          <span className="block text-sm font-bold text-foreground">Entregar a cada cuenta nueva</span>
          <span className="block text-xs text-muted-foreground">
            Solo a quien abre su cuenta en MEMBEGO a partir de ahora. A los clientes que ya existen
            no se les entrega.
          </span>
        </span>
      </label>

      <Button type="button" onClick={guardar} disabled={pending} className="gap-1.5">
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Gift className="h-4 w-4" />}
        Guardar
      </Button>
    </div>
  )
}
