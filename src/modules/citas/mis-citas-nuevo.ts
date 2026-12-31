import 'server-only'
import { sinEmpresa } from '@/lib/tenant'
import { hmEnTz, ymdEnTz } from '@/modules/citas/disponibilidad'
import { misClienteIds } from '@/modules/cliente/afiliacion'
import { diaDicho, horaDicha, type Estado } from '@/modules/cliente/ganado-nucleo'
import type { ProductoDelInicio } from '@/modules/home/inicio-nuevo'
import { estadoDeCita, fotoDelServicio, nombreDelServicio, ordenarCitas, sigueEnPie } from './pantalla-nueva'

export interface CitaVista {
  readonly id: string
  readonly titulo: string
  readonly negocio: string
  readonly sucursal: string | null
  readonly foto: string | null
  /** «2 ene, 10:00 a. m.», en la hora de SU negocio. */
  readonly cuando: string
  readonly estado: Estado
  readonly cancelable: boolean
  /** Reservar lo mismo otra vez, en el mismo negocio. */
  readonly otraVez: string
}

const MAX_CITAS = 40

/** Las citas de la persona en todos sus negocios, listas para enseñar. `catalogo` son los productos ya leídos: de ahí sale la foto. */
export async function misCitasNuevo(supabaseId: string, catalogo: readonly ProductoDelInicio[]): Promise<CitaVista[]> {
  const fichas = await misClienteIds(supabaseId)
  if (fichas.length === 0) return []
  const citas = await sinEmpresa('citas: mis citas, acotadas a MIS fichas (cruzan empresas)', (tx) =>
    tx.cita.findMany({
      where: { clienteId: { in: fichas } },
      orderBy: { inicio: 'desc' },
      take: MAX_CITAS,
      select: {
        id: true, inicio: true, estado: true, servicio: true,
        sucursal: { select: { nombre: true } },
        company: { select: { name: true, slug: true, zonaHoraria: true, bannerUrl: true, logoUrl: true } },
      },
    })
  )
  const ahora = new Date()
  return ordenarCitas(citas, ahora).map((c) => {
    const tz = c.company.zonaHoraria
    const servicio = nombreDelServicio(c.servicio)
    const ymd = ymdEnTz(c.inicio, tz)
    const hoy = ymdEnTz(ahora, tz)
    const dia = new Intl.DateTimeFormat('es-DO', { timeZone: tz, day: 'numeric', month: 'short' }).format(c.inicio)
    return {
      id: c.id,
      titulo: servicio ?? `Cita en ${c.company.name}`,
      negocio: c.company.name,
      sucursal: c.sucursal?.nombre ?? null,
      foto: fotoDelServicio(servicio, catalogo.filter((p) => p.empresaSlug === c.company.slug)) ?? c.company.bannerUrl ?? c.company.logoUrl,
      cuando: `${diaDicho(ymd, hoy, dia)}, ${horaDicha(hmEnTz(c.inicio, tz))}`,
      estado: estadoDeCita(c.estado),
      cancelable: sigueEnPie(c, ahora),
      otraVez: `/cliente/citas?${new URLSearchParams({ empresa: c.company.slug, ...(servicio ? { servicio } : {}), retorno: '/cliente/citas' })}`,
    }
  })
}
