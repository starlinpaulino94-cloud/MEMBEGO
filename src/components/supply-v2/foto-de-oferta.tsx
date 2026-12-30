'use client'

import { useRef, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, Trash2, UploadCloud } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { useEditorDeImagen } from '@/components/imagen/useEditorDeImagen'
import { FORMATOS } from '@/lib/imagen/formatos'
import { quitarFotoOfertaAction, subirFotoOfertaAction } from '@/modules/supply-v2/actions-ofertas'
import type { EstadoAccion } from '@/modules/supply-v2/actions-util'

/**
 * MEMBEGO SUPPLY · la foto de una oferta. Se encuadra cuadrada (como se pinta
 * en la tarjeta) y se guarda al momento, aparte del resto del formulario.
 */
export function FotoDeOferta({ offerId, actual }: { offerId: string; actual: string | null }) {
  const [ocupado, empezar] = useTransition()
  const router = useRouter()
  const entrada = useRef<HTMLInputElement>(null)

  function enviar(accion: (fd: FormData) => Promise<EstadoAccion>, archivo?: File) {
    const fd = new FormData()
    fd.set('offerId', offerId)
    if (archivo) fd.set('archivo', archivo)
    empezar(async () => {
      const r = await accion(fd)
      if (r.error) toast.error(r.error)
      else {
        toast.success(r.success)
        router.refresh()
      }
    })
  }

  const { elegir, dialogo } = useEditorDeImagen({
    formato: FORMATOS.promocion,
    alAplicar: (archivo: File) => enviar(subirFotoOfertaAction, archivo),
  })

  return (
    <Card>
      <CardContent className="space-y-3 pt-6">
        <p className="text-sm font-medium">Foto de la oferta</p>
        {actual ? (
          <div className="aspect-square max-w-60 overflow-hidden rounded-xl border border-border">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={actual} alt="Foto de la oferta" className="h-full w-full object-cover" />
          </div>
        ) : (
          <p className="text-caption text-muted-foreground">Sin foto, la oferta se anuncia con un icono.</p>
        )}
        <input
          ref={entrada}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          aria-label="Foto de la oferta"
          onChange={(e) => {
            elegir(e.target.files?.[0])
            e.target.value = ''
          }}
        />
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" className="gap-1.5" disabled={ocupado} onClick={() => entrada.current?.click()}>
            {ocupado ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <UploadCloud className="h-3.5 w-3.5" aria-hidden />}
            {actual ? 'Cambiar foto' : 'Subir foto'}
          </Button>
          {actual && (
            <Button type="button" variant="outline" size="sm" className="gap-1.5 text-destructive hover:text-destructive" disabled={ocupado} onClick={() => enviar(quitarFotoOfertaAction)}>
              <Trash2 className="h-3.5 w-3.5" aria-hidden /> Quitar
            </Button>
          )}
        </div>
        {dialogo}
      </CardContent>
    </Card>
  )
}
