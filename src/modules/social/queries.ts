import { conEmpresa, sinEmpresa } from '@/lib/tenant'
import { promocionExclusivaPara } from '@/modules/promociones/exclusiva'
import { formatDescuento } from '@/lib/promociones'
import { resumenDePlan } from '@/modules/planes/resumen'
import type { Prisma } from '@prisma/client'
import type { CompanyPublic, PromotionPublic } from '@/modules/marketplace/types'
import { SIN_DEMO } from '@/modules/demo'
import { promocionesPublicasVigentes } from '@/modules/promociones/vigencia'

// ─── FASE 3: capa social — seguir empresas y guardar promociones ────────────

export interface EmpresaSeguida {
  esFavorita: boolean
  /** null si es cliente pero no la sigue. */
  seguidaDesde: Date | null
  /** ¿La sigue? Determina si se puede dejar de seguir o hay que ofrecer seguir. */
  sigo: boolean
  /** ¿Tiene ficha allí? Una relación comercial, no una suscripción a noticias. */
  esCliente: boolean
  company: {
    id: string
    name: string
    slug: string
    type: string
    colorPrimario?: string | null
    description: string | null
    logoUrl: string | null
    bannerUrl: string | null
    ciudad: string | null
    createdAt?: Date | string | null
    averageRating?: number | string | Prisma.Decimal | null
  }
}

const EMPRESA_EN_MI_LISTA = {
  id: true,
  name: true,
  slug: true,
  type: true,
  colorPrimario: true,
  description: true,
  logoUrl: true,
  bannerUrl: true,
  ciudad: true,
  createdAt: true,
  averageRating: true,
} as const

/**
 * MIS EMPRESAS: LAS QUE SIGO **Y** AQUELLAS DONDE SOY CLIENTE.
 *
 * ────────────────────────────────────────────────────────────────────────────
 * EL AGUJERO QUE ESTO CIERRA
 *
 * Esta lista salía solo de `CompanyFollow`. Seguir es una suscripción a
 * novedades; ser cliente es una relación comercial —con membresía, historial y
 * beneficios—, y son cosas distintas.
 *
 * Como el botón de dejar de seguir está en esta misma pantalla y en el perfil,
 * bastaba un toque para que un negocio donde la persona tiene membresía activa
 * DESAPARECIERA de «Mis empresas». Sus datos seguían allí; lo que se perdía
 * era el camino, y sin más aviso que la tarjeta esfumándose.
 *
 * Ahora la lista es la unión de las dos relaciones y cada tarjeta dice cuál
 * tiene. Dejar de seguir un negocio del que se es cliente quita las novedades,
 * no el negocio.
 */
export async function getMisEmpresas(dbUserId: string): Promise<EmpresaSeguida[]> {
  const { follows, fichas } = await sinEmpresa(
    'social: mis empresas (seguidas + donde soy cliente) cruzan empresas',
    async (tx) => {
      const dbUser = await tx.user.findUnique({
        where: { id: dbUserId },
        select: { supabaseId: true },
      })
      const [follows, fichas] = await Promise.all([
        tx.companyFollow.findMany({
          // Seguir una empresa de práctica ya está bloqueado en la acción, pero
          // el filtro va también aquí: si alguna vez se marca como demo una
          // empresa que ya tenía seguidores, dejan de verla en el acto.
          where: { userId: dbUserId, company: { isActive: true, isPublished: true, ...SIN_DEMO } },
          orderBy: [{ esFavorita: 'desc' }, { createdAt: 'desc' }],
          select: {
            esFavorita: true,
            createdAt: true,
            company: { select: EMPRESA_EN_MI_LISTA },
          },
        }),
        dbUser
          ? tx.cliente.findMany({
              // Sin `isPublished`: quien YA es cliente de un negocio no puede
              // perder el acceso a su ficha porque el negocio se despublique de
              // la vitrina. Ahí ya hay una relación, no un descubrimiento.
              where: { supabaseId: dbUser.supabaseId, company: { isActive: true } },
              select: { company: { select: EMPRESA_EN_MI_LISTA } },
            })
          : Promise.resolve([]),
      ])
      return { follows, fichas }
    }
  )

  const porId = new Map<string, EmpresaSeguida>()
  for (const f of follows) {
    porId.set(f.company.id, {
      esFavorita: f.esFavorita,
      seguidaDesde: f.createdAt,
      sigo: true,
      esCliente: false,
      company: f.company,
    })
  }
  for (const { company } of fichas) {
    const ya = porId.get(company.id)
    if (ya) ya.esCliente = true
    else
      porId.set(company.id, {
        esFavorita: false,
        seguidaDesde: null,
        sigo: false,
        esCliente: true,
        company,
      })
  }

  // Favoritas primero, después donde es cliente, y al final las que solo sigue.
  return [...porId.values()].sort((a, b) => {
    const peso = (e: EmpresaSeguida) => (e.esFavorita ? 2 : 0) + (e.esCliente ? 1 : 0)
    return peso(b) - peso(a)
  })
}

/** IDs de empresas seguidas (para marcar tarjetas). */
export async function getSeguidasIds(dbUserId: string): Promise<Set<string>> {
  const rows = await sinEmpresa('social: empresas seguidas del cliente cruzan empresas', (tx) =>
    tx.companyFollow.findMany({
      where: { userId: dbUserId },
      select: { companyId: true },
    })
  )
  return new Set(rows.map((r) => r.companyId))
}

