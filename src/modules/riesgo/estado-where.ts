import 'server-only'
import type { Prisma } from '@prisma/client'
import { membresiaVigente } from '@/modules/membresia/vigencia'
import type { EstadoCliente, UmbralesRetencion } from '@/modules/riesgo/semaforo'

const DIA = 86_400_000

/**
 * El semáforo de `clasificarCliente`, dicho a la base de datos: así se puede filtrar y contar sin traer a todos los clientes.
 * Son las mismas reglas: si una cambia, cambia la otra. `tests/postgres/clientela-estado.db.test.ts` recorre las fronteras de los
 * dos y falla si se separan.
 *
 * Vale porque una persona tiene a lo sumo UNA membresía en cada negocio (índice único `clienteId, companyId`).
 */
export function whereEstadoCliente(estado: EstadoCliente, umbrales: UmbralesRetencion, ahora: Date = new Date()): Prisma.ClienteWhereInput {
  const vigente = membresiaVigente(ahora)
  /** «Lleva más de N días» cuenta días completos: con 30, hoy hace 31. */
  const haceMasDe = (n: number) => new Date(ahora.getTime() - (n + 1) * DIA)
  const vinoDespuesDe = (n: number): Prisma.ClienteWhereInput => ({ visits: { some: { fechaVisita: { gt: haceMasDe(n) } } } })
  const seAcaba: Prisma.MembershipWhereInput = {
    fechaVencimiento: { lte: new Date(ahora.getTime() + umbrales.venceDias * DIA) },
    OR: [{ plan: { esIlimitado: true } }, { lavadosRestantes: { gt: 0 } }],
  }

  switch (estado) {
    case 'SIN_MEMBRESIA':
      return { memberships: { none: {} } }
    case 'PERDIDO':
      return { memberships: { some: { NOT: vigente, fechaVencimiento: { lte: haceMasDe(umbrales.perdidoDias) } } } }
    case 'DORMIDO':
      return {
        OR: [
          { memberships: { some: { NOT: vigente, OR: [{ fechaVencimiento: null }, { fechaVencimiento: { gt: haceMasDe(umbrales.perdidoDias) } }] } } },
          { AND: [{ memberships: { some: vigente } }, { visits: { some: {} } }, { NOT: vinoDespuesDe(umbrales.dormidoDias) }] },
        ],
      }
    case 'EN_RIESGO':
      return {
        AND: [
          { memberships: { some: vigente } },
          {
            OR: [
              { visits: { none: {} } },
              { AND: [vinoDespuesDe(umbrales.dormidoDias), { NOT: vinoDespuesDe(umbrales.riesgoDias) }] },
              { AND: [vinoDespuesDe(umbrales.riesgoDias), { memberships: { some: { AND: [vigente, seAcaba] } } }] },
            ],
          },
        ],
      }
    case 'ACTIVO':
      return { AND: [{ memberships: { some: vigente } }, vinoDespuesDe(umbrales.riesgoDias), { NOT: { memberships: { some: { AND: [vigente, seAcaba] } } } }] }
  }
}
