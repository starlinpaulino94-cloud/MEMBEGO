'use client'

import Image from 'next/image'
import { cn } from '@/lib/utils'
import { fondoDeFoto, LADO_MUESTRA } from '@/modules/home/fondo-foto'

/** Lo que ya se midió en esta visita: al volver a una pantalla, la foto sale bien desde el principio. */
const medidas = new Map<string, string | null>()

function medir(img: HTMLImageElement): string | null {
  try {
    const lienzo = document.createElement('canvas')
    lienzo.width = lienzo.height = LADO_MUESTRA
    const ctx = lienzo.getContext('2d', { willReadFrequently: true })
    if (!ctx) return null
    ctx.drawImage(img, 0, 0, LADO_MUESTRA, LADO_MUESTRA)
    return fondoDeFoto(ctx.getImageData(0, 0, LADO_MUESTRA, LADO_MUESTRA).data)
  } catch {
    // Una foto que el navegador no deja leer (otro dominio) se queda como una foto normal.
    return null
  }
}

/** Escribe el resultado en la caja de la foto; el dibujo lo pone la hoja de estilos (`[data-fondo]`). */
function aplicar(img: HTMLImageElement, src: string) {
  const caja = img.parentElement
  if (!caja) return
  if (!medidas.has(src)) {
    // Todavía llega: se espera para no enseñarla un instante recortada.
    if (!img.complete || img.naturalWidth === 0) {
      caja.dataset.midiendo = ''
      return
    }
    medidas.set(src, medir(img))
  }
  delete caja.dataset.midiendo
  const color = medidas.get(src)
  if (!color) return
  caja.dataset.fondo = ''
  caja.style.background = color
}

/**
 * LA FOTO DE UN PRODUCTO EN EL DISEÑO NUEVO (la función `foto` de la demo). Si tiene el fondo blanco o transparente se ve completa,
 * con margen y sobre un color suave; las demás llenan su caja. Se detecta sola al cargar: la empresa no marca nada.
 */
export function FotoProducto({
  src,
  nombre,
  sizes,
  className,
  alt = '',
  priority,
}: {
  src: string | null
  /** Para la inicial, cuando no hay foto. */
  nombre: string
  sizes: string
  className?: string
  alt?: string
  priority?: boolean
}) {
  return (
    <span key={src} className={cn('relative block overflow-hidden bg-vibe-niebla', className)}>
      {src ? (
        <Image
          src={src}
          alt={alt}
          fill
          sizes={sizes}
          priority={priority}
          className="object-cover"
          ref={(img) => {
            if (img) aplicar(img, src)
          }}
          onLoad={(e) => aplicar(e.currentTarget, src)}
          onError={(e) => {
            delete e.currentTarget.parentElement?.dataset.midiendo
          }}
        />
      ) : (
        <span aria-hidden className="flex size-full items-center justify-center text-kpi text-vibe-violet">
          {nombre.slice(0, 1).toUpperCase()}
        </span>
      )}
    </span>
  )
}
