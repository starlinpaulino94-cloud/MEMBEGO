import 'server-only'
import type { ExcursionCardData } from '@/components/public/ExcursionCard'
import { ymdEnTz } from '@/modules/citas/disponibilidad'
import { rutaDeExcursion } from '@/modules/comercio/rutas'
import { fraseDeSalidas, saleEstaSemana, type ExcursionDeLista } from './pantalla-nueva'

export const hoyDeLaPlataforma = (): string => ymdEnTz(new Date(), 'America/Santo_Domingo')

/** Las tarjetas de «Excursiones». `retorno` es el enlace del vendedor, que viaja hasta la ficha para que la venta sea suya. */
export function excursionesParaLista(excursiones: readonly ExcursionCardData[], retorno?: string): ExcursionDeLista[] {
  const hoy = hoyDeLaPlataforma()
  return [...new Map(excursiones.map((e) => [e.id, e])).values()].flatMap((e) =>
    e.empresa?.slug
      ? [
          {
            id: e.id,
            nombre: e.nombre,
            href: `${rutaDeExcursion('app', e.empresa.slug, e.slug)}${retorno ? `?retorno=${encodeURIComponent(retorno)}` : ''}`,
            foto: e.portadaUrl ?? null,
            categoria: e.categoria?.trim() || null,
            frase: fraseDeSalidas((e.proximasSalidas ?? []).map(salida), hoy),
            estaSemana: saleEstaSemana((e.proximasSalidas ?? []).map(salida), hoy),
            palabras: [e.empresa.name, e.ubicacion, e.descripcion].filter(Boolean).join(' '),
          },
        ]
      : []
  )
}

const salida = (s: NonNullable<ExcursionCardData['proximasSalidas']>[number]) => ({ fecha: s.fecha, horaSalida: '', cupoDisponible: s.cupoDisponible, agotada: Boolean(s.agotada), fechaPasada: Boolean(s.fechaPasada) })
