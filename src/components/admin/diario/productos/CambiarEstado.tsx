'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { DestacarEnInicio } from '@/components/admin/destacar-a-demanda'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Switch } from '@/components/ui/switch'
import { cambiarEstadoItemCatalogo } from '@/modules/catalog/actions'
import type { EstadoDeItem } from '@/modules/catalog/producto-nuevo'

const AVISO: Record<EstadoDeItem, string> = {
  ACTIVE: 'Publicado.',
  PAUSED: 'Pausado: ya no se ve en tu tienda.',
  ARCHIVED: 'Archivado.',
  DRAFT: 'Restaurado como borrador.',
}

function useEstado(id: string) {
  const router = useRouter()
  const [pendiente, empezar] = useTransition()
  const [destacar, setDestacar] = useState(false)
  const ir = (estado: EstadoDeItem) =>
    empezar(async () => {
      const r = await cambiarEstadoItemCatalogo(id, estado)
      if (!r.ok) return void toast.error(r.error)
      toast.success(AVISO[estado])
      if (estado === 'ACTIVE') setDestacar(true)
      router.refresh()
    })
  const pregunta = destacar ? <DestacarEnInicio origen="CATALOGO" id={id} abierto alCerrar={() => setDestacar(false)} /> : null
  return { ir, pendiente, pregunta }
}

export function CambiarEstado({ id, nombre, estado, texto, principal, archivar }: { id: string; nombre: string; estado: EstadoDeItem; texto: string; principal?: boolean; archivar?: boolean }) {
  const { ir, pendiente, pregunta } = useEstado(id)
  const [abierto, setAbierto] = useState(false)
  return (
    <>
      <Button
        type="button"
        variant={archivar ? 'link' : principal ? 'default' : 'secondary'}
        className={archivar ? 'emp-peligro' : undefined}
        disabled={pendiente}
        aria-label={`${texto}: ${nombre}`}
        onClick={() => (archivar ? setAbierto(true) : ir(estado))}
      >
        {texto}
      </Button>
      {archivar ? (
        <ConfirmDialog
          open={abierto}
          title={`¿Archivar «${nombre}»?`}
          description="Deja de verse. El historial se conserva."
          confirmText="Archivar"
          isDangerous
          onCancel={() => setAbierto(false)}
          onConfirm={() => {
            setAbierto(false)
            ir(estado)
          }}
        />
      ) : null}
      {pregunta}
    </>
  )
}

/** El interruptor «En la tienda»: apagarlo pausa el producto; encenderlo lo vuelve a publicar. */
export function EnLaTienda({ id, nombre, puede }: { id: string; nombre: string; puede: boolean }) {
  const { ir, pendiente, pregunta } = useEstado(id)
  return (
    <>
      <Switch checked={!pendiente} disabled={pendiente || !puede} onCheckedChange={() => ir('PAUSED')} aria-label={`Mostrar ${nombre} en la tienda`} />
      {pregunta}
    </>
  )
}

export function BotonDestacar({ id }: { id: string }) {
  const [abierto, setAbierto] = useState(false)
  return (
    <>
      <Button type="button" variant="secondary" onClick={() => setAbierto(true)}>
        Destacar en el inicio
      </Button>
      {abierto ? <DestacarEnInicio origen="CATALOGO" id={id} abierto alCerrar={() => setAbierto(false)} /> : null}
    </>
  )
}
