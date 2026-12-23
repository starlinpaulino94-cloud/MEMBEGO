'use server'

import { revalidatePath, revalidateTag } from 'next/cache'
import { Prisma } from '@prisma/client'
import { requireAdminUser, requireSection } from '@/lib/auth/guards'
import { resolveCompanyId } from '@/lib/auth/company-context'
import { conEmpresa, sinEmpresa } from '@/lib/tenant'
import { slugDisponible } from '@/modules/promociones/slug'
import { notificarSeguidoresEmpresa } from '@/modules/notificaciones/service'
import { avisarAudiencia } from '@/modules/admin/audienciaAviso'
import { guardarAudiencia, prepararAudiencia, type FilaDeAudiencia } from '@/modules/admin/audienciaPromocion'
import { VISIBILIDAD_EXCLUSIVA } from '@/lib/promociones'
import { leerPromocionDeFormulario, type ErroresPromocion, type ValoresPromocion } from '@/modules/promociones/formulario'
import {
  syncCreate, syncUpdate, syncStatusChange, syncDelete, syncDuplicate,
  type LegacyPromoData,
} from '@/modules/promociones/bridge'

export interface PromocionState {
  error?: string
  /** Qué campo falló y qué se le dice: el formulario lo enlaza con su campo (`aria-describedby`). */
  campos?: ErroresPromocion
  /** Lo que se había escrito, para no vaciar el formulario al fallar. */
  valores?: ValoresPromocion
  success?: boolean
  /** Al CREAR: el id de la promoción nueva, para ofrecer destacarla en el inicio. */
  promocionId?: string
  /** Al guardar una EXCLUSIVA: a cuántas personas se avisó ahora. */
  avisadas?: number
}

function toBridgeData(d: {
  titulo: string; descripcion: string; imagenUrl?: string | null;
  tipo: string; descuento?: number | null; codigo?: string | null;
  visibilidad: string; vigenciaDesde: Date; vigenciaHasta?: Date | null;
  maxCanjes?: number | null; prioridad: number; campanaId?: string | null;
}): LegacyPromoData {
  return {
    titulo: d.titulo,
    descripcion: d.descripcion,
    imagenUrl: d.imagenUrl ?? null,
    tipo: d.tipo,
    descuento: d.descuento ?? null,
    codigo: d.codigo ?? null,
    visibilidad: d.visibilidad,
    vigenciaDesde: d.vigenciaDesde,
    vigenciaHasta: d.vigenciaHasta ?? null,
    maxCanjes: d.maxCanjes ?? null,
    prioridad: d.prioridad,
    campanaId: d.campanaId ?? null,
  }
}

/**
 * Share Engine: persiste los textos de compartición en un update APARTE y
 * defensivo — si la columna shareConfig aún no existe (migración 20260757
 * pendiente), crear/editar la promoción sigue funcionando y solo se pierde
 * la personalización.
 */
async function guardarShareConfig(
  id: string,
  companyId: string,
  share: { shareTitulo: string | null; shareDescripcion: string | null }
) {
  const config =
    share.shareTitulo || share.shareDescripcion
      ? { ogTitulo: share.shareTitulo, ogDescripcion: share.shareDescripcion }
      : Prisma.DbNull
  await conEmpresa(companyId, (tx) =>
    tx.promocion
      .update({ where: { id }, data: { shareConfig: config } })
      .catch((e) => console.error('[promocion] shareConfig:', e))
  )
}

/**
 * Slug público libre dentro de la empresa.
 *
 * Se calcula UNA VEZ, al crear (o la primera vez que se edita una promoción
 * vieja que aún no lo tiene). Nunca se recalcula al cambiar el título: un
 * enlace ya compartido por WhatsApp seguiría circulando y moriría.
 */
async function asignarSlug(companyId: string, titulo: string): Promise<string> {
  const existentes = await conEmpresa(companyId, (tx) =>
    tx.promocion
      .findMany({
        where: { companyId, slug: { not: null } },
        select: { slug: true },
      })
      .catch(() => [] as { slug: string | null }[])
  )
  return slugDisponible(
    titulo,
    existentes.map((p) => p.slug ?? '').filter(Boolean)
  )
}

