import type { Estado } from '@/modules/cliente/ganado-nucleo'

/** «Citas y reservas» del diseño nuevo. Puro: se prueba en `tests/rediseno-citas.test.ts`. */

const ACTIVAS = ['PENDIENTE', 'CONFIRMADA']

/** El servicio sin lo que la app le escribe al lado: el código del cupón y la palabra del canje. */
export function nombreDelServicio(servicio: string | null): string | null {
  const limpio = (servicio ?? '')
    .replace(/[.\s]*Cupón [A-Z0-9-]+\s*$/, '')
    .replace(/^Canje:\s*/, '')
    .trim()
  return limpio || null
}

export function estadoDeCita(estado: string): Estado {
  switch (estado) {
    case 'CONFIRMADA':
      return { texto: 'Confirmada', tono: 'bien' }
    case 'COMPLETADA':
      return { texto: 'Realizada', tono: 'bien' }
    case 'CANCELADA':
      return { texto: 'Cancelada' }
    case 'NO_ASISTIO':
      return { texto: 'No asististe' }
    default:
      return { texto: 'Por confirmar', tono: 'bien' }
  }
}

/** Se puede cancelar mientras siga en pie y no haya empezado. */
export const sigueEnPie = (c: { estado: string; inicio: Date }, ahora: Date): boolean => ACTIVAS.includes(c.estado) && c.inicio > ahora

/** Primero lo que viene, de lo más cercano a lo más lejano; después lo pasado y lo cancelado, de lo más nuevo a lo más viejo. */
export function ordenarCitas<T extends { estado: string; inicio: Date }>(citas: readonly T[], ahora: Date): T[] {
  const vienen = citas.filter((c) => sigueEnPie(c, ahora)).sort((a, b) => a.inicio.getTime() - b.inicio.getTime())
  const resto = citas.filter((c) => !sigueEnPie(c, ahora)).sort((a, b) => b.inicio.getTime() - a.inicio.getTime())
  return [...vienen, ...resto]
}

/** La foto de una cita es la de su servicio en el catálogo: la cita guarda el nombre, y a veces una nota detrás («Corte. Sin barba»). */
export function fotoDelServicio(servicio: string | null, catalogo: readonly { readonly nombre: string; readonly imagen: string | null }[]): string | null {
  if (!servicio) return null
  const suyo = catalogo.filter((p) => servicio === p.nombre || servicio.startsWith(`${p.nombre}. `)).sort((a, b) => b.nombre.length - a.nombre.length)
  return suyo[0]?.imagen ?? null
}
