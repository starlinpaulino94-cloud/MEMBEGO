import 'server-only'
import { conEmpresa, sinEmpresa } from '@/lib/tenant'
import { clasificarErrorPrisma } from '@/lib/prisma-errors'

/**
 * EL VEHÍCULO DICHO CON UN TOQUE (decisión 0.2): para comprar basta el tipo; la placa se pide antes del primer lavado.
 *
 * Y si la persona ya tiene su carro en otro carwash, se REUTILIZA: se copia a la ficha de este negocio (placa incluida) y
 * solo elige el tipo de aquí, porque cada negocio tiene sus categorías. No se mueve ni se comparte la fila original.
 */

export interface VehiculoMio {
  id: string
  etiqueta: string
}

/** Un vehículo con placa que la persona ya registró en OTRO negocio, para ofrecer usarlo aquí. */
export async function miVehiculoDeOtroNegocio(supabaseId: string, companyId: string): Promise<VehiculoMio | null> {
  const v = await sinEmpresa('vehículo: el mío de otro negocio, para reutilizarlo', (tx) =>
    tx.vehiculo.findFirst({
      where: { placaNormalizada: { not: null }, cliente: { supabaseId, companyId: { not: companyId } } },
      orderBy: [{ esPrincipal: 'desc' }, { createdAt: 'desc' }],
      select: { id: true, marca: true, modelo: true, placaNormalizada: true },
    })
  )
  if (!v) return null
  const nombre = [v.marca, v.modelo].filter((x) => !x.startsWith('Sin ')).join(' ') || 'vehículo'
  return { id: v.id, etiqueta: `${nombre} (${v.placaNormalizada})` }
}

export async function registrarVehiculoPorTipo(args: {
  supabaseId: string
  clienteId: string
  companyId: string
  tipoVehiculoId: string
  /** Un vehículo propio de otro negocio que se trae a este. */
  reusarDe?: string
}): Promise<{ vehiculoId: string } | { error: string }> {
  const { supabaseId, clienteId, companyId, tipoVehiculoId, reusarDe } = args

  let origen = null
  if (reusarDe) {
    // Solo uno SUYO: el id viene del formulario.
    origen = await sinEmpresa('vehículo: el que se reutiliza, comprobando que es suyo', (tx) =>
      tx.vehiculo.findFirst({
        where: { id: reusarDe, cliente: { supabaseId } },
        select: { marca: true, modelo: true, anio: true, color: true, placa: true, placaNormalizada: true, pais: true },
      })
    )
    if (!origen) return { error: 'No encontramos ese vehículo.' }
  }

  try {
    return await conEmpresa(companyId, async (tx) => {
      const tipo = await tx.tipoVehiculo.findFirst({
        where: { id: tipoVehiculoId, companyId, activo: true },
        select: { id: true },
      })
      if (!tipo) return { error: 'Ese tipo de vehículo ya no está disponible. Elige otro.' }

      // Ya estaba aquí (con esa placa, o sin tipo asignado): se completa, no se duplica.
      const existente = await tx.vehiculo.findFirst({
        where: origen?.placaNormalizada
          ? { clienteId, pais: origen.pais, placaNormalizada: origen.placaNormalizada }
          : { clienteId, tipoVehiculoId: null },
        select: { id: true },
      })
      if (existente) {
        await tx.vehiculo.update({ where: { id: existente.id }, data: { tipoVehiculoId } })
        return { vehiculoId: existente.id }
      }

      const esPrimero = (await tx.vehiculo.count({ where: { clienteId } })) === 0
      const creado = await tx.vehiculo.create({
        data: {
          clienteId,
          tipoVehiculoId,
          esPrincipal: esPrimero,
          ...(origen ?? { marca: 'Sin marca', modelo: 'Sin modelo', anio: new Date().getFullYear(), color: 'Sin color' }),
        },
        select: { id: true },
      })
      return { vehiculoId: creado.id }
    })
  } catch (e) {
    if (clasificarErrorPrisma(e).codigo === 'P2002') return { error: 'No pudimos usar ese vehículo aquí. Elige solo el tipo.' }
    throw e
  }
}
