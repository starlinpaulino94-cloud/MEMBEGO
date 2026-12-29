import type { Prisma } from '@prisma/client'
import { VISIBILIDAD_EXCLUSIVA } from '@/lib/promociones'
import { membresiaVigente } from '@/modules/membresia/vigencia'

/**
 * QUIÉN VE UNA OFERTA — la única regla, para todas las consultas que miran los clientes.
 *
 * Sin `quien`, solo las públicas: quien olvide pasar a la persona deja de enseñar una exclusiva, nunca la filtra. `quien`
 * son las fichas de la persona (`{ supabaseId }`, o `{ id }` de una ficha concreta).
 */
export function ofertaVisiblePara(quien: Prisma.ClienteWhereInput | null | undefined, ahora: Date = new Date()): Prisma.DealWhereInput {
  const publica: Prisma.DealWhereInput = { visibilidad: 'publica' }
  return quien ? { OR: [publica, ofertaExclusivaPara(quien, ahora)] } : publica
}

export function ofertaExclusivaPara(quien: Prisma.ClienteWhereInput, ahora: Date = new Date()): Prisma.DealWhereInput {
  return {
    visibilidad: VISIBILIDAD_EXCLUSIVA,
    audiencia: {
      some: {
        OR: [
          { tipo: 'CLIENTE', cliente: quien },
          { tipo: 'PLAN', plan: { memberships: { some: { AND: [membresiaVigente(ahora), { cliente: quien }] } } } },
          { tipo: 'MIEMBROS', deal: { company: { clientes: { some: { AND: [quien, { memberships: { some: membresiaVigente(ahora) } }] } } } } },
        ],
      },
    },
  }
}
