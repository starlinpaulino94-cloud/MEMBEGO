'use client'

import { useActionState, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { actualizarMiNombre, type CuentaActionState } from '@/modules/auth/cuentaActions'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

/** El nombre de la persona, con su botón «Cambiar»: se edita en el sitio y se guarda por la acción de la cuenta. */
export function NombreForm({ nombre }: { nombre: string | null }) {
  const [editando, setEditando] = useState(false)
  const [estado, accion, pendiente] = useActionState<CuentaActionState, FormData>(async (prev, datos) => {
    const r = await actualizarMiNombre(prev, datos)
    if (r.ok) setEditando(false)
    return r
  }, {})

  if (!editando) {
    return (
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 truncate text-sm font-medium text-foreground" data-testid="cuenta-nombre">
          {nombre ?? 'Sin nombre'}
        </p>
        <Button type="button" variant="outline" size="sm" onClick={() => setEditando(true)}>
          Cambiar
        </Button>
      </div>
    )
  }
  return (
    <form action={accion} className="space-y-2">
      <div className="flex items-center gap-2">
        <Input name="nombre" defaultValue={nombre ?? ''} maxLength={80} autoFocus required aria-label="Tu nombre" />
        <Button type="submit" size="sm" disabled={pendiente}>
          {pendiente ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : 'Guardar'}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => setEditando(false)}>
          Cancelar
        </Button>
      </div>
      {estado.error ? <p className="text-sm text-destructive" role="alert">{estado.error}</p> : null}
    </form>
  )
}
