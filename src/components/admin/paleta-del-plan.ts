import type { ColorDePaleta } from '@/components/ui/selector-color'
import { contrasteDeMarca, normalizeCompanyBrandColor, paletaDeMarca } from '@/lib/company-branding'

// En su propio archivo: «PlanCampos» trae la subida de fotos, y quien solo elige un color no debe descargarla.

/** La paleta cerrada y, si el plan ya tenía un color que no está en ella, ese color primero, para que guardar no lo pierda. */
export function paletaDelPlan(actual: string): ColorDePaleta[] {
  const base = paletaDeMarca()
  const color = normalizeCompanyBrandColor(actual)
  if (color && !base.some((c) => c.valor === color)) {
    return [{ valor: color, nombre: 'Color actual', ...contrasteDeMarca(color) }, ...base]
  }
  return base
}