/** Valida que la campaña exista y pertenezca a la empresa. */
async function validarCampana(
  campanaId: string | null,
  companyId: string
): Promise<string | null> {
  if (!campanaId) return null
  const campana = await conEmpresa(companyId, (tx) =>
    tx.campana.findUnique({
      where: { id: campanaId },
      select: { companyId: true },
    })
  )
  if (!campana || campana.companyId !== companyId) return 'Campaña inválida.'
  return null
}

function revalidatePromos() {
  revalidatePath('/admin/promociones')
  revalidatePath('/superadmin/operaciones')
  revalidatePath('/cliente/promociones')
  revalidatePath('/promociones')
  revalidatePath('/')
  // Invalida la caché del marketplace público al instante (punto 2 Enterprise).
  revalidateTag('marketplace', 'max')
}

/** Devuelve la promo solo si pertenece a la empresa del usuario (o superadmin). */
async function promoDeMiEmpresa(id: string, user: NonNullable<Awaited<ReturnType<typeof requireAdminUser>>>) {
  const promo = await sinEmpresa('promoción por id sin conocer la empresa', (tx) =>
    tx.promocion.findUnique({
      where: { id },
      select: { id: true, companyId: true, titulo: true, activo: true, archivada: true, slug: true },
    })
  )
  if (!promo) return null
  if (
    user.metadata.role !== 'SUPERADMIN' &&
    promo.companyId !== user.metadata.companyId
  ) {
    return null
  }
  return promo
}

export async function crearPromocion(
  _prev: PromocionState,
  formData: FormData
): Promise<PromocionState> {
  const user = await requireSection('promociones', 'crear')
  if (!user) return { error: 'No autorizado.' }

  const companyId =
    // Superadmin: companyId del form o, si no viene, la empresa ACTIVA del
    // selector del panel. Staff: siempre la de su sesión.
    (await resolveCompanyId(user, formData)) ?? ''
  if (!companyId) return { error: 'Empresa requerida.' }

  const leido = leerPromocionDeFormulario(formData)
  if (!leido.ok) return { error: leido.error, campos: leido.campos, valores: leido.valores }
  const parsed = leido

  const campanaError = await validarCampana(parsed.data.campanaId, companyId)
  if (campanaError) return { error: campanaError, campos: { campanaId: campanaError } }

  try {
    // Exclusiva: se comprueba a quién va ANTES de crear nada; una sin destinatarios no la vería nadie.
    const exclusiva = parsed.data.visibilidad === VISIBILIDAD_EXCLUSIVA
    let filas: FilaDeAudiencia[] = []
    if (exclusiva) {
      const audiencia = await prepararAudiencia(companyId, parsed.audiencia)
      if (!audiencia.ok) return { error: audiencia.error, campos: { audiencia: audiencia.error } }
      filas = audiencia.filas
    }

    // Carrera posible: dos personas creando la misma promoción a la vez leen
    // los mismos slugs ocupados. El índice único es el árbitro; si choca, se
    // desempata con una marca de tiempo en vez de fallarle al usuario.
    const slug = await asignarSlug(companyId, parsed.data.titulo)
    const legacy = await conEmpresa(companyId, (tx) =>
      tx.promocion
        .create({ data: { companyId, ...parsed.data, slug } })
        .catch(async (e) => {
          if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
            return tx.promocion.create({
              data: {
                companyId,
                ...parsed.data,
                slug: `${slug.slice(0, 50)}-${Date.now().toString(36)}`,
              },
            })
          }
          throw e
        })
    )
    if (filas.length) await conEmpresa(companyId, (tx) => guardarAudiencia(tx, companyId, legacy.id, filas))
    await guardarShareConfig(legacy.id, companyId, parsed.share)

    await syncCreate(
      legacy.id, companyId,
      toBridgeData(parsed.data),
      user.metadata.dbUserId,
    )

    // Una exclusiva solo la sabe quien fue elegido: avisar a los seguidores la delataría. Tampoco se ofrece destacarla.
    if (exclusiva) {
      const avisadas = await avisarAudiencia(companyId, legacy.id)
      revalidatePromos()
      return { success: true, avisadas }
    }
    await notificarSeguidoresEmpresa(companyId, {
      tipo: 'PROMOCION_NUEVA',
      titulo: '¡Nueva promoción disponible!',
      mensaje: parsed.data.titulo,
      href: '/cliente/promociones',
    })

    revalidatePromos()
    return { success: true, promocionId: legacy.id }
  } catch (e) {
    console.error('[promocion]', e)
    return { error: 'Ocurrió un error. Intenta de nuevo.' }
  }
}

