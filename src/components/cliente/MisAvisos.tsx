'use client'

import { useEffect, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { AlertCircle, BadgeCheck, Bell, Gift, Info, Trash2, X, XCircle } from 'lucide-react'
import { toast } from 'sonner'
import type { NotifTipo } from '@prisma/client'
import { Button } from '@/components/ui/button'
import { eliminarNotificacion, eliminarTodasNotificaciones, marcarTodasLeidas } from '@/modules/notificaciones/actions'

/**
 * LOS AVISOS DE LA PERSONA, en su propia pantalla.
 *
 * ────────────────────────────────────────────────────────────────────────────
 * EL AGUJERO QUE ESTO CIERRA (lo encontró el recorrido G del Slice 9)
 *
 * El Slice 9 existía, entre otras cosas, para que confirmar un pago avisara al
 * cliente: hasta entonces no avisaba a nadie. Y el aviso se escribía —tabla
 * `notificaciones`, con su clave de deduplicación y todo— pero **el área de
 * cliente no lo mostraba en ninguna parte**.
 *
 * La campana de `CustomerShell` lleva a Novedades, que es el muro social de las
 * empresas que sigues: promociones, eventos, noticias. Eso no es lo mismo que
 * «tu compra está confirmada» o «tu beneficio vence en tres días», que son
 * cosas tuyas y no de un comercio. El `NotificationBell` desplegable sí lee
 * esta tabla, pero vive en `AppHeader`, que es la cabecera de admin y
 * superadmin: un cliente nunca la ve.
 *
 * Resultado: un aviso escrito, entregado, marcado DELIVERED… e invisible. Era
 * exactamente «marcar una funcionalidad como completada porque existe el
 * código».
 *
 * ────────────────────────────────────────────────────────────────────────────
 * POR QUÉ AQUÍ Y NO EN UNA PANTALLA NUEVA
 *
 * La campana ya significa «avisos» y ya tiene destino. Lo que faltaba no era
 * una ruta: era que ese destino mostrara también lo que es TUYO, y arriba,
 * antes del muro de las empresas. Añadir una quinta pestaña al dock habría
 * cambiado la navegación del rediseño por un problema que no era de
 * navegación.
 */

export interface AvisoPropio {
  id: string
  tipo: NotifTipo
  titulo: string
  mensaje: string
  href: string | null
  leida: boolean
  createdAt: Date
}

const ICONO: Partial<Record<NotifTipo, { icon: typeof Bell; cls: string }>> = {
  PAGO_APROBADO: { icon: BadgeCheck, cls: 'bg-success/10 text-success' },
  PAGO_RECHAZADO: { icon: XCircle, cls: 'bg-destructive/10 text-destructive' },
  MEMBRESIA_ACTIVADA: { icon: BadgeCheck, cls: 'bg-success/10 text-success' },
  MEMBRESIA_POR_VENCER: { icon: AlertCircle, cls: 'bg-warning/10 text-warning' },
  RECOMPENSA_REFERIDO: { icon: Gift, cls: 'bg-primary/10 text-primary' },
  PROMOCION_NUEVA: { icon: Gift, cls: 'bg-primary/10 text-primary' },
  IDENTIDAD_VERIFICADA: { icon: BadgeCheck, cls: 'bg-success/10 text-success' },
  IDENTIDAD_RECHAZADA: { icon: XCircle, cls: 'bg-destructive/10 text-destructive' },
  IDENTIDAD_EN_REVISION: { icon: Info, cls: 'bg-info/10 text-info' },
  IDENTIDAD_REPETIR: { icon: AlertCircle, cls: 'bg-warning/10 text-warning' },
}
const POR_DEFECTO = { icon: Info, cls: 'bg-muted text-muted-foreground' }

function cuando(d: Date): string {
  const min = Math.floor((Date.now() - d.getTime()) / 60_000)
  if (min < 1) return 'ahora'
  if (min < 60) return `hace ${min} min`
  const h = Math.floor(min / 60)
  if (h < 24) return `hace ${h} h`
  const dias = Math.floor(h / 24)
  return dias === 1 ? 'ayer' : `hace ${dias} días`
}

export function MisAvisos({ avisos }: { avisos: AvisoPropio[] }) {
  const router = useRouter()
  const [pendiente, empezar] = useTransition()
  // Lo ya eliminado desaparece al instante; el servidor lo confirma y `refresh` lo asienta.
  const [quitados, setQuitados] = useState<ReadonlySet<string>>(new Set())
  const [confirmando, setConfirmando] = useState(false)

  // Abrir esta pantalla ES leer los avisos: sin esto el número de la campana no bajaba nunca, porque el cliente web no
  // tenía ninguna forma de marcarlos. Los que llegaron sin leer siguen resaltados mientras dure la visita.
  const [nuevos] = useState<ReadonlySet<string>>(() => new Set(avisos.filter((a) => !a.leida).map((a) => a.id)))
  const haySinLeer = avisos.some((a) => !a.leida)
  useEffect(() => {
    if (!haySinLeer) return
    marcarTodasLeidas()
      .then(() => router.refresh())
      // Si falla, el número se queda y se vuelve a intentar en la próxima visita.
      .catch(() => {})
  }, [haySinLeer, router])

  const visibles = avisos.filter((a) => !quitados.has(a.id))
  if (visibles.length === 0) return null
  const resaltado = (a: AvisoPropio) => !a.leida || nuevos.has(a.id)
  const sinLeer = visibles.filter(resaltado).length

  function eliminar(id: string) {
    empezar(async () => {
      const r = await eliminarNotificacion(id)
      if (!r.ok) {
        toast.error('No se pudo eliminar el aviso. Inténtalo de nuevo.')
        return
      }
      setQuitados((prev) => new Set(prev).add(id))
      router.refresh()
    })
  }

  function eliminarTodos() {
    empezar(async () => {
      const r = await eliminarTodasNotificaciones()
      setConfirmando(false)
      if (!r.ok) {
        toast.error('No se pudieron eliminar tus avisos. Inténtalo de nuevo.')
        return
      }
      setQuitados(new Set(avisos.map((a) => a.id)))
      toast.success('Avisos eliminados.')
      router.refresh()
    })
  }

  return (
    <section className="mb-6" aria-labelledby="titulo-mis-avisos" data-testid="mis-avisos">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 id="titulo-mis-avisos" className="text-label-lg font-semibold text-foreground">
            Tus avisos
          </h2>
          {sinLeer > 0 && (
            <span className="rounded-full bg-destructive px-2 py-0.5 text-[12px] font-bold leading-none text-white" data-testid="mis-avisos-sin-leer">
              {sinLeer} sin leer
            </span>
          )}
        </div>
        {confirmando ? (
          <div className="flex items-center gap-2" role="group" aria-label="Confirmar eliminar todos los avisos">
            <span className="text-small text-muted-foreground">¿Eliminar todos?</span>
            <Button type="button" variant="destructive" size="sm" disabled={pendiente} onClick={eliminarTodos} data-testid="mis-avisos-confirmar-todos">
              Sí, eliminar
            </Button>
            <Button type="button" variant="ghost" size="sm" disabled={pendiente} onClick={() => setConfirmando(false)}>
              Cancelar
            </Button>
          </div>
        ) : (
          <Button type="button" variant="ghost" size="sm" disabled={pendiente} onClick={() => setConfirmando(true)} data-testid="mis-avisos-eliminar-todos">
            <Trash2 className="size-4" aria-hidden /> Eliminar todos
          </Button>
        )}
      </div>

      <ul className="divide-y divide-border/40 overflow-hidden rounded-xl border border-border/60 bg-card">
        {visibles.map((a) => {
          const { icon: Icon, cls } = ICONO[a.tipo] ?? POR_DEFECTO
          // Un aviso sin destino no se envuelve en un enlace: un enlace que no
          // lleva a ningún sitio es peor que ningún enlace.
          const cuerpo = (
            <div className="flex items-start gap-3 py-3 pl-4 pr-12">
              <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${cls}`}>
                <Icon className="h-4 w-4" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p className={`text-sm ${resaltado(a) ? 'font-semibold text-foreground' : 'font-medium text-muted-foreground'}`}>
                    {a.titulo}
                  </p>
                  <span className="shrink-0 text-xs text-muted-foreground/70">{cuando(a.createdAt)}</span>
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">{a.mensaje}</p>
              </div>
            </div>
          )
          return (
            <li key={a.id} className={`relative ${resaltado(a) ? 'bg-info/5' : ''}`} data-testid={`aviso-${a.id}`}>
              {a.href ? (
                <Link href={a.href} className="block transition hover:bg-muted/50">
                  {cuerpo}
                </Link>
              ) : (
                cuerpo
              )}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="absolute right-2 top-2 size-8 text-muted-foreground hover:text-foreground"
                aria-label={`Eliminar aviso: ${a.titulo}`}
                disabled={pendiente}
                onClick={() => eliminar(a.id)}
              >
                <X className="size-4" aria-hidden />
              </Button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