/** Promociones guardadas por el usuario (vigentes o no, más recientes primero). */
export async function getPromocionesGuardadas(
  dbUserId: string
): Promise<PromotionPublic[]> {
  const guardadas = await sinEmpresa(
    'social: promociones guardadas del cliente cruzan empresas',
    (tx) =>
      tx.user.findUnique({ where: { id: dbUserId }, select: { supabaseId: true } }).then((u) => tx.promocionGuardada.findMany({
        // Una exclusiva guardada deja de verse si el negocio le quita a esa persona.
        where: {
          userId: dbUserId,
          OR: [{ promocion: { visibilidad: { not: 'exclusiva' } } }, ...(u ? [{ promocion: promocionExclusivaPara({ supabaseId: u.supabaseId }) }] : [])],
        },
        orderBy: { createdAt: 'desc' },
        select: {
          promocion: {
            select: {
              id: true,
              titulo: true,
              slug: true,
              descripcion: true,
              imagenUrl: true,
              tipo: true,
              descuento: true,
              codigo: true,
              vigenciaDesde: true,
              vigenciaHasta: true,
              viewCount: true,
              shareCount: true,
              tags: true,
              isFeatured: true,
              createdAt: true,
              company: {
                select: { id: true, name: true, slug: true, logoUrl: true },
              },
            },
          },
        },
      }))
  )

  return guardadas.map((g) => g.promocion) as PromotionPublic[]
}

/** IDs de promociones guardadas (para marcar tarjetas). */
export async function getGuardadasIds(dbUserId: string): Promise<Set<string>> {
  const rows = await sinEmpresa(
    'social: promociones guardadas del cliente cruzan empresas',
    (tx) =>
      tx.promocionGuardada.findMany({
        where: { userId: dbUserId },
        select: { promocionId: true },
      })
  )
  return new Set(rows.map((r) => r.promocionId))
}

// ─── F3.2: Promociones inteligentes ──────────────────────────────────────────

const PROMO_SELECT = {
  id: true,
  titulo: true,
  slug: true,
  descripcion: true,
  imagenUrl: true,
  tipo: true,
  descuento: true,
  codigo: true,
  vigenciaDesde: true,
  vigenciaHasta: true,
  viewCount: true,
  shareCount: true,
  tags: true,
  isFeatured: true,
  createdAt: true,
  esComprable: true,
  precio: true,
  visibilidad: true,
  usosPorCompra: true,
  beneficioVigenciaDias: true,
  beneficioVigenciaHasta: true,
  limitePorCliente: true,
  maxCanjes: true,
  canjes: true,
  company: {
    select: { id: true, name: true, slug: true, logoUrl: true, colorPrimario: true },
  },
} as const

function toPublicPromotion(
  promotion: Prisma.PromocionGetPayload<{ select: typeof PROMO_SELECT }>
): PromotionPublic {
  const {
    esComprable,
    precio,
    usosPorCompra,
    beneficioVigenciaDias,
    beneficioVigenciaHasta,
    limitePorCliente,
    maxCanjes,
    canjes,
    visibilidad,
    ...rest
  } = promotion
  return {
    ...rest,
    // Solo llegan aquí las exclusivas de quien mira: la marca es suya.
    ...(visibilidad === 'exclusiva' ? { paraTi: true } : {}),
    descuento: rest.descuento == null ? null : Number(rest.descuento),
    venta: esComprable
      ? {
          precio: Number(precio ?? 0),
          usosPorCompra,
          agotada: maxCanjes != null && canjes >= maxCanjes,
          beneficioVigenciaDias,
          beneficioVigenciaHasta,
          limitePorCliente,
        }
      : null,
  }
}

/**
 * Condición de promoción vigente y visible públicamente.
 *
 * `esDemo: false` es lo que impide que una promoción de una empresa de
 * práctica aparezca en las secciones de DESCUBRIMIENTO (destacadas, nuevas,
 * las que vencen, recomendadas). Ahí el cliente no pidió ver esa empresa: se
 * la estamos ofreciendo nosotros, y ofrecerle un negocio que no existe le hace
 * perder el viaje.
 */
function promoVigente(now: Date) {
  return {
    activo: true,
    archivada: false,
    visibilidad: 'publica',
    vigenciaDesde: { lte: now },
    OR: [{ vigenciaHasta: null }, { vigenciaHasta: { gte: now } }],
    company: { isPublished: true, isActive: true, ...SIN_DEMO },
  }
}

/**
 * Promociones de las empresas PROPIAS de la persona: las que sigue y aquellas
 * donde tiene ficha de cliente.
 *
 * Aquí NO se exige `isPublished` ni se excluyen las de práctica, y es
 * deliberado: quien es cliente de una empresa tiene que ver sus promociones
 * aunque el negocio todavía no se haya publicado en la vitrina — y quien entró
 * por el enlace de la empresa de práctica es cliente de ella. Sin esta
 * excepción, el entrenamiento enseñaría una pantalla de promociones vacía.
 *
 * El acotado real lo pone quien llama, con `companyId: { in: ... }`: solo
 * llegan aquí empresas que ya se comprobó que son suyas.
 */
function promoDeMisEmpresas(now: Date) {
  return {
    activo: true,
    archivada: false,
    vigenciaDesde: { lte: now },
    OR: [{ vigenciaHasta: null }, { vigenciaHasta: { gte: now } }],
    company: { isActive: true },
  }
}

