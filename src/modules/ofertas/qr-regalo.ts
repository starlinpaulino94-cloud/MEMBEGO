import type { Tx } from '@/lib/tenant'
import { nuevoTokenQr, qrVencido, vencimientoQr } from '@/modules/qr/token'

/**
 * EL QR DEL REGALO VIP · siempre uno vivo.
 *
 * El regalo nace entregado con su QR (ver `crearOfertaPrivada`), pero un QR
 * caduca (`vencimientoQr`, 90 días) y un regalo puede durar un año. Las
 * pantallas del cliente mostraban "el token activo" sin mirar su caducidad: a
 * los 90 días enseñaban un código que el escáner rechaza como vencido, y como
 * seguía marcado activo nadie generaba otro. Aquí se decide en un solo lugar.
 */

export interface QrRegalo {
  id: string
  token: string
  expiraAt: Date | null
}

/** ¿Sirve este token para enseñarlo hoy? Activo y sin vencer. */
export function qrRegaloUtilizable(qr: { expiraAt: Date | null } | null | undefined, ahora: Date = new Date()): boolean {
  return !!qr && !qrVencido(qr.expiraAt, ahora)
}

/**
 * Devuelve el QR vivo del invitado. Si el que tenía venció, lo da de baja y
 * emite uno nuevo; si no tenía ninguno, lo emite. `actual` es el token activo
 * ya leído por quien llama (evita una consulta); sin él se busca aquí.
 */
export async function asegurarQrRegalo(
  tx: Tx,
  invitado: { id: string; clienteId: string },
  actual?: QrRegalo | null,
  ahora: Date = new Date()
): Promise<QrRegalo> {
  const vigente =
    actual === undefined
      ? await tx.qrToken.findFirst({
          where: { ofertaInvitadoId: invitado.id, activo: true },
          orderBy: { createdAt: 'desc' },
          select: { id: true, token: true, expiraAt: true },
        })
      : actual
  if (vigente && qrRegaloUtilizable(vigente, ahora)) return vigente

  // Los activos vencidos ya no sirven: se dan de baja para que no queden dos.
  await tx.qrToken.updateMany({
    where: { ofertaInvitadoId: invitado.id, activo: true },
    data: { activo: false },
  })
  return tx.qrToken.create({
    data: {
      clienteId: invitado.clienteId,
      ofertaInvitadoId: invitado.id,
      token: nuevoTokenQr(),
      expiraAt: vencimientoQr(),
    },
    select: { id: true, token: true, expiraAt: true },
  })
}
