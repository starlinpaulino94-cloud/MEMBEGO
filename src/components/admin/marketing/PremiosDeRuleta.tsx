'use client'

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { cuantoSale } from '@/modules/admin/marketing/nucleo'
import { actualizarRuletaPremio, cambiarActivoRuletaPremio } from '@/modules/gamificacion/ruletaActions'

interface Premio {
  id: string
  nombre: string
  tipo: string
  promocionId: string | null
  peso: number
  color: string | null
  orden: number
  activo: boolean
}

/** La lista de la demo: cada premio con cuánto sale, sus dos botones y su interruptor. Lo que se cambia se guarda al momento. */
export function PremiosDeRuleta({ premios }: { premios: readonly Premio[] }) {
  const router = useRouter()
  const [ocupado, empezar] = useTransition()
  const total = premios.reduce((s, p) => s + (p.activo ? p.peso : 0), 0)
  const hacer = (accion: () => Promise<string | undefined>) =>
    empezar(async () => {
      const error = await accion().catch(() => 'No se pudo guardar. Intenta de nuevo.')
      if (error) toast.error(error)
      else router.refresh()
    })
  const pesar = (p: Premio, peso: number) =>
    hacer(async () => {
      const f = new FormData()
      for (const [k, v] of Object.entries({ id: p.id, nombre: p.nombre, tipo: p.tipo, promocionId: p.promocionId ?? '', color: p.color ?? '', orden: p.orden, probabilidad: peso })) f.set(k, String(v))
      return (await actualizarRuletaPremio({}, f)).error
    })
  return (
    <ul>
      {premios.map((p) => (
        <li key={p.id} className="emp-li">
          <i className="emp-muestra" style={p.color ? { background: p.color } : undefined} aria-hidden />
          <span>
            <b>{p.nombre}</b>
            <small>{cuantoSale(p.peso, p.activo, total)}</small>
          </span>
          <Button variant="secondary" size="icon" aria-label={`Que salga menos ${p.nombre}`} disabled={ocupado || p.peso <= 1} onClick={() => pesar(p, p.peso - 1)}>
            <span aria-hidden>−</span>
          </Button>
          <Button variant="secondary" size="icon" aria-label={`Que salga más ${p.nombre}`} disabled={ocupado} onClick={() => pesar(p, p.peso + 1)}>
            <span aria-hidden>+</span>
          </Button>
          <Switch aria-label={`${p.nombre} encendido`} checked={p.activo} disabled={ocupado} onCheckedChange={(v) => hacer(async () => ((await cambiarActivoRuletaPremio(p.id, v)).ok ? undefined : 'No se pudo cambiar. Intenta de nuevo.'))} />
        </li>
      ))}
    </ul>
  )
}