export interface PromoFeed {
  /**
   * Promos de las empresas PROPIAS: las que sigue y aquellas donde es cliente
   * (favoritas primero). Incluye las que aún no están publicadas y las de
   * práctica — si son suyas, las ve.
   */
  misEmpresas: PromotionPublic[]
  /** Destacadas del marketplace (sin repetir las de arriba). */
  destacadas: PromotionPublic[]
  /** Publicadas en los últimos 14 días (sin repetir). */
  nuevas: PromotionPublic[]
  /** Vencen en los próximos 7 días (sin repetir). */
  expiranPronto: PromotionPublic[]
  /** Promos de empresas recomendadas que aún no sigue (sin repetir). */
  recomendadas: PromotionPublic[]
  /** Empresas sugeridas para seguir. */
  empresasRecomendadas: CompanyPublic[]
}

/**
 * Feed inteligente de promociones del cliente. Prioriza empresas seguidas
 * (las favoritas primero) y evita duplicados entre secciones: cada promoción
 * aparece solo en la sección de mayor prioridad.
 */
export async function getPromoFeed(dbUserId: string): Promise<PromoFeed> {
  const now = new Date()
  const en7dias = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000)
  const hace14dias = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000)

  const { follows, misRaw, destacadasRaw, nuevasRaw, expiranRaw } = await sinEmpresa(
      'social: feed del cliente cruza sus empresas seguidas y el marketplace',
      async (tx) => {
        const [follows, dbUser] = await Promise.all([
          tx.companyFollow.findMany({
            where: { userId: dbUserId },
            select: { companyId: true, esFavorita: true },
          }),
          tx.user.findUnique({
            where: { id: dbUserId },
            select: { supabaseId: true },
          }),
        ])
        const seguidasIds = follows.map((f) => f.companyId)

        // Empresas donde es MIEMBRO (cuenta de cliente): ahí también ve privadas.
        const miembroIds = dbUser
          ? (
              await tx.cliente.findMany({
                where: { supabaseId: dbUser.supabaseId },
                select: { companyId: true },
              })
            ).map((c) => c.companyId)
          : []

        const misEmpresasIds = [...new Set([...seguidasIds, ...miembroIds])]

        const [misRaw, destacadasRaw, nuevasRaw, expiranRaw] = await Promise.all([
          // MIS EMPRESAS: las que sigo + aquellas donde soy cliente. Las segundas
          // se incluyen aunque no las siga porque son suyas de verdad — y porque
          // es el único camino por el que un cliente de una empresa de práctica (o
          // de una que aún no se publicó) ve sus propias promociones.
          misEmpresasIds.length > 0
            ? tx.promocion.findMany({
                where: {
                  ...promoDeMisEmpresas(now),
                  companyId: { in: misEmpresasIds },
                  // Públicas de cualquiera de las mías + privadas solo donde soy
                  // cliente: una promo privada es para los miembros, no para
                  // cualquiera que le dio a seguir.
                  AND: [
                    {
                      OR: [
                        { visibilidad: 'publica' },
                        ...(miembroIds.length > 0
                          ? [{ visibilidad: 'privada', companyId: { in: miembroIds } }]
                          : []),
                        ...(dbUser && miembroIds.length > 0 ? [promocionExclusivaPara({ supabaseId: dbUser.supabaseId })] : []),
                      ],
                    },
                  ],
                },
                select: PROMO_SELECT,
                orderBy: [{ prioridad: 'desc' }, { isFeatured: 'desc' }, { publicadaEn: 'desc' }],
                take: 30,
              })
            : Promise.resolve([]),
          tx.promocion.findMany({
            where: { ...promoVigente(now), isFeatured: true },
            select: PROMO_SELECT,
            orderBy: [{ featuredOrder: 'asc' }, { publicadaEn: 'desc' }],
            take: 12,
          }),
          tx.promocion.findMany({
            where: { ...promoVigente(now), publicadaEn: { gte: hace14dias } },
            select: PROMO_SELECT,
            orderBy: { publicadaEn: 'desc' },
            take: 12,
          }),
          tx.promocion.findMany({
            where: {
              ...promoVigente(now),
              vigenciaHasta: { gte: now, lte: en7dias },
            },
            select: PROMO_SELECT,
            orderBy: { vigenciaHasta: 'asc' },
            take: 12,
          }),
        ])

        return { follows, miembroIds, misRaw, destacadasRaw, nuevasRaw, expiranRaw }
      }
    )

  const seguidasIds = follows.map((f) => f.companyId)
  const favoritasIds = new Set(
    follows.filter((f) => f.esFavorita).map((f) => f.companyId)
  )
  const empresasRecomendadas = await getEmpresasRecomendadas(dbUserId, seguidasIds, 4)

  // Favoritas primero dentro de "mis empresas".
  const misEmpresas = [...misRaw].sort((a, b) => {
    const favA = favoritasIds.has(a.company.id) ? 1 : 0
    const favB = favoritasIds.has(b.company.id) ? 1 : 0
    return favB - favA
  }).map(toPublicPromotion)

  // Deduplicación por prioridad de sección.
  const vistos = new Set(misEmpresas.map((p) => p.id))
  const dedupe = (rows: typeof destacadasRaw, limit: number) => {
    const out: PromotionPublic[] = []
    for (const p of rows) {
      if (vistos.has(p.id)) continue
      vistos.add(p.id)
      out.push(toPublicPromotion(p))
      if (out.length >= limit) break
    }
    return out
  }

  const destacadas = dedupe(destacadasRaw, 6)
  const nuevas = dedupe(nuevasRaw, 6)
  const expiranPronto = dedupe(expiranRaw, 6)

  // Recomendadas: promos vigentes de las empresas sugeridas.
  const recomendadasIds = empresasRecomendadas.map((c) => c.id)
  const recomendadasRaw =
    recomendadasIds.length > 0
      ? await sinEmpresa('social: promos de las empresas recomendadas', (tx) =>
          tx.promocion.findMany({
            where: { ...promoVigente(now), companyId: { in: recomendadasIds } },
            select: PROMO_SELECT,
            orderBy: [{ isFeatured: 'desc' }, { publicadaEn: 'desc' }],
            take: 12,
          })
        )
      : []
  const recomendadas = dedupe(recomendadasRaw, 6)

  return { misEmpresas, destacadas, nuevas, expiranPronto, recomendadas, empresasRecomendadas }
}

