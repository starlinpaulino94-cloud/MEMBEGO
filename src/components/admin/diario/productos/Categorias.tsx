'use client'

import { useRouter } from 'next/navigation'
import { useTransition } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { DeleteButton } from '@/components/ui/delete-button'
import { borrarCategoria, ponerCategoriaAlProducto, quitarCategoriaDelProducto, quitarVariante } from '@/modules/comercio/producto-acciones'

export function AccionDeCategoria({ itemId, categoria, hacer }: { itemId: string; categoria: { id: string; nombre: string }; hacer: 'quitar' | 'poner' | 'borrar' }) {
  const router = useRouter()
  const [pendiente, empezar] = useTransition()
  if (hacer === 'borrar') {
    return (
      <span className="emp-quitar">
        <DeleteButton
          label={`Borrar la categoría ${categoria.nombre}`}
          title={`¿Borrar la categoría «${categoria.nombre}»?`}
          description="Los productos no se borran: solo pierden esta etiqueta."
          confirmText="Borrar"
          successMessage="Categoría borrada."
          size="default"
          action={async () => {
            const r = await borrarCategoria(categoria.id)
            if (r.error) return { error: r.error }
            router.refresh()
          }}
        >
          Borrar
        </DeleteButton>
      </span>
    )
  }
  const poner = hacer === 'poner'
  return (
    <Button
      type="button"
      variant="secondary"
      disabled={pendiente}
      aria-label={`${poner ? 'Poner' : 'Quitar'} la categoría ${categoria.nombre}`}
      onClick={() =>
        empezar(async () => {
          const r = await (poner ? ponerCategoriaAlProducto : quitarCategoriaDelProducto)(itemId, categoria.id)
          if (r.error) return void toast.error(r.error)
          toast.success(poner ? 'Categoría puesta.' : 'Categoría quitada de este producto.')
          router.refresh()
        })
      }
    >
      {poner ? 'Poner' : 'Quitar'}
    </Button>
  )
}

export function QuitarVariante({ id, nombre, volver }: { id: string; nombre: string; volver: string }) {
  const router = useRouter()
  return (
    <div className="emp-acciones emp-quitar">
      <DeleteButton
        label={`Quitar la variante ${nombre}`}
        title={`¿Quitar la variante «${nombre}»?`}
        description="Si ya tiene movimientos de inventario no se puede quitar: márcala como descontinuada."
        confirmText="Quitar variante"
        successMessage="Variante quitada."
        size="default"
        action={async () => {
          const r = await quitarVariante(id)
          if (r.error) return { error: r.error }
          router.push(volver)
          router.refresh()
        }}
      >
        Quitar variante
      </DeleteButton>
    </div>
  )
}
