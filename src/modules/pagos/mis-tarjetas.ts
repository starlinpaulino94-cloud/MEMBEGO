/** «Mis tarjetas» (diseño nuevo): las tarjetas guardadas de la persona en todos sus negocios. El token nunca sale de aquí. */
import { sinEmpresa } from '@/lib/tenant'
import { listarTarjetasCliente } from './cardnetTokenGuardado'

export interface TarjetaMia {
  readonly id: string
  readonly marca: string | null
  readonly ultimos4: string | null
  readonly vence: string | null
  readonly vencida: boolean
  readonly principal: boolean
  /** La quitó y el banco todavía no lo confirma. */
  readonly quitandose: boolean
  readonly negocio: string
}

/** Cada negocio guarda las suyas: la principal lo es dentro de su negocio. */
export async function tarjetasDePersona(supabaseId: string): Promise<TarjetaMia[]> {
  const fichas = await sinEmpresa('mis tarjetas: mis fichas en todos los negocios', (tx) =>
    tx.cliente.findMany({ where: { supabaseId }, select: { id: true, companyId: true, company: { select: { name: true } } }, orderBy: { company: { name: 'asc' } } })
  )
  const grupos = await Promise.all(
    fichas.map(async (f) =>
      (await listarTarjetasCliente(f.id, f.companyId)).map((t) => ({
        id: t.id,
        marca: t.marca,
        ultimos4: t.ultimos4,
        vence: t.vencMes && t.vencAnio ? `${String(t.vencMes).padStart(2, '0')}/${String(t.vencAnio).slice(-2)}` : null,
        vencida: t.vencida,
        principal: t.predeterminada,
        quitandose: t.eliminacionPendiente,
        negocio: f.company.name,
      }))
    )
  )
  return grupos.flat()
}

/** De qué ficha es una tarjeta, solo si es de esta persona. */
export async function fichaDeMiTarjeta(supabaseId: string, tarjetaId: string): Promise<{ clienteId: string; companyId: string } | null> {
  const fichas = await sinEmpresa('mis tarjetas: mis fichas en todos los negocios', (tx) => tx.cliente.findMany({ where: { supabaseId }, select: { id: true } }))
  if (fichas.length === 0) return null
  const tarjeta = await sinEmpresa('mis tarjetas: a qué ficha mía pertenece', (tx) =>
    tx.tarjetaTokenizada.findFirst({ where: { id: tarjetaId, clienteId: { in: fichas.map((f) => f.id) } }, select: { clienteId: true, companyId: true } })
  )
  return tarjeta
}