/**
 * Empresas sugeridas para seguir: comparten categoría con las que ya sigue
 * (y no las sigue aún). Si no hay coincidencias, cae a las más populares.
 */
async function getEmpresasRecomendadas(
  dbUserId: string,
  seguidasIds: string[],
  limit: number
): Promise<CompanyPublic[]> {
  try {
    const companySelect = {
      id: true,
      name: true,
      slug: true,
      type: true,
      colorPrimario: true,
      description: true,
      logoUrl: true,
      bannerUrl: true,
      galleryImages: true,
      ciudad: true,
      provincia: true,
      pais: true,
      telefono: true,
      whatsapp: true,
      email: true,
      website: true,
      instagram: true,
      facebook: true,
      tiktok: true,
      googleMapsUrl: true,
      horario: true,
      totalMembersCount: true,
      _count: { select: { promociones: promocionesPublicasVigentes() } },
      averageRating: true,
      isFeatured: true,
      createdAt: true,
      categories: { select: { category: { select: { slug: true } } } },
    } as const

    const baseWhere = {
      isPublished: true,
      isActive: true,
      // Recomendar es ofrecer. Una empresa de práctica nunca se le ofrece a
      // nadie: se llega a ella por su enlace de registro o no se llega.
      ...SIN_DEMO,
      ...(seguidasIds.length > 0 && { id: { notIn: seguidasIds } }),
    }

    // Afinidad: categorías de las empresas seguidas + intereses del usuario
    // (F5.2 — el onboarding B2C alimenta directamente las recomendaciones).
    let candidatas: Prisma.CompanyGetPayload<{ select: typeof companySelect }>[] = []

    await sinEmpresa(
      'social: recomendaciones cruzan empresas del marketplace',
      async (tx) => {
        const [cats, intereses] = await Promise.all([
          seguidasIds.length > 0
            ? tx.companyToCategory.findMany({
                where: { companyId: { in: seguidasIds } },
                select: { categoryId: true },
              })
            : Promise.resolve([]),
          tx.userInteres.findMany({
            where: { userId: dbUserId },
            select: { categoryId: true },
          }),
        ])
        const categoryIds = [
          ...new Set([
            ...cats.map((c) => c.categoryId),
            ...intereses.map((i) => i.categoryId),
          ]),
        ]
        if (categoryIds.length > 0) {
          candidatas = await tx.company.findMany({
            where: {
              ...baseWhere,
              categories: { some: { categoryId: { in: categoryIds } } },
            },
            select: companySelect,
            orderBy: [{ isFeatured: 'desc' }, { activePromotionsCount: 'desc' }],
            take: limit,
          })
        }

        // Respaldo: populares del marketplace.
        if (candidatas.length < limit) {
          const extra = await tx.company.findMany({
            where: {
              ...baseWhere,
              id: { notIn: [...seguidasIds, ...candidatas.map((c) => c.id)] },
            },
            select: companySelect,
            orderBy: [{ isFeatured: 'desc' }, { totalMembersCount: 'desc' }],
            take: limit - candidatas.length,
          })
          candidatas = [...candidatas, ...extra]
        }
      }
    )

    return candidatas.map(({ _count, ...c }) => ({
      ...c,
      activePromotionsCount: _count.promociones,
      categories: c.categories.map((cc) => cc.category.slug),
    })) as CompanyPublic[]
  } catch (e) {
    console.error('[social] getEmpresasRecomendadas', e)
    return []
  }
}

/**
 * BUSCAR DENTRO DE LAS OFERTAS DE SUS PROPIAS EMPRESAS.
 *
 * ────────────────────────────────────────────────────────────────────────────
 * POR QUÉ NO BASTA CON EL BUSCADOR PÚBLICO
 *
 * La vitrina pública (`getPromotionsPublic`) enseña solo promociones
 * `visibilidad: 'publica'` de empresas publicadas. El feed del cliente, en
 * cambio, le muestra también:
 *
 *   · las PRIVADAS de los negocios donde es cliente —son para sus miembros—, y
 *   · las de empresas todavía sin publicar donde ya tiene ficha.
 *
 * Si el buscador mirara solo la vitrina, una oferta que la persona TIENE
 * DELANTE en su inicio contestaría «sin resultados» al escribir su nombre. Es
 * exactamente el mismo fallo que el de las promociones sin fecha de fin, con
 * otra cara: el buscador contradiciendo a la pantalla de al lado.
 *
 * ────────────────────────────────────────────────────────────────────────────
 * QUÉ LO ACOTA
 *
 * `companyId: { in: … }` con las empresas que la persona sigue o donde tiene
 * ficha, resueltas aquí dentro a partir de su `dbUserId`. Las privadas solo se
 * incluyen donde es CLIENTE: seguir a un negocio no da acceso a lo que reserva
 * para sus miembros.
 */
