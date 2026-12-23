import { sinEmpresa } from '@/lib/tenant'
import { promocionVigente } from '@/modules/promociones/vigencia'
import { getMisEmpresas, type EmpresaSeguida } from './queries'
import { estadoDeNegocio, type EstadoDeNegocio, type MembresiaDeNegocio } from './estado-de-negocio'

export interface NegocioEnMiLista extends EmpresaSeguida {
  estado: EstadoDeNegocio
  /** Promociones vigentes que ESTA persona puede ver allí (las privadas solo si es cliente). */
  ofertasParaMi: number
}

/** «Mis negocios»: los de `getMisEmpresas`, cada uno con el estado de la persona en él. */
export async function getMisNegocios(dbUserId: string): Promise<NegocioEnMiLista[]> {
  const empresas = await getMisEmpresas(dbUserId)
  if (empresas.length === 0) return []
  const ids = empresas.map((e) => e.company.id)
  const dondeSoyCliente = empresas.filter((e) => e.esCliente).map((e) => e.company.id)
  const ahora = new Date()

  const { membresias, planes, ofertas } = await sinEmpresa(
    'social: mis negocios (membresías, planes y ofertas de la persona) cruzan empresas',
    async (tx) => {
      const usuario = await tx.user.findUnique({ where: { id: dbUserId }, select: { supabaseId: true } })
      const [membresias, planes, ofertas] = await Promise.all([
        usuario
          ? tx.membership.findMany({
              where: {
                companyId: { in: ids },
                cliente: { supabaseId: usuario.supabaseId },
                estado: { not: 'CANCELADA' },
              },
              orderBy: { createdAt: 'desc' },
              select: {
                companyId: true,
                estado: true,
                fechaVencimiento: true,
                lavadosRestantes: true,
                lavadosBonoRestantes: true,
                plan: { select: { nombre: true, esIlimitado: true, lavadosIncluidos: true } },
              },
            })
          : [],
        tx.plan.findMany({
          where: { companyId: { in: ids }, activo: true },
          orderBy: { precio: 'asc' },
          select: { companyId: true, precio: true },
        }),
        tx.promocion.groupBy({
          by: ['companyId'],
          where: {
            ...promocionVigente(ahora),
            companyId: { in: ids },
            // Las «solo por desbloqueo» no se anuncian: las ve quien las tiene habilitadas.
            AND: [{ OR: [{ visibilidad: 'publica' }, { companyId: { in: dondeSoyCliente }, visibilidad: { not: 'desbloqueo' } }] }],
          },
          _count: { _all: true },
        }),
      ])
      return { membresias, planes, ofertas }
    }
  )

  const porEmpresa = new Map<string, MembresiaDeNegocio[]>()
  for (const m of membresias) {
    const lista = porEmpresa.get(m.companyId) ?? []
    lista.push({
      estado: m.estado,
      fechaVencimiento: m.fechaVencimiento,
      usosRestantes: m.lavadosRestantes + m.lavadosBonoRestantes,
      plan: m.plan,
    })
    porEmpresa.set(m.companyId, lista)
  }
  // Vienen de menor a mayor precio: el primero de cada empresa es el «desde».
  const desde = new Map<string, number>()
  for (const p of planes) if (!desde.has(p.companyId)) desde.set(p.companyId, Number(p.precio))
  const cuantas = new Map(ofertas.map((o) => [o.companyId, o._count._all]))

  return empresas.map((e) => ({
    ...e,
    estado: estadoDeNegocio(
      { membresias: porEmpresa.get(e.company.id) ?? [], sigo: e.sigo, planesDesde: desde.get(e.company.id) ?? null },
      ahora
    ),
    ofertasParaMi: cuantas.get(e.company.id) ?? 0,
  }))
}
