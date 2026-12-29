'use server'

/**
 * LAS TARJETAS DE PORTADA QUE ARMA LA EMPRESA (diseño nuevo): guardar, encender, ordenar y quitar.
 *
 * La empresa sale de la sesión y nunca de lo que mande el navegador. La puerta es la del editor de inicio (sección
 * `personalizacion` + capacidad HOME_BUILDER) más el interruptor del diseño nuevo: apagado, no se puede guardar nada.
 */
import { revalidatePath, updateTag } from 'next/cache'
import { requireSection } from '@/lib/auth/guards'
import { resolveCompanyId } from '@/lib/auth/company-context'
import { getSupabaseUrl } from '@/lib/env'
import { conEmpresa } from '@/lib/tenant'
import { tieneCapacidad } from '@/modules/capacidades/resolver'
import { redisenoEncendido } from '@/modules/rediseno/interruptor'
import { colorDominanteDeUrl } from './color-dominante'
import { esImagenDeBannerPropia } from './imagen-banner'
import { EntradaTarjeta, MAX_TARJETAS_POR_EMPRESA, instanteDeDia, partirDestino } from './tarjetas-portada'
import { TARJETAS_TAG, destinosDeEmpresa, empresaDePortada } from './tarjetas-portada-datos'

export type ResultadoTarjeta = { ok: true } | { ok: false; error: string }

const NO = { ok: false, error: 'No autorizado.' } as const
const PERDIDA = { ok: false, error: 'No encontramos esa tarjeta.' } as const

async function empresaQueEdita(): Promise<string | null> {
  const user = await requireSection('personalizacion')
  if (!user || !(await redisenoEncendido(user.email))) return null
  const companyId = await resolveCompanyId(user)
  return companyId && (await tieneCapacidad(companyId, 'HOME_BUILDER')) ? companyId : null
}

function refrescar() {
  updateTag(TARJETAS_TAG)
  revalidatePath('/admin/personalizacion/portada', 'layout')
  revalidatePath('/cliente/inicio')
}

export async function guardarTarjeta(id: string | null, entrada: unknown): Promise<ResultadoTarjeta> {
  const companyId = await empresaQueEdita()
  if (!companyId) return NO
  const leida = EntradaTarjeta.safeParse(entrada)
  if (!leida.success) return { ok: false, error: leida.error.issues[0]?.message ?? 'Revisa los datos.' }
  const d = leida.data
  const empresa = await empresaDePortada(companyId)
  if (!empresa) return { ok: false, error: 'Publica tu negocio en el marketplace antes de armar su portada.' }
  const elegido = partirDestino(d.destino)!
  const destinos = await destinosDeEmpresa(empresa, 'app')
  if (!destinos.some((x) => x.tipo === elegido.tipo && x.id === elegido.id)) {
    return { ok: false, error: 'Eso a lo que quieres llevar ya no está publicado. Elige otro destino.' }
  }

  const previa = id ? await conEmpresa(companyId, (tx) => tx.tarjetaPortada.findFirst({ where: { id, companyId } })) : null
  if (id && !previa) return PERDIDA
  // La foto es una subida para la portada o una que la empresa ya tiene: nunca una dirección cualquiera.
  const marca = await conEmpresa(companyId, (tx) => tx.company.findUnique({ where: { id: companyId }, select: { bannerUrl: true, galleryImages: true } }))
  const propias = [previa?.foto, marca?.bannerUrl, ...(marca?.galleryImages ?? []), ...destinos.flatMap((x) => [x.foto, x.imagen])]
  if (!propias.includes(d.foto) && !esImagenDeBannerPropia(d.foto, companyId, getSupabaseUrl())) return { ok: false, error: 'Sube la foto desde aquí.' }

  const base = `${getSupabaseUrl().replace(/\/+$/, '')}/storage/v1/object/public/`
  const colorDominante = previa?.foto === d.foto && previa.colorDominante ? previa.colorDominante : await colorDominanteDeUrl(d.foto, base).catch(() => null)
  const datos = {
    destinoTipo: elegido.tipo,
    destinoId: elegido.id,
    foto: d.foto,
    titulo: d.titulo,
    linea: d.linea,
    boton: d.boton,
    letrasOscuras: d.letrasOscuras,
    desde: instanteDeDia(d.desde),
    hasta: instanteDeDia(d.hasta, true),
    colorDominante,
  }

  const r = await conEmpresa(companyId, async (tx): Promise<ResultadoTarjeta> => {
    if (id) {
      await tx.tarjetaPortada.updateMany({ where: { id, companyId }, data: datos })
      return { ok: true }
    }
    const [cuantas, primera] = await Promise.all([
      tx.tarjetaPortada.count({ where: { companyId } }),
      tx.tarjetaPortada.findFirst({ where: { companyId }, orderBy: { orden: 'asc' }, select: { orden: true } }),
    ])
    if (cuantas >= MAX_TARJETAS_POR_EMPRESA) return { ok: false, error: `Puedes tener hasta ${MAX_TARJETAS_POR_EMPRESA} tarjetas. Elimina una para agregar otra.` }
    // La nueva va primero, como en la demo.
    await tx.tarjetaPortada.create({ data: { ...datos, companyId, orden: primera ? primera.orden - 1 : 0 } })
    return { ok: true }
  })
  if (r.ok) refrescar()
  return r
}

export async function alternarTarjeta(id: string, activa: boolean): Promise<ResultadoTarjeta> {
  const companyId = await empresaQueEdita()
  if (!companyId) return NO
  const { count } = await conEmpresa(companyId, (tx) => tx.tarjetaPortada.updateMany({ where: { id, companyId }, data: { activa: activa === true } }))
  if (count === 0) return PERDIDA
  refrescar()
  return { ok: true }
}

export async function moverTarjeta(id: string, hacia: 'arriba' | 'abajo'): Promise<ResultadoTarjeta> {
  const companyId = await empresaQueEdita()
  if (!companyId) return NO
  const movida = await conEmpresa(companyId, async (tx) => {
    const filas = await tx.tarjetaPortada.findMany({ where: { companyId }, orderBy: [{ orden: 'asc' }, { createdAt: 'desc' }, { id: 'asc' }], select: { id: true } })
    const i = filas.findIndex((f) => f.id === id)
    const j = hacia === 'arriba' ? i - 1 : i + 1
    if (i < 0) return false
    if (j < 0 || j >= filas.length) return true
    ;[filas[i], filas[j]] = [filas[j], filas[i]]
    for (const [orden, f] of filas.entries()) await tx.tarjetaPortada.updateMany({ where: { id: f.id, companyId }, data: { orden } })
    return true
  })
  if (!movida) return PERDIDA
  refrescar()
  return { ok: true }
}

export async function eliminarTarjeta(id: string): Promise<ResultadoTarjeta> {
  const companyId = await empresaQueEdita()
  if (!companyId) return NO
  const { count } = await conEmpresa(companyId, (tx) => tx.tarjetaPortada.deleteMany({ where: { id, companyId } }))
  if (count === 0) return PERDIDA
  refrescar()
  return { ok: true }
}