export async function buscarEnMisEmpresas(
  dbUserId: string,
  filtros: { texto?: string; categoria?: string },
  limite = 30
): Promise<PromotionPublic[]> {
  const texto = filtros.texto?.trim()
  const categoria = filtros.categoria?.trim()
  if (!texto && !categoria) return []

  const now = new Date()
  try {
    const promotions = await sinEmpresa('social: buscar en las ofertas de mis empresas', async (tx) => {
      const [follows, dbUser] = await Promise.all([
        tx.companyFollow.findMany({ where: { userId: dbUserId }, select: { companyId: true } }),
        tx.user.findUnique({ where: { id: dbUserId }, select: { supabaseId: true } }),
      ])
      const miembroIds = dbUser
        ? (
            await tx.cliente.findMany({
              where: { supabaseId: dbUser.supabaseId },
              select: { companyId: true },
            })
          ).map((c) => c.companyId)
        : []
      const misIds = [...new Set([...follows.map((f) => f.companyId), ...miembroIds])]
      if (misIds.length === 0) return []

      return tx.promocion.findMany({
        where: {
          ...promoDeMisEmpresas(now),
          companyId: { in: misIds },
          ...(categoria && {
            company: {
              isActive: true,
              categories: { some: { category: { slug: categoria } } },
            },
          }),
          // Tres `OR` en juego —vigencia, visibilidad y texto—: los dos que no
          // son la vigencia van dentro de `AND`, porque en el primer nivel
          // Prisma se queda con el último y los otros desaparecen sin ruido.
          AND: [
            {
              OR: [
                { visibilidad: 'publica' },
                ...(miembroIds.length > 0
                  ? [{ visibilidad: 'privada', companyId: { in: miembroIds } }]
                  : []),
                ...(dbUser && miembroIds.length > 0 ? [promocionExclusivaPara({ supabaseId: dbUser.supabaseId })] : []),
              ],
            },
            ...(texto
              ? [
                  {
                    OR: [
                      { titulo: { contains: texto, mode: 'insensitive' as const } },
                      { descripcion: { contains: texto, mode: 'insensitive' as const } },
                    ],
                  },
                ]
              : []),
          ],
        },
        select: PROMO_SELECT,
        orderBy: [{ prioridad: 'desc' }, { publicadaEn: 'desc' }],
        take: limite,
      })
    })
    return promotions.map(toPublicPromotion)
  } catch (e) {
    console.error('[social] buscarEnMisEmpresas', e)
    return []
  }
}

/**
 * LAS OFERTAS DE UN NEGOCIO, EN SU PROPIO PERFIL.
 *
 * ────────────────────────────────────────────────────────────────────────────
 * POR QUÉ NO VALE LA VITRINA PÚBLICA A SECAS
 *
 * El perfil de empresa listaba `getPromotionsPublic({ company })`, que solo
 * trae las `visibilidad: 'publica'`. Un cliente de ese negocio entraba a su
 * perfil —la pantalla que existe para contarle qué ofrece— y no veía las
 * ofertas que el negocio reserva PARA SUS MIEMBROS. Es decir: justamente él,
 * que es el único que puede canjearlas.
 *
 * `esCliente` no lo decide quien llama por su cuenta: se comprueba aquí con la
 * ficha de la persona en ESA empresa. Sin ficha, esta función devuelve lo
 * mismo que la vitrina.
 */
export async function getPromocionesDeEmpresaParaMi(
  companyId: string,
  supabaseId: string | null | undefined,
  limite = 12
): Promise<PromotionPublic[]> {
  const now = new Date()
  try {
    const promotions = await sinEmpresa('social: ofertas de un negocio para quien las mira', async (tx) => {
      const ficha = supabaseId
        ? await tx.cliente.findUnique({
            where: { supabaseId_companyId: { supabaseId, companyId } },
            select: { id: true },
          })
        : null

      return tx.promocion.findMany({
        where: {
          ...promoDeMisEmpresas(now),
          companyId,
          // Sin ficha en este negocio, solo lo público. La comprobación se
          // hace arriba contra la base, no con un dato que venga de la vista.
          // Con ficha ve también las privadas, pero NUNCA las «solo por
          // desbloqueo» (solo quien las tiene habilitadas) ni las exclusivas de otros.
          AND: [
            ficha && supabaseId
              ? { OR: [{ visibilidad: { notIn: ['desbloqueo', 'exclusiva'] } }, promocionExclusivaPara({ supabaseId })] }
              : { visibilidad: 'publica' },
          ],
        },
        select: PROMO_SELECT,
        orderBy: [{ prioridad: 'desc' }, { isFeatured: 'desc' }, { publicadaEn: 'desc' }],
        take: limite,
      })
    })
    // Las suyas primero.
    return promotions.map(toPublicPromotion).sort((a, b) => Number(b.paraTi ?? false) - Number(a.paraTi ?? false))
  } catch (e) {
    console.error('[social] getPromocionesDeEmpresaParaMi', e)
    return []
  }
}

/**
 * Cuántas ofertas reserva un negocio a sus clientes: las que verá quien aún no lo es cuando se una. Solo la CANTIDAD
 * (decisión del dueño, 23-12-2026): ni título ni foto de algo que el negocio marcó como privado.
 */
