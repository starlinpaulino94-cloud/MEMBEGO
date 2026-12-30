import { z } from 'zod'
import { HeroSlide } from './esquema'

const SlidesGuardados = z.object({ slides: z.array(HeroSlide).max(3) })

export function leerSlidesEditor(config: unknown) {
  return SlidesGuardados.parse(config).slides.map((slide) => ({
    titulo: slide.titulo,
    subtitulo: slide.subtitulo,
    imagenUrl: slide.imagenUrl ?? '',
    ctaTexto: slide.ctaTexto,
    ctaTipo: slide.ctaDestino.tipo,
    ctaId: slide.ctaDestino.id,
    formato: slide.formato,
    colorPanel: slide.colorPanel,
    mostrarPie: slide.mostrarPie,
    itemIds: slide.itemIds,
    activa: slide.activa,
    fotoSinLetras: slide.fotoSinLetras,
    letrasOscuras: slide.letrasOscuras,
  }))
}

export function fechaEditorialIso(fechaLocal: string): string | null {
  if (!fechaLocal) return null
  return z.coerce.date().parse(fechaLocal).toISOString()
}
