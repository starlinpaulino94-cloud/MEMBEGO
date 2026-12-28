'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { Gift, Clock, CreditCard, Flame, PartyPopper, type LucideIcon } from 'lucide-react'
import type { ExperienciaHero } from '@/modules/experience/engine'
import { AvisoFlotante, CLASE_BOTON_AVISO } from '@/components/system/AvisoFlotante'

const STORAGE_KEY = 'membego_popup_seen'
const VENTANA_MS = 24 * 60 * 60 * 1000 // no repetir el mismo aviso en 24h
const DELAY_MS = 1200 // deja asentar el Inicio
const DURACION_MS = 6000

const ICONO: Record<ExperienciaHero['tipo'], LucideIcon> = {
  BENEFICIO_VENCE: Clock,
  BENEFICIO_LISTO: Gift,
  PAGO_PENDIENTE: CreditCard,
  CAMPANA: Flame,
  REFERIDOS: PartyPopper,
}

/**
 * Un pago a medias se recuerda cada vez que se abre la app (se guarda en la
 * sesión); el resto, como mucho una vez al día.
 */
const almacen = (tipo: ExperienciaHero['tipo']) => (tipo === 'PAGO_PENDIENTE' ? window.sessionStorage : window.localStorage)

function yaVisto(tipo: ExperienciaHero['tipo'], key: string): boolean {
  try {
    const raw = almacen(tipo).getItem(STORAGE_KEY)
    if (!raw) return false
    const map = JSON.parse(raw) as Record<string, number>
    const ts = map[key]
    return typeof ts === 'number' && Date.now() - ts < VENTANA_MS
  } catch {
    return false
  }
}

function marcarVisto(tipo: ExperienciaHero['tipo'], key: string) {
  try {
    const raw = almacen(tipo).getItem(STORAGE_KEY)
    const map = raw ? (JSON.parse(raw) as Record<string, number>) : {}
    map[key] = Date.now()
    almacen(tipo).setItem(STORAGE_KEY, JSON.stringify(map))
  } catch {
    // Sin almacenamiento: el aviso simplemente volverá a salir.
  }
}

/**
 * El aviso del motor de experiencias (un pago a medias, un beneficio que vence…).
 *
 * Era una tarjeta que tapaba la pantalla. Ahora es un aviso flotante que se quita
 * solo: el Inicio no lleva nada pendiente fijo (decisión del dueño, 2026-12-24).
 */
export function PopupInteligente({ candidato }: { candidato: ExperienciaHero | null }) {
  const [visible, setVisible] = useState(false)
  const key = candidato ? `${candidato.tipo}:${candidato.ctaHref}` : null

  useEffect(() => {
    if (!candidato || !key || yaVisto(candidato.tipo, key)) return
    const id = window.setTimeout(() => {
      setVisible(true)
      // Se apunta al enseñarlo: si la persona se va antes de que se quite, ya lo vio.
      marcarVisto(candidato.tipo, key)
    }, DELAY_MS)
    return () => window.clearTimeout(id)
    // Solo al montar: el aviso se decide una vez por carga del Inicio.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!candidato || !visible) return null
  const Icon = ICONO[candidato.tipo]

  // Portal al <body>: dentro del contenido, la transición de página
  // (template.tsx) crea un containing block y el `fixed` se anclaría a la
  // página y no a la pantalla.
  return createPortal(
    <AvisoFlotante
      duracionMs={DURACION_MS}
      onCerrar={() => setVisible(false)}
      etiqueta="Aviso"
      testId="aviso-inicio"
      className="grad-vibe text-white"
    >
      <Icon className="h-6 w-6 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold leading-tight">{candidato.titulo}</span>
        <span className="line-clamp-2 block text-xs text-white/90">{candidato.descripcion}</span>
      </span>
      <Link
        href={candidato.ctaHref}
        onClick={() => setVisible(false)}
        className={CLASE_BOTON_AVISO}
      >
        {candidato.ctaTexto}
      </Link>
    </AvisoFlotante>,
    document.body,
  )
}
