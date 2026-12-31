'use server'

import { revalidatePath } from 'next/cache'
import { getUser } from '@/lib/auth'
import { anotarFallo } from '@/lib/prisma-errors'
import { conEmpresa } from '@/lib/tenant'
import { sincronizarEstadoAgotada } from '@/modules/excursiones/catalogo/agotadas'
import { redisenoEncendido } from '@/modules/rediseno/interruptor'
import { boletoParaCambiar } from './boletos'
import { calcularCambio, estadoTrasElCambio } from './cambio-pasajeros'
import { precioReal, type PrecioReal, type SalidaPedida } from './precio-real'

const MAX_EN_CARRITO = 20

/** El precio de hoy, con impuesto, de cada excursión del carrito. En el mismo orden en que se piden. */
export async function preciosDeMisExcursiones(pedidas: SalidaPedida[]): Promise<PrecioReal[]> {
  if (!Array.isArray(pedidas) || !(await getUser())) return []
  return Promise.all(
    pedidas.slice(0, MAX_EN_CARRITO).map((p) =>
      precioReal({ excursionId: String(p.excursionId), varianteId: String(p.varianteId), fecha: String(p.fecha), hora: String(p.hora ?? '') }).catch((e): PrecioReal => {
        anotarFallo('excursiones:precioReal')(e)
        return { ok: false, error: 'No pudimos leer su precio' }
      })
    )
  )
}

/** CLIENTE · quitar personas de su boleto. La cuenta es la misma que vio en la hoja (`calcularCambio`). */
export async function cambiarPasajeros(reservaId: string, adultos: number, ninos: number): Promise<{ success?: boolean; error?: string }> {
  try {
    const user = await getUser()
    if (!user || !(await redisenoEncendido(user.email))) return { error: 'No autorizado.' }
    const b = await boletoParaCambiar(user.supabaseId, String(reservaId))
    if (!b) return { error: 'No encontramos ese boleto.' }
    if (!b.modificable) return { error: b.porQueNo ?? 'Este boleto ya no se puede cambiar.' }
    const c = calcularCambio(b.reserva, adultos, ninos)
    if (!c.ok) return { error: c.error }

    const hecho = await conEmpresa(b.companyId, async (tx) => {
      // Solo si nadie la tocó desde que se leyó: un pago o un cambio del negocio a la vez cambiaría la cuenta.
      const { count } = await tx.reservaExc.updateMany({
        where: { id: b.id, updatedAt: b.actualizada },
        data: { adultos, ninos, subtotal: c.subtotal, impuestos: c.impuestos, total: c.total, estado: estadoTrasElCambio(b.estado, b.reserva.pagado, c) },
      })
      if (count === 0) return false
      // Sobran los últimos de cada grupo que no tengan nombre ni hayan abordado; los demás conservan sus datos.
      const pasajeros = await tx.reservaPasajero.findMany({ where: { reservaId: b.id }, select: { id: true, tipo: true, nombre: true, presente: true } })
      const sobran = [['ADULTO', adultos], ['NINO', ninos]].flatMap(([tipo, quedan]) =>
        pasajeros
          .filter((p) => p.tipo === tipo)
          .sort((x, y) => Number(y.presente) - Number(x.presente) || Number(Boolean(y.nombre)) - Number(Boolean(x.nombre)))
          .slice(quedan as number)
      )
      await tx.reservaPasajero.deleteMany({ where: { id: { in: sobran.map((p) => p.id) } } })
      await tx.reservaItem.updateMany({ where: { reservaId: b.id }, data: { adultos, ninos } })
      if (c.devuelve > 0) {
        await tx.reservaPago.create({
          data: {
            companyId: b.companyId,
            reservaId: b.id,
            monto: -c.devuelve,
            moneda: b.moneda,
            metodo: 'REEMBOLSO',
            referencia: 'Reembolso por reducción de pasajeros',
            notas: `De ${b.reserva.adultos + b.reserva.ninos} a ${adultos + ninos} pasajeros${c.comoCredito ? ', como crédito' : ''}`,
            estado: 'REGISTRADO',
          },
        })
      }
      return true
    })
    if (!hecho) return { error: 'Tu reserva cambió mientras tanto. Revísala e intenta de nuevo.' }

    await sincronizarEstadoAgotada(b.companyId, b.excursionId).catch(anotarFallo('excursiones:cambiarPasajeros:cupo'))
    for (const ruta of ['/cliente/mis-excursiones', `/cliente/mis-excursiones/${b.id}`, '/admin/excursiones/reservas', `/admin/excursiones/reservas/${b.id}`]) revalidatePath(ruta)
    return { success: true }
  } catch (e) {
    anotarFallo('excursiones:cambiarPasajeros')(e)
    return { error: 'No se pudo cambiar. Intenta de nuevo.' }
  }
}
