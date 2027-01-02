import 'server-only'
import { entreDias } from '@/modules/admin/diario/nucleo'
import { conEmpresa } from '@/lib/tenant'
import { COBRADAS_CON_TARJETA, SOLO_COMPROBANTES } from './panel-nuevo'

export interface PagoConTarjeta {
  id: string
  fecha: Date
  cliente: string | null
  autorizacion: string | null
  total: number | null
  estado: string
  impreso: boolean
}

/** Cuántos pagos con tarjeta caben en la tabla de abajo; los demás, con el botón «Con tarjeta». */
const ULTIMOS = 5

/** Las tres cifras de «Comprobantes» y los últimos pagos con tarjeta, en el tramo de días elegido. */
export async function resumenDeComprobantes(companyId: string, { desde, hasta }: { desde?: string; hasta?: string }, zona: string) {
  const tramo = entreDias(desde, hasta, zona)
  const base = { companyId, ...(tramo ? { createdAt: tramo } : {}) }
  return conEmpresa(companyId, async (tx) => {
    const ventas = await tx.transaction.aggregate({ where: { ...base, estado: 'APPLIED', tipo: 'SALE' }, _sum: { monto: true } })
    const entregas = await tx.transaction.count({ where: { companyId, AND: [base, SOLO_COMPROBANTES, { estado: 'APPLIED', tipo: { not: 'SALE' } }] } })
    const tarjeta = await tx.transaction.aggregate({ where: { companyId, AND: [base, COBRADAS_CON_TARJETA, { estado: 'APPLIED' }] }, _sum: { monto: true } })
    const filas = await tx.transaction.findMany({
      where: { companyId, AND: [base, COBRADAS_CON_TARJETA] },
      orderBy: { createdAt: 'desc' },
      take: ULTIMOS,
      select: { id: true, createdAt: true, monto: true, estado: true, cliente: { select: { nombre: true } }, pagoIntento: { select: { autorizacion: true } }, _count: { select: { impresiones: true } } },
    })
    return {
      ventas: Number(ventas._sum.monto ?? 0),
      entregas,
      tarjeta: Number(tarjeta._sum.monto ?? 0),
      conTarjeta: filas.map((f): PagoConTarjeta => ({ id: f.id, fecha: f.createdAt, cliente: f.cliente?.nombre ?? null, autorizacion: f.pagoIntento?.autorizacion ?? null, total: f.monto == null ? null : Number(f.monto), estado: f.estado, impreso: f._count.impresiones > 0 })),
    }
  })
}
