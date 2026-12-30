'use client'

import { useRef, useState, useSyncExternalStore } from 'react'
import { Mic } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'

/** Lo mínimo del reconocimiento de voz del navegador (no viene en los tipos del DOM). */
interface Reconocedor {
  lang: string
  interimResults: boolean
  maxAlternatives: number
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
}

function constructorDeVoz(): (new () => Reconocedor) | null {
  const w = window as unknown as { SpeechRecognition?: new () => Reconocedor; webkitSpeechRecognition?: new () => Reconocedor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

const sinSuscripcion = () => () => {}

/**
 * DICTAR LA BÚSQUEDA. Escucha una frase, la escribe en el buscador y lo envía.
 *
 * Usa el reconocimiento del propio navegador; donde no existe, el micrófono no
 * se pinta: un botón que no hace nada es peor que no tenerlo.
 */
export function BotonVoz({ inputId, className }: { inputId: string; className?: string }) {
  const soportado = useSyncExternalStore(sinSuscripcion, () => constructorDeVoz() !== null, () => false)
  const [escuchando, setEscuchando] = useState(false)
  const actual = useRef<Reconocedor | null>(null)

  if (!soportado) return null

  const alternar = () => {
    if (escuchando) {
      actual.current?.stop()
      return
    }
    const Voz = constructorDeVoz()
    if (!Voz) return
    const r = new Voz()
    r.lang = 'es-DO'
    r.interimResults = false
    r.maxAlternatives = 1
    r.onresult = (e) => {
      const texto = e.results[0]?.[0]?.transcript?.trim()
      const input = document.getElementById(inputId) as HTMLInputElement | null
      if (!texto || !input) return
      input.value = texto.replace(/[.。]$/, '')
      input.form?.requestSubmit()
    }
    r.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        toast.error('Permite el micrófono en tu navegador para buscar hablando.')
      } else if (e.error !== 'aborted') {
        toast.error('No te escuché. Inténtalo de nuevo o escribe tu búsqueda.')
      }
    }
    r.onend = () => setEscuchando(false)
    actual.current = r
    try {
      r.start()
      setEscuchando(true)
    } catch {
      setEscuchando(false)
    }
  }

  return (
    <button
      type="button"
      onClick={alternar}
      aria-label={escuchando ? 'Dejar de escuchar' : 'Buscar hablando'}
      aria-pressed={escuchando}
      className={cn(
        'flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-vibe-deep outline-none focus-visible:ring-2 focus-visible:ring-vibe-violet',
        className,
        escuchando && 'animate-pulse bg-vibe-chip',
      )}
    >
      <Mic className="h-5 w-5" aria-hidden />
    </button>
  )
}