export async function actualizarPromocion(
  _prev: PromocionState,
  formData: FormData
): Promise<PromocionState> {
  const user = await requireSection('promociones', 'editar')
  if (!user) return { error: 'No autorizado.' }

  const id = String(formData.get('id') ?? '').trim()
  if (!id) return { error: 'Promoción no especificada.' }

  const leido = leerPromocionDeFormulario(formData)
  if (!leido.ok) return { error: leido.error, campos: leido.campos, valores: leido.valores }
  const parsed = leido

  const activo = formData.get('activo') !== 'false'

  try {
    const promo = await promoDeMiEmpresa(id, user)
    if (!promo) return { error: 'Promoción no encontrada.' }

    const campanaError = await validarCampana(parsed.data.campanaId, promo.companyId)
    if (campanaError) return { error: campanaError, campos: { campanaId: campanaError } }

    const exclusiva = parsed.data.visibilidad === VISIBILIDAD_EXCLUSIVA
    let filas: FilaDeAudiencia[] = []
    if (exclusiva) {
      const audiencia = await prepararAudiencia(promo.companyId, parsed.audiencia, id)
      if (!audiencia.ok) return { error: audiencia.error, campos: { audiencia: audiencia.error } }
      filas = audiencia.filas
    }

    // El slug NO se recalcula con el título: solo se rellena si la promoción
    // viene de antes de los enlaces con nombre y aún no tiene uno.
    const slug = promo.slug
      ? undefined
      : await asignarSlug(promo.companyId, parsed.data.titulo)

    // La fila y su audiencia van juntas: a medias, una exclusiva quedaría sin nadie o con los de antes.
    await conEmpresa(promo.companyId, async (tx) => {
      await tx.promocion.update({
        where: { id },
        data: { ...parsed.data, activo, ...(slug ? { slug } : {}) },
      })
      await guardarAudiencia(tx, promo.companyId, id, filas)
    })
    await guardarShareConfig(id, promo.companyId, parsed.share)

    await syncUpdate(id, promo.companyId, toBridgeData(parsed.data), user.metadata.dbUserId)
    if (activo !== promo.activo) {
      await syncStatusChange(id, promo.companyId, activo, promo.archivada ?? false, parsed.data.titulo, user.metadata.dbUserId)
    }
    const avisadas = exclusiva && activo ? await avisarAudiencia(promo.companyId, id) : undefined

    revalidatePromos()
    return { success: true, avisadas }
  } catch (e) {
    console.error('[promocion]', e)
    return { error: 'Ocurrió un error. Intenta de nuevo.' }
  }
}

export async function eliminarPromocion(
  _prev: PromocionState,
  formData: FormData
): Promise<PromocionState> {
  const user = await requireSection('promociones', 'eliminar')
  if (!user) return { error: 'No autorizado.' }

  const id = String(formData.get('id') ?? '').trim()
  if (!id) return { error: 'ID requerido.' }

  try {
    const promo = await promoDeMiEmpresa(id, user)
    if (!promo) return { error: 'Promoción no encontrada.' }

    await syncDelete(promo.id, promo.companyId, promo.titulo)
    await conEmpresa(promo.companyId, (tx) => tx.promocion.delete({ where: { id } }))

    revalidatePromos()
    return { success: true }
  } catch (e) {
    console.error('[promocion]', e)
    return { error: 'Ocurrió un error. Intenta de nuevo.' }
  }
}

/** Pausa (activo=false) o reanuda (activo=true) una promoción. */
export async function alternarPausaPromocion(
  _prev: PromocionState,
  formData: FormData
): Promise<PromocionState> {
  const user = await requireSection('promociones', 'pausar')
  if (!user) return { error: 'No autorizado.' }

  const id = String(formData.get('id') ?? '').trim()
  if (!id) return { error: 'ID requerido.' }

  try {
    const promo = await promoDeMiEmpresa(id, user)
    if (!promo) return { error: 'Promoción no encontrada.' }

    const newActivo = !promo.activo
    await conEmpresa(promo.companyId, (tx) =>
      tx.promocion.update({
        where: { id },
        data: { activo: newActivo },
      })
    )

    await syncStatusChange(id, promo.companyId, newActivo, promo.archivada ?? false, promo.titulo, user.metadata.dbUserId)
    // Al publicar una copia (o reanudar) una exclusiva, avisa a quien aún no lo sabía.
    if (newActivo) await avisarAudiencia(promo.companyId, id)

    revalidatePromos()
    return { success: true }
  } catch (e) {
    console.error('[promocion] pausar', e)
    return { error: 'Ocurrió un error. Intenta de nuevo.' }
  }
}

