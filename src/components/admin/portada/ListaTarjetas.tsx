'use client'

import Link from 'next/link'
import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowDown, ArrowUp } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { FotoProducto } from '@/components/cliente/inicio-nuevo/FotoProducto'
import { tarjetaDePortada } from '@/components/admin/marketing/rutas'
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

  if (filas.length === 0) return <p className="emp-mut">Todavía no tienes tarjetas en la portada.</p>
  return (
    <ul>
      {filas.map((f, i) => (
        <li key={f.id} className="emp-li emp-persona">
          <FotoProducto src={f.foto} nombre="" sizes="49px" className="emp-mini" />
          <span>
            <Link href={tarjetaDePortada(f.id)}>
              <b>{f.titulo}</b>
            </Link>
            <small>{f.linea}</small>
            {f.aviso ? <small>{f.aviso}</small> : null}
          </span>
          <Button variant="secondary" size="icon" aria-label={`Subir ${f.titulo}`} disabled={ocupado || i === 0} onClick={() => hacer(() => moverTarjeta(f.id, 'arriba'))}>
            <ArrowUp aria-hidden />
          </Button>
          <Button variant="secondary" size="icon" aria-label={`Bajar ${f.titulo}`} disabled={ocupado || i === filas.length - 1} onClick={() => hacer(() => moverTarjeta(f.id, 'abajo'))}>
            <ArrowDown aria-hidden />
          </Button>
          <Switch aria-label={`Mostrar ${f.titulo}`} checked={f.activa} disabled={ocupado} onCheckedChange={(v) => hacer(() => alternarTarjeta(f.id, v))} />
        </li>
      ))}
    </ul>
  )
}
