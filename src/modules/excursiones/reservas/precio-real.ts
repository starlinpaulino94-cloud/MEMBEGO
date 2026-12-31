import 'server-only'
import { sinEmpresa } from '@/lib/tenant'
import { excursionPorId } from '@/modules/excursiones/catalogo/public-queries'
import { cuentaDeExcursion, precioDeSalida, type PrecioDeSalida } from '@/modules/excursiones/pantalla-nueva'

/**
 * LO QUE CUESTA HOY una excursión del carrito, con su impuesto. El carrito vive en el teléfono y solo recuerda el precio por persona de cuando
 * se eligió, sin impuesto: por eso el total que se enseña antes de reservar sale de aquí.
 */
export interface SalidaPedida {
  readonly excursionId: string
  readonly varianteId: string
  readonly fecha: string
  readonly hora: string
}
export type PrecioReal = ({ readonly ok: true; readonly cupo: number } & PrecioDeSalida) | { readonly ok: false; readonly error: string }

export async function precioReal(p: SalidaPedida): Promise<PrecioReal> {
  const dueno = await sinEmpresa('excursiones: de qué negocio es la excursión del carrito', (tx) => tx.excursion.findUnique({ where: { id: p.excursionId }, select: { companyId: true } }))
  const exc = dueno ? await excursionPorId(dueno.companyId, p.excursionId) : null
  const variante = exc?.variantes.find((v) => v.id === p.varianteId)
  if (!exc || !variante) return { ok: false, error: 'Ya no se ofrece' }
  const hora = p.hora.slice(0, 5)
  const salida = exc.proximasSalidas.find((s) => s.fecha === p.fecha.slice(0, 10) && s.horaSalida.slice(0, 5) === hora)
  if (!salida || salida.agotada || salida.fechaPasada || salida.cupoDisponible <= 0) return { ok: false, error: 'Esa salida ya no tiene cupo' }
  const precio = precioDeSalida({ precioAdulto: Number(variante.precioAdulto), precioNino: variante.precioNino === null ? null : Number(variante.precioNino), preciosDinamicos: variante.preciosDinamicos }, { fecha: p.fecha, hora }, exc.impuestoPct === null ? null : Number(exc.impuestoPct))
  return { ok: true, cupo: salida.cupoDisponible, ...precio }
}

/** `null` = lo que la persona vio sigue siendo verdad. Solo mira lo que dice qué total vio: el diseño de siempre no lo manda. */
export async function problemaDeLoVisto(items: readonly (Omit<SalidaPedida, 'hora'> & { horaSalida: string; adultos: number; ninos: number; totalVisto?: number })[]): Promise<string | null> {
  for (const i of items) {
    if (i.totalVisto === undefined) continue
    const p = await precioReal({ ...i, hora: i.horaSalida })
    if (!p.ok) return `${p.error}. Elige otra salida.`
    if (i.adultos + i.ninos > p.cupo) return p.cupo === 1 ? 'Queda 1 cupo en esa salida.' : `Quedan ${p.cupo} cupos en esa salida.`
    if (Math.abs(cuentaDeExcursion(p, i.adultos, i.ninos).total - i.totalVisto) >= 0.01) return 'El precio cambió. Revisa el total y confirma de nuevo.'
  }
  return null
}