export async function contarOfertasReservadas(companyId: string): Promise<number> {
  try {
    return await conEmpresa(companyId, (tx) =>
      tx.promocion.count({
        where: { ...promoDeMisEmpresas(new Date()), companyId, visibilidad: 'privada' },
      })
    )
  } catch (e) {
    console.error('[social] contarOfertasReservadas', e)
    return 0
  }
}

// ─── F3.4: Audiencia de la empresa ───────────────────────────────────────────

export interface AudienciaStats {
  seguidores: number
  nuevosSeguidores30d: number
  favoritos: number
  clientesNuevos30d: number
  vistasTotales: number
  compartidasTotales: number
  guardadasTotales: number
  /** % de vistas que terminaron en compartir o guardar. */
  ctr: number
  promos: {
    id: string
    titulo: string
    activo: boolean
    vistas: number
    compartidas: number
    guardadas: number
  }[]
}

/** Métricas de audiencia y engagement de una empresa (panel admin). */
export async function getAudienciaEmpresa(
  companyId: string
): Promise<AudienciaStats> {
  const hace30dias = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)

  const [
    seguidores,
    nuevosSeguidores30d,
    favoritos,
    clientesNuevos30d,
    agregados,
    guardadasTotales,
    promosRaw,
  ] = await conEmpresa(companyId, (tx) =>
    Promise.all([
      tx.companyFollow.count({ where: { companyId } }),
      tx.companyFollow.count({
        where: { companyId, createdAt: { gte: hace30dias } },
      }),
      tx.companyFollow.count({ where: { companyId, esFavorita: true } }),
      tx.cliente.count({
        where: { companyId, createdAt: { gte: hace30dias } },
      }),
      tx.promocion.aggregate({
        where: { companyId },
        _sum: { viewCount: true, shareCount: true },
      }),
      tx.promocionGuardada.count({
        where: { promocion: { companyId } },
      }),
      tx.promocion.findMany({
        where: { companyId },
        select: {
          id: true,
          titulo: true,
          activo: true,
          viewCount: true,
          shareCount: true,
          _count: { select: { guardadaPor: true } },
        },
        orderBy: { viewCount: 'desc' },
        take: 20,
      }),
    ])
  )

  const vistasTotales = agregados._sum.viewCount ?? 0
  const compartidasTotales = agregados._sum.shareCount ?? 0
  const interacciones = compartidasTotales + guardadasTotales
  const ctr = vistasTotales > 0 ? (interacciones / vistasTotales) * 100 : 0

  return {
    seguidores,
    nuevosSeguidores30d,
    favoritos,
    clientesNuevos30d,
    vistasTotales,
    compartidasTotales,
    guardadasTotales,
    ctr,
    promos: promosRaw.map((p) => ({
      id: p.id,
      titulo: p.titulo,
      activo: p.activo,
      vistas: p.viewCount,
      compartidas: p.shareCount,
      guardadas: p._count.guardadaPor,
    })),
  }
}

// ─── F3.4: Novedades para el inicio del cliente ──────────────────────────────

export interface NovedadInicio {
  id: string
  /** 'PROMOCION' | 'MEMBRESIA' | 'EVENTO' | 'NOTICIA' | 'BENEFICIO' */
  tipo: string
  titulo: string
  companyName: string
  companySlug: string
  /** Fecha del evento (eventos) o de publicación (resto). */
  fecha: Date
  href: string
  /** Arte de la promoción o del plan; los posts no tienen (tesela con icono). */
  imagenUrl: string | null
  /** Descripción/contenido para la bajada de una línea. */
  resumen: string | null
  /** Solo promociones: el sello ya formateado («−35%», «2×1»…). */
  descuento: string | null
  /** Solo promociones: fin de vigencia para el «hasta el …». */
  vence: Date | null
  /** Solo membresías: precio y qué incluye, ya redactado. */
  precio: number | null
  /** Solo membresías: «4 lavados · 30 días» o «Ilimitado · 30 días». */
  incluye: string | null
  /**
   * ¿Se publicó en los últimos 14 días?
   *
   * El feed enseña TODO lo que está vigente, no solo lo de esta quincena —un
   * negocio con el mismo plan desde hace tres meses tenía la pantalla vacía—,
   * pero «Novedades» sigue significando algo: esto es lo que deja marcar lo
   * que de verdad es nuevo sin esconder el resto.
   */
  nuevo: boolean
}

/**
 * Novedades de las empresas que el usuario sigue: promociones y membresías
 * VIGENTES, próximos eventos y publicaciones recientes.
 *
 * ────────────────────────────────────────────────────────────────────────────
 * POR QUÉ LO VIGENTE PESA MÁS QUE LO RECIENTE
 *
 * Antes todo entraba por «publicado en los últimos 14 días». Con eso, un
 * negocio que lleva tres meses con la misma promoción —lo normal en una
 * membresía de lavado— tenía la pantalla VACÍA, y el cliente concluía que no
 * había nada que comprar. La quincena no describía el catálogo: lo escondía.
 *
 * Ahora entra lo que está VIGENTE, y lo reciente se MARCA (`nuevo`) en vez de
 * ser el filtro. Así «Novedades» sigue significando algo —lo nuevo se
 * distingue— sin que la pantalla mienta sobre lo que el negocio ofrece.
 *
 * Los posts NO cambian: una noticia de hace tres meses sí es vieja, y un
 * evento pasado ya no sirve para nada. Lo que se corrigió es tratar un
 * catálogo como si fuera un titular.
 *
 * ────────────────────────────────────────────────────────────────────────────
 * YA NO HACE FALTA SEGUIR A NADIE PARA QUE HAYA NOVEDADES
 *
 * MembeGo es un marketplace: quien tiene cuenta ve lo que hay, siga o no a una
 * empresa. Lo de los negocios que sigue va PRIMERO (a igualdad de novedad) y el
 * resto de empresas publicadas completa el feed. Así un cliente recién
 * registrado no se encuentra la pantalla vacía.
 *
 * Lo que NO cambia: las empresas de práctica (`SIN_DEMO`) y las promociones
 * privadas siguen fuera. Una empresa no publicada solo entra si la sigues.
 */
