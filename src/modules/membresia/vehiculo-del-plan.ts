import { conEmpresa } from '@/lib/tenant'
import { fichaEnEmpresa } from '@/modules/cliente/afiliacion'
import { categoriaDeEmpresa, vehiculosDe } from '@/modules/elegibilidad'
import { flujoRequiereVehiculo } from '@/modules/onboarding/flujos'

/**
 * Los tipos de vehículo entre los que hay que elegir antes de comprar un plan en ese negocio, o `null` cuando no hace falta: el
 * negocio no cobra por vehículo, o la persona ya tiene ahí uno con su tipo. Es la misma pregunta para quien compra y para la
 * pantalla que enseña el precio.
 */
export async function tiposPorElegir(supabaseId: string, companyId: string): Promise<{ id: string; nombre: string }[] | null> {
  const { categoria, tipos } = await conEmpresa(companyId, async (tx) => ({
    categoria: await categoriaDeEmpresa(tx, companyId),
    tipos: await tx.tipoVehiculo.findMany({
      where: { companyId, activo: true },
      select: { id: true, nombre: true },
      orderBy: { orden: 'asc' },
    }),
  }))
  if (!flujoRequiereVehiculo(categoria) || tipos.length === 0) return null
  const ficha = await fichaEnEmpresa(supabaseId, companyId)
  const tieneTipo = ficha ? await conEmpresa(companyId, async (tx) => (await vehiculosDe(tx, ficha)).some((v) => v.tipoVehiculoId)) : false
  return tieneTipo ? null : tipos
}
