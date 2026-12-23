import 'server-only'

import { conEmpresa } from '@/lib/tenant'
import { anotarFallo } from '@/lib/prisma-errors'
import { conciliarCobroWebEnDuda } from '@/modules/pagos/cobroWebDudoso'
import { COBRO_WEB_ABANDONADO_MS, filtroCobroWebEnDuda } from '@/modules/pagos/cobroWebDudosoStore'
import { NOTA_DE_CIERRE_MIN } from '@/modules/observabilidad/conciliacion-entrega'
import type { ActorDeConciliacion, ResultadoDeAccion } from '@/modules/observabilidad/conciliacion-servicio'

/**
 * LAS DOS ACCIONES de la Conciliación sobre un cobro web EN DUDA (un pago con tarjeta que se quedó sin respuesta de la
 * pasarela; ver `modules/pagos/cobroWebDudoso.ts`).
 *
 * Viven aparte de `conciliacion-servicio.ts` a propósito: aquel archivo resuelve cobros cuyo dinero YA entró y por eso
 * nunca habla con la pasarela. Estas son las únicas que sí le preguntan —solo le preguntan: ninguna cobra—, porque de
 * estos cobros justamente no se sabe si el dinero entró.
 *
 * Igual que las demás, reciben la empresa y el actor ya resueltos (`conciliacion-actions.ts` lee la sesión).
 */

const falla = (error: string): ResultadoDeAccion => ({ ok: false, error })

/** El filtro con el que la pantalla lista el caso: el servidor decide con la misma definición de «en duda». */
function enDudaDe(companyId: string, intentoId: string, ahora: Date) {
  return {
    id: intentoId,
    companyId,
    ...filtroCobroWebEnDuda(ahora, new Date(ahora.getTime() - COBRO_WEB_ABANDONADO_MS)),
  }
}

/**
 * CONSULTAR A CARDNET — vuelve a preguntarle a la pasarela por este cobro, ahora. Es la misma conciliación que hace el
 * cron cada día: si CardNET dice que se cobró, se registra y se entrega el producto; si dice que se rechazó, el cobro se
 * cierra y el cliente puede pagar; si no contesta claro, todo sigue igual. No deja asiento propio: no hay decisión de una
 * persona, y el resultado queda escrito en el cobro.
 */
export async function consultarCobroEnDuda(companyId: string, intentoId: string, _actor: ActorDeConciliacion): Promise<ResultadoDeAccion> {
  const ahora = new Date()
  const cobro = await conEmpresa(companyId, (tx) =>
    tx.pagoIntento.findFirst({ where: enDudaDe(companyId, intentoId, ahora), select: { id: true } })
  ).catch(anotarFallo('conciliacion:cobro-en-duda:leer', { intentoId }))
  if (!cobro) return falla('Este cobro ya no está en duda. Actualiza la lista.')

  const r = await conciliarCobroWebEnDuda(intentoId).catch((e) => {
    anotarFallo('conciliacion:cobro-en-duda:consultar', { intentoId })(e)
    return 'sigue_dudosa' as const
  })
  if (r === 'aprobada') {
    return { ok: true, mensaje: 'La pasarela confirmó el cobro: quedó registrado. Si el producto no se activó, aparece arriba en «Pagos cobrados con entrega pendiente».' }
  }
  if (r === 'rechazada') {
    return { ok: true, mensaje: 'La pasarela confirmó que el cobro fue rechazado: no se cobró nada y el cliente ya puede pagar de nuevo.' }
  }
  return falla('La pasarela todavía no da una respuesta clara sobre este cobro. Búscalo en su panel con la referencia que ves aquí.')
}

/**
 * NO SE COBRÓ — una persona comprobó en el panel de la pasarela que este cobro no dejó ningún cargo, y lo libera: el
 * cobro se cierra como no realizado y el cliente puede volver a pagar ese producto con tarjeta.
 *
 * Es la única salida manual de un cobro en duda, y la que puede terminar en un doble cargo si se usa sin mirar. Por eso
 * exige una nota con lo que se comprobó y su asiento en la bitácora va en la MISMA transacción: si no se puede anotar, no
 * se libera.
 */
export async function liberarCobroEnDuda(companyId: string, intentoId: string, actor: ActorDeConciliacion, nota: string): Promise<ResultadoDeAccion> {
  const texto = nota.trim()
  if (texto.length < NOTA_DE_CIERRE_MIN) {
    return falla(`Escribe una nota (al menos ${NOTA_DE_CIERRE_MIN} caracteres) con lo que comprobaste: por ejemplo, que en el panel de la pasarela no aparece ningún cargo con esa referencia.`)
  }
  if (texto.length > 300) return falla('La nota es demasiado larga (máximo 300 caracteres).')

  const ahora = new Date()
  try {
    return await conEmpresa(companyId, async (tx): Promise<ResultadoDeAccion> => {
      const cobro = await tx.pagoIntento.findFirst({
        where: enDudaDe(companyId, intentoId, ahora),
        select: { id: true, estado: true, monto: true, clienteId: true, membershipId: true, compraId: true, createdAt: true, respuesta: true },
      })
      if (!cobro) {
        const existe = await tx.pagoIntento.findFirst({ where: { id: intentoId, companyId }, select: { id: true } })
        return existe ? { ok: true, mensaje: 'Este cobro ya no está en duda: no hay nada que liberar.' } : falla('Cobro no encontrado.')
      }
      const evidencia = cobro.respuesta && typeof cobro.respuesta === 'object' && !Array.isArray(cobro.respuesta) ? (cobro.respuesta as Record<string, unknown>) : {}
      // Con el estado tal como se leyó: si la pasarela lo resolvió mientras la persona decidía, no se pisa.
      const r = await tx.pagoIntento.updateMany({
        where: { id: cobro.id, estado: cobro.estado, activadoAt: null },
        data: {
          estado: 'RECHAZADO',
          motivoRechazo: 'Dado por no cobrado desde la conciliación: en el panel de la pasarela no aparece el cargo.',
          respuesta: { ...evidencia, _clasificacion: 'rechazo', _conciliado: 'manual' } as never,
        },
      })
      if (r.count === 0) return falla('El cobro cambió mientras lo revisabas. Actualiza la lista.')
      await tx.auditLog.create({
        data: {
          companyId,
          userId: actor.userId,
          accion: 'CONCILIACION_COBRO_EN_DUDA_LIBERADO',
          entidadTipo: 'PagoIntento',
          entidadId: cobro.id,
          payload: {
            nota: texto,
            monto: Number(cobro.monto),
            estadoAnterior: cobro.estado,
            cobradoEn: cobro.createdAt.toISOString(),
            clienteId: cobro.clienteId,
            membershipId: cobro.membershipId,
            compraId: cobro.compraId,
          },
          ipAddress: actor.ipAddress ?? null,
          userAgent: actor.userAgent ?? null,
        },
      })
      return { ok: true, mensaje: 'Cobro liberado: el cliente ya puede pagar de nuevo. Queda en la bitácora con tu nota.' }
    })
  } catch (e) {
    anotarFallo('conciliacion:cobro-en-duda:liberar', { intentoId })(e)
    return falla('No se pudo liberar el cobro. Revisa el registro del servidor e inténtalo de nuevo.')
  }
}
