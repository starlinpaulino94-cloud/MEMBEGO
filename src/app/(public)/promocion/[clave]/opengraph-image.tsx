import { OG_SIZE } from '@/lib/share/og'
import { imagenOgDePromocion } from '@/lib/share/og-promocion'

// Fase E8 · Imagen dinámica de vista previa (Open Graph / Twitter Card) por
// promoción. Se sirve como <ruta>/opengraph-image y Next la referencia sola
// desde la metadata de page.tsx. La tarjeta en sí se genera en
// `@/lib/share/og-promocion` (la comparte con la vista previa del panel).
export const runtime = 'nodejs'
export const revalidate = 3600
export const alt = 'Vista previa de promoción en MembeGo'
// El tamaño lo manda `OG_SIZE`: tres literales iguales se separan al primer
// cambio, y entonces cada enlace se comparte con una resolución distinta.
export const size = OG_SIZE
export const contentType = 'image/png'

export default async function Image({ params }: { params: Promise<{ clave: string }> }) {
  const { clave } = await params
  return imagenOgDePromocion(clave)
}
