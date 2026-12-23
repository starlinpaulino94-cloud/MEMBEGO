import { conEmpresa, sinEmpresa } from '@/lib/tenant'
import { clasificarErrorPrisma } from '@/lib/prisma-errors'
import { validarPlaca, PAIS_PLACA_DEFECTO } from '@/modules/onboarding/vehiculo'

/**
 * LA PLACA DE UNA MEMBRESÍA COMPRADA SOLO CON EL TIPO DE VEHÍCULO (decisión 0.2).
 *
 * Se pide antes del primer lavado (`ejecutarCanje` lo exige) y la ponen el cliente desde su membresía o el empleado al
 * escanear. Se FIJA: aquí solo se escribe donde no hay ninguna; cambiarla después es cosa del negocio.
 *
 * Sin autorización propia: la comprueba quien llama (la acción).
 */
export type PlacaFijada = { ok: true } | { ok: false; error: string }

const AJENA = 'Esta placa ya está registrada en otra cuenta. Si el vehículo es tuyo, escríbenos desde Ayuda para reclamarlo.'

/** ¿El vehículo no tiene NINGUNA placa? (las antiguas sin normalizar cuentan como placa). */
export const sinPlaca = (v: { placa: string | null; placaNormalizada: string | null }) => !v.placaNormalizada && !v.placa

export async function fijarPlacaDeMembresia(membershipId: string, placaCruda: string): Promise<PlacaFijada> {
  const validada = validarPlaca(placaCruda, PAIS_PLACA_DEFECTO)
  if (!validada.ok) return { ok: false, error: validada.error! }
  const placaNormalizada = validada.normalizada!

  const membresia = await sinEmpresa('placa: la membresía y el vehículo al que está asociada', (tx) =>
    tx.membership.findUnique({
      where: { id: membershipId },
      select: {
        companyId: true,
        clienteId: true,
        vehiculos: { select: { id: true, vehiculo: { select: { id: true, placa: true, placaNormalizada: true, tipoVehiculoId: true } } } },
      },
    })
  )
  const asociacion = membresia?.vehiculos.find((a) => sinPlaca(a.vehiculo))
  if (!membresia || !asociacion) return { ok: false, error: 'Esta membresía no tiene un vehículo pendiente de placa.' }

  try {
    return await conEmpresa(membresia.companyId, async (tx): Promise<PlacaFijada> => {
      // Ese carro ya está registrado en esta ficha: la membresía pasa a él, si es del tipo que se pagó.
      const yaRegistrado = await tx.vehiculo.findFirst({
        where: { clienteId: membresia.clienteId, pais: PAIS_PLACA_DEFECTO, placaNormalizada },
        select: { id: true, tipoVehiculoId: true },
      })
      if (yaRegistrado) {
        if (yaRegistrado.tipoVehiculoId !== asociacion.vehiculo.tipoVehiculoId) {
          return { ok: false, error: 'Esa placa está registrada con otro tipo de vehículo. Pide al negocio que lo revise.' }
        }
        await tx.membresiaVehiculo.update({ where: { id: asociacion.id }, data: { vehiculoId: yaRegistrado.id } })
        return { ok: true }
      }
      const escrita = await tx.vehiculo.updateMany({
        where: { id: asociacion.vehiculo.id, placaNormalizada: null, placa: null },
        data: { placa: placaCruda.trim().toUpperCase(), placaNormalizada },
      })
      return escrita.count === 1 ? { ok: true } : { ok: false, error: 'Ese vehículo ya tiene placa.' }
    })
  } catch (e) {
    // El disparador y el único de la placa hablan el mismo idioma: la tiene otra persona.
    if (clasificarErrorPrisma(e).codigo === 'P2002') return { ok: false, error: AJENA }
    throw e
  }
}