export async function getNovedadesInicio(
  dbUserId: string,
  limit = 6
): Promise<NovedadInicio[]> {
  try {
    const follows = await sinEmpresa(
      'social: novedades de las empresas que el cliente sigue (cruzan empresas)',
      (tx) =>
        tx.companyFollow.findMany({
          where: { userId: dbUserId },
          select: { companyId: true },
        })
    )
    const companyIds = follows.map((f) => f.companyId)
    const seguidas = new Set(companyIds)

    /**
     * Las empresas de práctica quedan fuera.
     *
     * Datos de demostración no se mezclan con producción: una empresa de
     * práctica que alguien siguió probando metería ofertas que no existen en
     * el mismo feed que las de verdad, y el cliente no tendría forma de
     * distinguirlas.
     *
     * ESTO ROZA EL BORDE de la regla escrita en `SIN_DEMO`, y queda anotado a
     * propósito. Aquella dice que la exclusión va en lo que DESCUBRE empresas
     * —donde no las pidió quien mira— y NO en lo que la persona ya tiene,
     * porque si no «el entrenamiento enseñaría pantallas vacías». Seguir a una
     * empresa es pedirla, así que este feed cae justo en medio.
     *
     * Se resuelve hacia excluir porque el coste de equivocarse no es simétrico:
     * una pantalla de novedades sin la empresa de práctica es un hueco durante
     * el entrenamiento; una oferta de práctica mezclada con las reales es un
     * cliente que va al negocio a reclamar algo que no existe.
     */
    const empresaReal: { company: Prisma.CompanyWhereInput } = {
      company: {
        ...SIN_DEMO,
        // Las que sigo, publicadas o no; el resto, solo si están publicadas.
        OR: [{ id: { in: companyIds } }, { isActive: true, isPublished: true }],
      },
    }
    // Se piden de más para que lo seguido no quede fuera del corte por orden
    // de fecha: el recorte real es el de abajo, ya con la prioridad aplicada.
    const pedir = limit * 3

    const now = new Date()
    const hace14dias = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000)
    const esNuevo = (d: Date | null | undefined) => d != null && d >= hace14dias
    const companySel = { select: { name: true, slug: true } } as const

    const [promos, planes, posts] = await sinEmpresa(
      'social: novedades de empresas seguidas (cruzan empresas)',
      (tx) =>
        Promise.all([
          tx.promocion.findMany({
            where: {
              ...empresaReal,
              activo: true,
              // Las archivadas y las privadas no son novedades de nadie: las
              // primeras el negocio las retiró, y las segundas solo las ven
              // sus propios miembros desde otra pantalla.
              archivada: false,
              visibilidad: 'publica',
              // Una promoción programada a futuro todavía no es novedad: el
              // listado público ya la esconde hasta su fecha. Sin esta línea
              // salía aquí, marcada como «nueva», antes de poder usarse.
              vigenciaDesde: { lte: now },
              OR: [{ vigenciaHasta: null }, { vigenciaHasta: { gte: now } }],
            },
            select: {
              id: true,
              titulo: true,
              descripcion: true,
              imagenUrl: true,
              descuento: true,
              tipo: true,
              vigenciaHasta: true,
              publicadaEn: true,
              companyId: true,
              company: companySel,
            },
            orderBy: { publicadaEn: 'desc' },
            take: pedir,
          }),
          // MEMBRESÍAS. No existía en el feed, y es lo que el negocio más
          // quiere vender: un cliente que sigue al lavadero veía sus noticias
          // y no sus planes. `activo` es el único estado que tiene un plan —no
          // hay vigencia ni archivado— así que eso es exactamente «vigente».
          tx.plan.findMany({
            where: { ...empresaReal, activo: true },
            select: {
              id: true,
              nombre: true,
              descripcion: true,
              imagenUrl: true,
              precio: true,
              esIlimitado: true,
              lavadosIncluidos: true,
              vigenciaDias: true,
              createdAt: true,
              companyId: true,
              company: companySel,
            },
            orderBy: [{ createdAt: 'desc' }, { orden: 'asc' }],
            take: pedir,
          }),
          tx.companyPost.findMany({
            where: {
              ...empresaReal,
              activo: true,
              OR: [
                // Eventos futuros…
                { tipo: 'EVENTO', fechaEvento: { gte: now } },
                // …y noticias/beneficios recientes.
                { tipo: { not: 'EVENTO' }, publicadaEn: { gte: hace14dias } },
              ],
            },
            select: {
              id: true,
              tipo: true,
              titulo: true,
              contenido: true,
              fechaEvento: true,
              publicadaEn: true,
              companyId: true,
              company: companySel,
            },
            orderBy: { publicadaEn: 'desc' },
            take: pedir,
          }),
        ])
    )

    const items: (NovedadInicio & { seguida: boolean })[] = [
      ...promos.map((p) => ({
        id: p.id,
        tipo: 'PROMOCION',
        titulo: p.titulo,
        companyName: p.company.name,
        companySlug: p.company.slug,
        fecha: p.publicadaEn,
        href: `/cliente/promociones/${p.id}`,
        imagenUrl: p.imagenUrl,
        resumen: p.descripcion,
        descuento: p.descuento != null ? formatDescuento(Number(p.descuento), p.tipo) : null,
        vence: p.vigenciaHasta,
        precio: null,
        incluye: null,
        nuevo: esNuevo(p.publicadaEn),
        seguida: seguidas.has(p.companyId),
      })),
      ...planes.map((p) => ({
        id: p.id,
        tipo: 'MEMBRESIA',
        titulo: p.nombre,
        companyName: p.company.name,
        companySlug: p.company.slug,
        fecha: p.createdAt,
        // La ficha pública del plan, que ya existe y es la misma que se abre al
        // compartir el enlace. Mandar a `/cliente/planes` daría una lista
        // donde el cliente tendría que volver a buscar lo que acaba de tocar.
        href: `/plan/${p.id}`,
        imagenUrl: p.imagenUrl,
        resumen: p.descripcion,
        descuento: null,
        vence: null,
        precio: Number(p.precio),
        incluye: resumenDePlan(p.esIlimitado, p.lavadosIncluidos, p.vigenciaDias),
        nuevo: esNuevo(p.createdAt),
        seguida: seguidas.has(p.companyId),
      })),
      ...posts.map((p) => ({
        id: p.id,
        tipo: p.tipo as string,
        titulo: p.titulo,
        companyName: p.company.name,
        companySlug: p.company.slug,
        fecha: p.tipo === 'EVENTO' && p.fechaEvento ? p.fechaEvento : p.publicadaEn,
        href: `/cliente/empresas/${p.company.slug}`,
        imagenUrl: null,
        resumen: p.contenido,
        descuento: null,
        vence: null,
        precio: null,
        incluye: null,
        nuevo: esNuevo(p.publicadaEn),
        seguida: seguidas.has(p.companyId),
      })),
    ]

    // Lo NUEVO primero y, dentro de cada grupo, lo más reciente. Sin el primer
    // criterio, un plan de hace seis meses empujaría fuera del corte la
    // promoción que se publicó ayer, y la pantalla dejaría de avisar de lo que
    // sí es novedad — que es para lo que el cliente la abre.
    items.sort((a, b) => {
      if (a.nuevo !== b.nuevo) return a.nuevo ? -1 : 1
      // A igualdad de novedad, primero lo de los negocios que sigo.
      if (a.seguida !== b.seguida) return a.seguida ? -1 : 1
      return new Date(b.fecha).getTime() - new Date(a.fecha).getTime()
    })
    return items.slice(0, limit).map(({ seguida: _seguida, ...resto }) => resto)
  } catch (e) {
    console.error('[social] getNovedadesInicio', e)
    return []
  }
}

