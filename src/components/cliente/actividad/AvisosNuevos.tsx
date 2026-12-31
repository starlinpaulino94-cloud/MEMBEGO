'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState, useTransition, type ReactNode } from 'react'
import { ChevronRight, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Hoja } from '@/components/cliente/carrito/Hojas'
import { Vacio } from '@/components/cliente/descubrir/ExplorarNuevo'
import { Titulo } from '@/components/cliente/descubrir/Titulo'
import { Button } from '@/components/ui/button'
import { eliminarNotificacion, eliminarTodasNotificaciones, marcarTodasLeidas } from '@/modules/notificaciones/actions'

export interface AvisoVisto {
  readonly id: string
  readonly titulo: string
  readonly mensaje: string
  readonly href: string | null
  readonly leida: boolean
  /** «Hoy, 9:40 a. m.»: se calcula en el servidor para que no cambie al cargar. */
  readonly cuando: string
}

/**
 * «Avisos» de la demo. Tocar uno abre su texto completo: ahí se va a donde lleva y se elimina ese solo. El bote de arriba los elimina
 * todos, y antes lo pregunta. Abrir la pantalla ES leerlos: los nuevos conservan su punto mientras dure la visita.
 */
export function AvisosNuevos({ avisos, children }: { avisos: readonly AvisoVisto[] | null; children?: ReactNode }) {
  const router = useRouter()
  const [ocupado, empezar] = useTransition()
  const [quitados, setQuitados] = useState<ReadonlySet<string>>(new Set())
  const [nuevos] = useState<ReadonlySet<string>>(() => new Set(avisos?.filter((a) => !a.leida).map((a) => a.id)))
  const [abierto, setAbierto] = useState<AvisoVisto | null>(null)
  const [todos, setTodos] = useState(false)
  const haySinLeer = avisos?.some((a) => !a.leida) ?? false
  useEffect(() => {
    if (!haySinLeer) return
    // Si falla, el número de la campana se queda y se intenta otra vez en la próxima visita.
    marcarTodasLeidas().then(() => router.refresh()).catch(() => undefined)
  }, [haySinLeer, router])

  const visibles = avisos?.filter((a) => !quitados.has(a.id)) ?? []
  const quitar = (ids: readonly string[], accion: () => Promise<{ ok: boolean }>, exito: string) =>
    empezar(async () => {
      const r = await accion().catch(() => ({ ok: false }))
      if (!r.ok) {
        toast.error('No se pudo eliminar. Inténtalo de nuevo.')
        return
      }
      setQuitados((antes) => new Set([...antes, ...ids]))
      setAbierto(null)
      setTodos(false)
      toast.success(exito)
      router.refresh()
    })

  return (
    <div className="ini des cue" data-sin-encabezado="avisos">
      <Titulo
        texto="Avisos"
        volver="/cliente/menu"
        accion={
          visibles.length > 0 ? (
            <button type="button" className="des-ico act-bote" aria-label="Eliminar todos los avisos" data-testid="mis-avisos-eliminar-todos" onClick={() => setTodos(true)}>
              <Trash2 aria-hidden />
            </button>
          ) : null
        }
      />
      <div className="des-pad">
        {avisos === null ? <p className="des-aviso des-amarillo">No pudimos cargar tus avisos. Vuelve a abrir esta pantalla en un momento.</p> : null}
        {avisos && visibles.length === 0 ? <Vacio texto="No tienes avisos" /> : null}
        {visibles.length > 0 ? (
          <ul className="des-c act-lista" aria-label="Tus avisos" data-testid="mis-avisos">
            {visibles.map((a) => (
              <li key={a.id}>
                <button type="button" className="act-fila" data-testid={`aviso-${a.id}`} onClick={() => setAbierto(a)}>
                  <i className="act-punto" data-nuevo={!a.leida || nuevos.has(a.id) ? '' : undefined} aria-hidden />
                  <span className="des-x">
                    <b>{a.titulo}</b>
                    <span className="ini-mut">{a.cuando}</span>
                  </span>
                  <ChevronRight className="des-flecha" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      {children}

      {abierto ? (
        <Hoja titulo={abierto.titulo} cerrar={() => setAbierto(null)}>
          <p className="ini-mut">{abierto.cuando}</p>
          <p className="act-mensaje">{abierto.mensaje}</p>
          {abierto.href ? (
            <Link href={abierto.href} className="des-cta">
              Abrir
            </Link>
          ) : null}
          <Button className="des-cta car-rojo" loading={ocupado} disabled={ocupado} onClick={() => quitar([abierto.id], () => eliminarNotificacion(abierto.id), 'Aviso eliminado')}>
            Eliminar aviso
          </Button>
        </Hoja>
      ) : null}
      {todos ? (
        <Hoja titulo="¿Eliminar todos tus avisos?" cerrar={() => setTodos(false)}>
          <Button className="des-cta car-rojo" loading={ocupado} disabled={ocupado} data-testid="mis-avisos-confirmar-todos" onClick={() => quitar(visibles.map((a) => a.id), eliminarTodasNotificaciones, 'Avisos eliminados')}>
            Sí, eliminar
          </Button>
          <Button className="des-cta des-claro" disabled={ocupado} onClick={() => setTodos(false)}>
            No, dejarlos
          </Button>
        </Hoja>
      ) : null}
    </div>
  )
}
