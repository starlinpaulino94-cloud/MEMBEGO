import type { Prisma } from '@prisma/client'
import { desbloqueoVigente } from './reglas'

/**
 * ACCESO A LAS PROMOCIONES «SOLO POR DESBLOQUEO».
 *
 * Una promoción con visibilidad `desbloqueo` no sale en ningún listado público
 * (todos filtran `visibilidad: 'publica'`) y solo la puede ver y adquirir quien
 * tiene un desbloqueo HABILITADO y vigente. Esa comprobación vive aquí, en UN
 * solo sitio, y se hace en el servidor: ocultar el botón en pantalla no basta,
 * porque con el enlace directo se saltaría la regla.
 */

export interface DesbloqueoHabilitado {
  id: string
  reglaId: string
  /** Precio que paga quien desbloqueó; null = el de la promoción. */
  precioEspecial: number | null
  venceAt: Date | null
}

/**
 * El desbloqueo vigente que tiene `clienteId` sobre `promocionId`, o null.
 * `tx` debe estar ya dentro del contexto de la empresa de la promoción.
 */
export async function desbloqueoHabilitado(
  tx: Prisma.TransactionClient,
  promocionId: string,
  clienteId: string,
  ahora: Date = new Date()
): Promise<DesbloqueoHabilitado | null> {
  const filas = await tx.desbloqueoCliente.findMany({
    where: {
      clienteId,
      estado: 'HABILITADO',
      regla: { destinoPromocionId: promocionId, accion: 'HABILITAR' },
    },
    select: {
      id: true,
      reglaId: true,
      venceAt: true,
      regla: { select: { precioEspecial: true } },
    },
    orderBy: { createdAt: 'asc' },
  })
  const f = filas.find((x) => desbloqueoVigente(x.venceAt, ahora))
  if (!f) return null
  return {
    id: f.id,
    reglaId: f.reglaId,
    precioEspecial: f.regla.precioEspecial === null ? null : Number(f.regla.precioEspecial),
    venceAt: f.venceAt,
  }
}

/**
 * Marca como USADO el desbloqueo con el que se compró una promoción. Se llama
 * cuando la compra queda ACTIVA (no al solicitarla): si el cliente cancela o
 * el pago se rechaza, conserva su desbloqueo mientras siga vigente.
 */
export async function marcarDesbloqueoUsado(
  tx: Prisma.TransactionClient,
  input: { promocionId: string; clienteId: string; compraId: string }
): Promise<void> {
  // Sin exigir vigencia: la compra se pidió cuando el desbloqueo estaba vigente
  // y puede aprobarse días después (transferencia).
  const d = await tx.desbloqueoCliente.findFirst({
    where: {
      clienteId: input.clienteId,
      estado: { in: ['HABILITADO', 'VENCIDO'] },
      regla: { destinoPromocionId: input.promocionId, accion: 'HABILITAR' },
    },
    select: { id: true },
    orderBy: { createdAt: 'asc' },
  })
  if (!d) return
  await tx.desbloqueoCliente.updateMany({
    where: { id: d.id, estado: { in: ['HABILITADO', 'VENCIDO'] } },
    data: { estado: 'USADO', compraDestinoId: input.compraId, resueltoAt: new Date() },
  })
}
