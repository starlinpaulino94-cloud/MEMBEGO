import { conEmpresa } from '@/lib/tenant'
import { rutaDeColeccion, rutaDeExcursion, rutaDePlan, type Espacio } from '@/modules/comercio/rutas'
import { itemsPublicosPorIds } from '@/modules/catalog/publico'
import { formatPrice } from '@/lib/format'
import { getSupabaseUrl } from '@/lib/env'
import { esImagenDeBannerPropia } from './imagen-banner'
import { fotoDeBannerPropio } from './portada'
import type { HeroSlide } from './esquema'
import type { HeroInicio } from './vista'

export async function heroPublico(companyId: string, slide: HeroSlide, espacio: Espacio = 'publico'): Promise<HeroInicio | null> {
  if (slide.empresaId !== companyId || !slide.activa) return null
  // La colección se lee ANTES de abrir la transacción de abajo, no dentro:
  // esa lectura abre la suya, y una dentro de otra pide una segunda conexión
  // del pool mientras la primera sigue ocupada. Solo los ítems que HOY son
  // públicos: si alguno se pausó, la colección sigue con los demás; si no queda
  // ninguno, el banner no se enseña.
  const coleccion = slide.ctaDestino.tipo === 'catalogo' ? await itemsPublicosPorIds(companyId, slide.itemIds).catch(() => []) : []
  if (slide.ctaDestino.tipo === 'catalogo' && coleccion.length === 0) return null
  return conEmpresa(companyId, async (tx) => {
    const empresa = await tx.company.findFirst({
      where: { id: companyId, isActive: true, isPublished: true, esDemo: false },
      select: {
        name: true, slug: true, bannerUrl: true, logoUrl: true, galleryImages: true,
        // El diseño pone la ciudad como sello sobre el hero y una fila
        // «Planes desde …» bajo el texto. Las dos salen de aquí.
        ciudad: true, moneda: true, idioma: true, colorPrimario: true, averageRating: true,
        categories: { select: { category: { select: { slug: true } } } },
      },
    })
    if (!empresa) return null
    const barato = await tx.plan.findFirst({
      where: { companyId, activo: true },
      orderBy: { precio: 'asc' },
      select: { precio: true, vigenciaDias: true },
    })
    const planDesde = barato
      ? `Planes desde ${formatPrice(Number(barato.precio), empresa)} / ${barato.vigenciaDias} días`
      : null
    const base = {
      titulo: slide.titulo, subtitulo: slide.subtitulo, empresa: empresa.name,
      ciudad: empresa.ciudad, cta: slide.ctaTexto, planDesde,
      valoracion: empresa.averageRating != null ? Number(empresa.averageRating) : null,
      color: empresa.colorPrimario && /^#[0-9a-fA-F]{6}$/.test(empresa.colorPrimario) ? empresa.colorPrimario : null,
      formato: slide.formato,
      colorPanel: slide.colorPanel,
      mostrarPie: slide.mostrarPie,
    }
    let href: string
    let imagen: string | null
    // La foto del destino que se sabe SIN letras: la que usa la portada si la imagen del banner trae texto.
    let limpia: string | null = null
    let nombreDestino = ''
    const propias = [empresa.bannerUrl, empresa.logoUrl, ...empresa.galleryImages]
    switch (slide.ctaDestino.tipo) {
      case 'empresa':
        if (slide.ctaDestino.id !== companyId) return null
        href = `/cliente/empresas/${empresa.slug}`
        imagen = empresa.bannerUrl ?? empresa.logoUrl
        nombreDestino = empresa.name
        break
      case 'plan': {
        const plan = await tx.plan.findFirst({ where: { id: slide.ctaDestino.id, companyId, activo: true }, select: { id: true, nombre: true, imagenUrl: true } })
        if (!plan) return null
        href = rutaDePlan(espacio, plan.id)
        imagen = empresa.bannerUrl ?? empresa.logoUrl
        limpia = plan.imagenUrl
        nombreDestino = plan.nombre
        break
      }
      case 'promocion': {
        const ahora = new Date()
        const promo = await tx.promocion.findFirst({
          where: { id: slide.ctaDestino.id, companyId, activo: true, archivada: false, visibilidad: 'publica',
            publicadaEn: { lte: ahora }, vigenciaDesde: { lte: ahora },
            OR: [{ vigenciaHasta: null }, { vigenciaHasta: { gt: ahora } }] },
          select: { id: true, titulo: true, imagenUrl: true, imagenes: true },
        })
        if (!promo) return null
        href = `/cliente/promociones/${promo.id}`
        imagen = promo.imagenUrl
        nombreDestino = promo.titulo
        propias.push(promo.imagenUrl, ...promo.imagenes)
        break
      }
      case 'catalogo': {
        href = rutaDeColeccion(espacio, empresa.slug, coleccion.map((i) => i.id), slide.titulo || null)
        imagen = coleccion.find((i) => i.imageUrl)?.imageUrl ?? empresa.bannerUrl ?? empresa.logoUrl
        limpia = coleccion.find((i) => i.imageUrl)?.imageUrl ?? null
        nombreDestino = coleccion[0].name
        propias.push(...coleccion.map((i) => i.imageUrl))
        break
      }
      case 'excursion': {
        const excursion = await tx.excursion.findFirst({
          where: { id: slide.ctaDestino.id, companyId, estado: 'ACTIVA' },
          select: { slug: true, portadaUrl: true, nombre: true },
        })
        if (!excursion) return null
        href = rutaDeExcursion(espacio, empresa.slug, excursion.slug)
        imagen = excursion.portadaUrl
        limpia = excursion.portadaUrl
        nombreDestino = excursion.nombre
        propias.push(excursion.portadaUrl)
        break
      }
    }
    if (slide.imagenUrl) {
      // Una imagen que la empresa ya tiene, o una que subió para este banner.
      if (!propias.includes(slide.imagenUrl) && !esImagenDeBannerPropia(slide.imagenUrl, companyId, getSupabaseUrl())) return null
      imagen = slide.imagenUrl
    }
    const portada = {
      foto: fotoDeBannerPropio({ formato: slide.formato, fotoSinLetras: slide.fotoSinLetras, imagenDelBanner: slide.imagenUrl || null, fotoLimpiaDelDestino: limpia }),
      titulo: slide.titulo || nombreDestino,
      linea: slide.subtitulo,
      boton: slide.ctaTexto,
      letrasOscuras: slide.letrasOscuras,
      logo: empresa.logoUrl,
      colorNegocio: empresa.colorPrimario,
      categorias: empresa.categories.map((c) => c.category.slug),
      esOferta: slide.ctaDestino.tipo === 'promocion',
    }
    return { ...base, href, imagen, portada }
  })
}
