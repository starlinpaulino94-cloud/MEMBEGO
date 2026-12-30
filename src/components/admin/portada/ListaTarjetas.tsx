'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowDown, ArrowUp, ImageOff } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { alternarTarjeta, moverTarjeta, type ResultadoTarjeta } from '@/modules/home/tarjetas-portada-acciones'

export interface FilaDeTarjeta {
  id: string
  titulo: string
  linea: string
  foto: string
  activa: boolean
  /** Por qué hoy no sale aunque esté encendida (fechas, destino retirado). */
  aviso: string | null
}

/** «Tarjetas de portada», como en la demo: foto pequeña, título, línea y su interruptor. */
export function ListaTarjetas({ filas }: { filas: readonly FilaDeTarjeta[] }) {
  const router = useRouter()
  const [ocupado, empezar] = useTransition()
  const hacer = (accion: () => Promise<ResultadoTarjeta>) =>
    empezar(async () => {
      const r = await accion()
      if (!r.ok) toast.error(r.error)
      else router.refresh()
    })

  if (filas.length === 0) return <p className="text-small">Todavía no tienes tarjetas en la portada.</p>
  return (
    <ul className="divide-y divide-border">
      {filas.map((f, i) => (
        <li key={f.id} className="flex items-center gap-1 py-3 sm:gap-3">
          <Link href={`/admin/personalizacion/portada/${f.id}`} className="flex min-w-0 flex-1 items-center gap-3">
            <span className="relative block size-14 shrink-0 overflow-hidden rounded-xl bg-muted">
              <Image src={f.foto} alt="" fill sizes="56px" className="object-cover" />
            </span>
            <span className="min-w-0">
              <span className="line-clamp-2 text-sm font-semibold">{f.titulo}</span>
              <span className="block truncate text-small text-muted-foreground">{f.linea}</span>
              {f.aviso ? (
                <span className="mt-0.5 flex items-center gap-1 text-small font-medium">
                  <ImageOff className="size-3.5" aria-hidden />
                  {f.aviso}
                </span>
              ) : null}
            </span>
          </Link>
          <Button variant="ghost" size="icon-sm" aria-label={`Subir ${f.titulo}`} disabled={ocupado || i === 0} onClick={() => hacer(() => moverTarjeta(f.id, 'arriba'))}>
            <ArrowUp className="size-4" aria-hidden />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label={`Bajar ${f.titulo}`} disabled={ocupado || i === filas.length - 1} onClick={() => hacer(() => moverTarjeta(f.id, 'abajo'))}>
            <ArrowDown className="size-4" aria-hidden />
          </Button>
          <Switch aria-label={`Mostrar ${f.titulo}`} checked={f.activa} disabled={ocupado} onCheckedChange={(v) => hacer(() => alternarTarjeta(f.id, v))} />
        </li>
      ))}
    </ul>
  )
}
