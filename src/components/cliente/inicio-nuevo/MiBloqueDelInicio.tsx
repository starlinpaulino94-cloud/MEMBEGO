import Link from 'next/link'
import { QrCode } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Foto } from '@/components/cliente/inicio/Modulo'
import { formatDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { MiBloque } from '@/modules/home/inicio-nuevo-datos'
import { FOCO, Seccion } from './Piezas'

/** «Tu membresía» y «Mis negocios». En computadora van lado a lado; sin ninguna de las dos, no se pinta nada. */
export function MiBloqueDelInicio({ membresia, negocios }: MiBloque) {
  if (!membresia && negocios.length === 0) return null
  const juntas = membresia !== null && negocios.length > 0

  return (
    <div className={cn('grid grid-cols-1', juntas && 'lg:grid-cols-[2fr_3fr] lg:gap-x-6')}>
      {membresia ? (
        <Seccion id="inicio-membresia" titulo="Tu membresía" enlace={{ href: '/mis-membresias', texto: 'Ver todas' }}>
          <div className={cn('relative isolate flex min-h-40 flex-1 flex-col items-start overflow-hidden rounded-(--rd-radio-tarjeta) bg-primary p-4 text-primary-foreground', !juntas && 'lg:max-w-md')}>
            {membresia.imagen ? (
              <Foto src={membresia.imagen} nombre={membresia.empresa} sizes="(min-width: 1024px) 16rem, 55vw" className="absolute inset-y-0 right-0 -z-10 w-[56%] bg-transparent [clip-path:ellipse(100%_120%_at_100%_50%)]" />
            ) : null}
            <Link href={`/membresia/${membresia.id}`} className={cn('block max-w-[60%] rounded-lg after:absolute after:inset-0', FOCO)}>
              <span className="line-clamp-2 text-h2">{membresia.plan}</span>
              <span className="mt-0.5 line-clamp-1 text-body font-semibold">{membresia.empresa}</span>
            </Link>
            <p className="mt-1.5 max-w-[60%] text-small">
              {membresia.uso}
              {membresia.vence ? (
                <>
                  <br />
                  Vence el {formatDate(membresia.vence, null, { day: 'numeric', month: 'short' })}
                </>
              ) : null}
            </p>
            <div className="mt-auto pt-3">
              <Link href="/cliente/qr" className={cn('relative z-10 flex h-11 items-center gap-2 rounded-full bg-card px-4 text-small font-bold text-primary', FOCO)}>
                <QrCode className="size-[1.125rem]" aria-hidden />
                Mostrar mi QR
              </Link>
            </div>
          </div>
        </Seccion>
      ) : null}

      {negocios.length > 0 ? (
        <Seccion id="inicio-mis-negocios" titulo="Mis negocios" enlace={{ href: '/cliente/empresas', texto: 'Ver todos' }}>
          <ul className="flex flex-1 flex-col gap-2">
            {negocios.map((n) => (
              <li key={n.id} className="flex flex-1">
                <Link href={n.href} className={cn('flex min-h-14 w-full items-center gap-3 rounded-(--rd-radio-tarjeta) bg-card px-3 py-2', FOCO)}>
                  <Foto src={n.logo} nombre={n.nombre} sizes="3rem" className="size-11 shrink-0 rounded-xl" />
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-1 text-body font-bold">{n.nombre}</span>
                    <span className="line-clamp-1 text-caption text-muted-foreground">{n.linea}</span>
                  </span>
                  <Badge variant={n.etiqueta === 'Miembro' ? 'success' : 'secondary'}>{n.etiqueta}</Badge>
                </Link>
              </li>
            ))}
          </ul>
        </Seccion>
      ) : null}
    </div>
  )
}
