'use server'

import { revalidatePath } from 'next/cache'
import type { PostTipo } from '@prisma/client'
import { requireSection } from '@/lib/auth/guards'
import { resolveCompanyId } from '@/lib/auth/company-context'
import { conEmpresa, sinEmpresa } from '@/lib/tenant'
import { zonaSegura } from '@/lib/zona-horaria'
import { utcDesdeLocal } from '@/modules/citas/disponibilidad'
import { getRegionalPrefs } from '@/modules/empresas/regional'
import { notificarSeguidoresEmpresa } from '@/modules/notificaciones/service'

// F3.3: CRUD de publicaciones de empresa (eventos, noticias, beneficios).
// Mismo modelo de aislamiento que promocionActions: cada empresa administra
// únicamente sus publicaciones.

export interface PostState {
  error?: string
  success?: boolean
}

const TIPOS: PostTipo[] = ['EVENTO', 'NOTICIA', 'BENEFICIO']

const TIPO_NOTIF: Record<PostTipo, { titulo: string }> = {
  EVENTO: { titulo: '¡Nuevo evento!' },
  NOTICIA: { titulo: 'Novedad de la empresa' },
  BENEFICIO: { titulo: '¡Nuevo beneficio para miembros!' },
}

/** «2027-01-10T18:00», sin zona, es la hora del NEGOCIO: leída con la del servidor, un evento de las 6 salía a las 2. */
async function fechaDelEvento(raw: string, companyId: string): Promise<Date | null> {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(?::\d{2})?$/.exec(raw)
  const fecha = m ? utcDesdeLocal(m[1]!, m[2]!, zonaSegura((await getRegionalPrefs(companyId))?.zonaHoraria)) : raw ? new Date(raw) : null
  return fecha && !Number.isNaN(fecha.getTime()) ? fecha : null
}

async function parsePost(formData: FormData, companyId: string) {
  const tipo = String(formData.get('tipo') ?? '') as PostTipo
  const titulo = String(formData.get('titulo') ?? '').trim()
  const contenido = String(formData.get('contenido') ?? '').trim()
  const imagenUrl = String(formData.get('imagenUrl') ?? '').trim() || null
  const lugar = String(formData.get('lugar') ?? '').trim() || null
  const campanaRaw = String(formData.get('campanaId') ?? '').trim()
  const campanaId = campanaRaw && campanaRaw !== 'none' ? campanaRaw : null
  const fechaEventoRaw = String(formData.get('fechaEvento') ?? '').trim()
  const fechaEvento = await fechaDelEvento(fechaEventoRaw, companyId)

  if (!TIPOS.includes(tipo)) return { error: 'Tipo de publicación inválido.' as const }
  if (!titulo || !contenido) {
    return { error: 'Título y contenido son obligatorios.' as const }
  }
  if (tipo === 'EVENTO' && !fechaEvento) {
    return { error: 'Los eventos requieren fecha.' as const }
  }

  return {
    data: {
      tipo,
      titulo,
      contenido,
      imagenUrl,
      lugar: tipo === 'EVENTO' ? lugar : null,
      fechaEvento: tipo === 'EVENTO' ? fechaEvento : null,
      campanaId,
    },
  }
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

function revalidatePosts() {
  revalidatePath('/admin/publicaciones')
  revalidatePath('/empresas', 'layout')
}

export async function crearPost(
  _prev: PostState,
  formData: FormData
): Promise<PostState> {
  const user = await requireSection('publicaciones', 'crear')
  if (!user) return { error: 'No autorizado.' }

  const companyId =
    // Superadmin: companyId del form o, si no viene, la empresa ACTIVA del
    // selector del panel. Staff: siempre la de su sesión.
    (await resolveCompanyId(user, formData)) ?? ''
  if (!companyId) return { error: 'Empresa requerida.' }

  const parsed = await parsePost(formData, companyId)
  if ('error' in parsed) return { error: parsed.error }

  const campanaError = await validarCampana(parsed.data.campanaId, companyId)
  if (campanaError) return { error: campanaError }

  try {
    await conEmpresa(companyId, (tx) =>
      tx.companyPost.create({
        data: { companyId, ...parsed.data },
      })
    )

    // Solo los seguidores reciben la notificación.
    await notificarSeguidoresEmpresa(companyId, {
      tipo: 'SISTEMA',
      titulo: TIPO_NOTIF[parsed.data.tipo].titulo,
      mensaje: parsed.data.titulo,
      href: '/cliente/empresas',
    })

    revalidatePosts()
    return { success: true }
  } catch (e) {
    console.error('[post] crear', e)
    return { error: 'Ocurrió un error. Intenta de nuevo.' }
  }
}

export async function actualizarPost(
  _prev: PostState,
  formData: FormData
): Promise<PostState> {
  const user = await requireSection('publicaciones', 'editar')
  if (!user) return { error: 'No autorizado.' }

  const id = String(formData.get('id') ?? '')
  if (!id) return { error: 'Publicación no especificada.' }

  const activo = String(formData.get('activo') ?? 'true') === 'true'

  try {
    const post = await sinEmpresa('publicación por id sin conocer la empresa', (tx) =>
      tx.companyPost.findUnique({
        where: { id },
        select: { companyId: true },
      })
    )
    if (!post) return { error: 'Publicación no encontrada.' }
    if (
      user.metadata.role !== 'SUPERADMIN' &&
      post.companyId !== user.metadata.companyId
    ) {
      return { error: 'No autorizado.' }
    }

    const parsed = await parsePost(formData, post.companyId)
    if ('error' in parsed) return { error: parsed.error }
    const campanaError = await validarCampana(parsed.data.campanaId, post.companyId)
    if (campanaError) return { error: campanaError }

    await conEmpresa(post.companyId, (tx) =>
      tx.companyPost.update({
        where: { id },
        data: { ...parsed.data, activo },
      })
    )

    revalidatePosts()
    return { success: true }
  } catch (e) {
    console.error('[post] actualizar', e)
    return { error: 'Ocurrió un error. Intenta de nuevo.' }
  }
}

export async function eliminarPost(
  _prev: PostState,
  formData: FormData
): Promise<PostState> {
  const user = await requireSection('publicaciones', 'eliminar')
  if (!user) return { error: 'No autorizado.' }

  const id = String(formData.get('id') ?? '')
  if (!id) return { error: 'Publicación no especificada.' }

  try {
    const post = await sinEmpresa('publicación por id sin conocer la empresa', (tx) =>
      tx.companyPost.findUnique({
        where: { id },
        select: { companyId: true },
      })
    )
    if (!post) return { error: 'Publicación no encontrada.' }
    if (
      user.metadata.role !== 'SUPERADMIN' &&
      post.companyId !== user.metadata.companyId
    ) {
      return { error: 'No autorizado.' }
    }

    await conEmpresa(post.companyId, (tx) => tx.companyPost.delete({ where: { id } }))

    revalidatePosts()
    return { success: true }
  } catch (e) {
    console.error('[post] eliminar', e)
    return { error: 'Ocurrió un error. Intenta de nuevo.' }
  }
}