// ─── F5.2: Onboarding del cliente ────────────────────────────────────────────

export interface OnboardingClienteItem {
  key: string
  label: string
  done: boolean
  href: string
  cta: string
}

export interface OnboardingCliente {
  items: OnboardingClienteItem[]
  completados: number
  total: number
}

/**
 * Checklist B2C calculado desde datos reales (retomable por diseño):
 * cuenta → perfil → intereses → primera membresía. Seguir empresas dejó de ser
 * un paso: es opcional y no condiciona nada de lo que el cliente ve.
 */
export async function getOnboardingCliente(
  dbUserId: string,
  supabaseId: string
): Promise<OnboardingCliente> {
  const [cliente, intereses, memberships] = await sinEmpresa(
    'social: onboarding cruza las empresas del cliente (cliente por supabaseId, intereses y follows por usuario)',
    (tx) =>
      Promise.all([
        tx.cliente.findFirst({
          where: { supabaseId },
          select: { fechaNacimiento: true, telefono: true },
        }),
        tx.userInteres.count({ where: { userId: dbUserId } }),
        tx.membership.count({
          where: { cliente: { supabaseId } },
        }),
      ])
  )

  const items: OnboardingClienteItem[] = [
    {
      key: 'cuenta',
      label: 'Cuenta creada',
      done: true,
      href: '/cliente/perfil',
      cta: '',
    },
    {
      key: 'perfil',
      // El teléfono y la fecha de nacimiento son opcionales en el registro:
      // aquí es donde se SUGIERE completarlos (nunca se exigen).
      label: 'Perfil completado (teléfono y fecha de nacimiento)',
      done: !!cliente?.fechaNacimiento && !!cliente?.telefono,
      href: '/cliente/perfil',
      cta: 'Completar perfil',
    },
    {
      key: 'intereses',
      label: 'Intereses seleccionados',
      done: intereses > 0,
      href: '/cliente/intereses',
      cta: 'Elegir intereses',
    },
    {
      key: 'membresia',
      label: 'Primera membresía',
      done: memberships > 0,
      href: '/cliente/explorar',
      cta: 'Explorar planes',
    },
  ]

  return {
    items,
    completados: items.filter((i) => i.done).length,
    total: items.length,
  }
}
