'use client'

import { useId, useOptimistic, useTransition } from 'react'
import { toast } from 'sonner'
import { Switch } from '@/components/ui/switch'
import { useNotificacionesPush } from '@/hooks/use-notificaciones-push'
import { mostrarGuiaInstalacion, useInstalacion } from '@/lib/pwa/instalacion'
import { pushSoportado } from '@/lib/pwa/push-cliente'
import { guardarAviso, type AvisoPersonal } from '@/modules/cliente/avisosActions'

function Fila({ titulo, nota, encendido, apagado, alCambiar }: { titulo: string; nota?: string; encendido: boolean; apagado?: boolean; alCambiar: (v: boolean) => void }) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="des-x">
        {titulo}
        {nota ? (
          <span id={`${id}-nota`} className="ini-mut">
            {nota}
          </span>
        ) : null}
      </label>
      <Switch id={id} checked={encendido} disabled={apagado} onCheckedChange={alCambiar} aria-describedby={nota ? `${id}-nota` : undefined} />
    </div>
  )
}

function Aviso({ aviso, titulo, encendido }: { aviso: AvisoPersonal; titulo: string; encendido: boolean }) {
  const [ocupado, empezar] = useTransition()
  const [visto, ver] = useOptimistic(encendido)
  return (
    <Fila
      titulo={titulo}
      encendido={visto}
      apagado={ocupado}
      alCambiar={(v) =>
        empezar(async () => {
          ver(v)
          const r = await guardarAviso(aviso, v).catch(() => ({ ok: false as const, error: 'No se pudo guardar. Revisa tu conexión.' }))
          if (!r.ok) toast.error(r.error)
        })
      }
    />
  )
}

/** Los avisos de ESTE teléfono: el interruptor solo se puede mover cuando el navegador lo permite, y si no, se dice por qué. */
function AvisosEnEsteTelefono() {
  const { estado, ocupado, activar, desactivar } = useNotificacionesPush()
  const { esIOS, instalada, esNavegadorSinInstalacionEnIOS } = useInstalacion()
  const titulo = 'Avisos en este teléfono'

  if (estado !== null && esIOS && !instalada && !esNavegadorSinInstalacionEnIOS && !pushSoportado()) {
    return (
      <div>
        <span className="des-x">
          {titulo}
          <span className="ini-mut">En iPhone, instala Membego en tu pantalla de inicio para recibirlos.</span>
        </span>
        <button type="button" className="ini-lnk" onClick={mostrarGuiaInstalacion}>
          Ver cómo instalar
        </button>
      </div>
    )
  }

  const nota =
    estado === null
      ? 'Comprobando…'
      : estado === 'no-soportado'
        ? 'Este navegador no admite avisos fuera de la app.'
        : estado === 'no-configurado'
          ? 'No están disponibles por ahora.'
          : estado === 'bloqueado'
            ? 'Bloqueados en este navegador. Permítelos en los ajustes del sitio.'
            : estado === 'activo'
              ? 'Te avisamos aunque la app esté cerrada'
              : 'Apagados'

  const mover = async (encender: boolean) => {
    if (!encender) return desactivar()
    const r = await activar()
    if (r.ok) toast.success('Avisos activados en este teléfono.')
    else if (r.motivo === 'bloqueado') toast.error('Los avisos están bloqueados en este navegador.')
    else if (r.motivo === 'sin-worker') toast.error('Solo disponible en la versión publicada de Membego.')
    else toast.error('No pudimos activarlos. Inténtalo de nuevo.')
  }

  const sinPoder = estado === null || estado === 'no-soportado' || estado === 'no-configurado' || estado === 'bloqueado'
  return <Fila titulo={titulo} nota={nota} encendido={estado === 'activo'} apagado={ocupado || sinPoder} alCambiar={(v) => void mover(v)} />
}

export function InterruptoresDeAvisos({ avisos }: { avisos: { promos: boolean; recordatorios: boolean } | null }) {
  return (
    <section className="des-c" aria-labelledby="avisos-titulo">
      <h2 id="avisos-titulo">Avisos que quiero recibir</h2>
      <div className="des-interruptores">
        {avisos ? (
          <>
            <Aviso aviso="notifPromos" titulo="Ofertas de tiendas que sigo" encendido={avisos.promos} />
            <Aviso aviso="notifRecordatorios" titulo="Membresías por vencer" encendido={avisos.recordatorios} />
          </>
        ) : null}
        <AvisosEnEsteTelefono />
      </div>
    </section>
  )
}
