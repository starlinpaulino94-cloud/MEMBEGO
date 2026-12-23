import type { Prisma } from '@prisma/client'
import { membresiaVigente } from '@/modules/membresia/vigencia'
import { VISIBILIDAD_EXCLUSIVA } from '@/lib/promociones'

/**
 * QUIÉN VE UNA PROMOCIÓN EXCLUSIVA — la única regla, para todas las consultas.
 *
 * Toda pantalla que muestre promociones a un cliente filtra por `visibilidad`. Una consulta que pida `publica` o
 * `privada` ya deja fuera las exclusivas; para enseñárselas a quien fue elegido se añade ESTA condición, y nada más.
 *
 * `quien` son las fichas de la persona (`{ supabaseId }`, o `{ id }` de una ficha concreta). La empresa no hace falta
 * repetirla: cada puerta cuelga de la ficha, del plan o de los clientes de la empresa dueña de la promoción.
 */
export function promocionExclusivaPara(quien: Prisma.ClienteWhereInput, ahora: Date = new Date()): Prisma.PromocionWhereInput {
  return {
    visibilidad: VISIBILIDAD_EXCLUSIVA,
    audiencia: {
      some: {
        OR: [
          { tipo: 'CLIENTE', cliente: quien },
          { tipo: 'PLAN', plan: { memberships: { some: { AND: [membresiaVigente(ahora), { cliente: quien }] } } } },
          {
            tipo: 'MIEMBROS',
            promocion: { company: { clientes: { some: { AND: [quien, { memberships: { some: membresiaVigente(ahora) } }] } } } },
          },
        ],
      },
    },
  }
}