/** Duplica una promoción como borrador pausado "(Copia)". */
export async function duplicarPromocion(
  _prev: PromocionState,
  formData: FormData
): Promise<PromocionState> {
  const user = await requireSection('promociones', 'duplicar')
  if (!user) return { error: 'No autorizado.' }

  const id = String(formData.get('id') ?? '').trim()
  if (!id) return { error: 'ID requerido.' }

  try {
    const promo = await promoDeMiEmpresa(id, user)
    if (!promo) return { error: 'Promoción no encontrada.' }

    const original = await conEmpresa(promo.companyId, (tx) =>
      tx.promocion.findUniqueOrThrow({ where: { id } })
    )
    const tituloCopia = `${original.titulo} (Copia)`
    const slugCopia = await asignarSlug(original.companyId, tituloCopia)
    const copy = await conEmpresa(promo.companyId, (tx) =>
      tx.promocion.create({
        data: {
          companyId: original.companyId,
          titulo: tituloCopia,
          slug: slugCopia,
          descripcion: original.descripcion,
          imagenUrl: original.imagenUrl,
          tipo: original.tipo,
          descuento: original.descuento,
          codigo: original.codigo,
          visibilidad: original.visibilidad,
          vigenciaDesde: original.vigenciaDesde,
          vigenciaHasta: original.vigenciaHasta,
          maxCanjes: original.maxCanjes,
          prioridad: original.prioridad,
          campanaId: original.campanaId,
          tags: original.tags,
          activo: false,
        },
      })
    )

    await conEmpresa(promo.companyId, async (tx) => {
      const filas = await tx.promocionAudiencia.findMany({
        where: { companyId: original.companyId, promocionId: original.id },
        select: { tipo: true, clienteId: true, planId: true, grupo: true },
      })
      if (filas.length) {
        await tx.promocionAudiencia.createMany({ data: filas.map((f) => ({ ...f, companyId: original.companyId, promocionId: copy.id })) })
      }
    })

    await syncDuplicate(
      id, copy.id, original.companyId,
      toBridgeData({
        titulo: copy.titulo,
        descripcion: copy.descripcion,
        imagenUrl: copy.imagenUrl,
        tipo: copy.tipo,
        descuento: copy.descuento,
        codigo: copy.codigo,
        visibilidad: copy.visibilidad,
        vigenciaDesde: copy.vigenciaDesde,
        vigenciaHasta: copy.vigenciaHasta,
        maxCanjes: copy.maxCanjes,
        prioridad: copy.prioridad,
        campanaId: copy.campanaId,
      }),
      user.metadata.dbUserId,
    )

    revalidatePromos()
    return { success: true }
  } catch (e) {
    console.error('[promocion] duplicar', e)
    return { error: 'Ocurrió un error. Intenta de nuevo.' }
  }
}

/** Archiva (o restaura) una promoción: sale de todos los listados. */
export async function alternarArchivoPromocion(
  _prev: PromocionState,
  formData: FormData
): Promise<PromocionState> {
  const user = await requireSection('promociones', 'archivar')
  if (!user) return { error: 'No autorizado.' }

  const id = String(formData.get('id') ?? '').trim()
  if (!id) return { error: 'ID requerido.' }

  try {
    const promo = await promoDeMiEmpresa(id, user)
    if (!promo) return { error: 'Promoción no encontrada.' }

    const newArchivada = !promo.archivada
    const newActivo = newArchivada ? false : promo.activo
    await conEmpresa(promo.companyId, (tx) =>
      tx.promocion.update({
        where: { id },
        data: { archivada: newArchivada, ...(promo.archivada ? {} : { activo: false }) },
      })
    )

    await syncStatusChange(id, promo.companyId, newActivo, newArchivada, promo.titulo, user.metadata.dbUserId)

    revalidatePromos()
    return { success: true }
  } catch (e) {
    console.error('[promocion] archivar', e)
    return { error: 'Ocurrió un error. Intenta de nuevo.' }
  }
}
