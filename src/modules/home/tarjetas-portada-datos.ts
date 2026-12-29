/**
 * LECTURA DE LAS TARJETAS DE PORTADA: a qué puede apuntar cada empresa y las tarjetas publicadas.
 *
 * Lo publicado se guarda en caché y se comparte entre personas: solo entra lo PÚBLICO (nunca promociones privadas o
 * exclusivas, ni ofertas exclusivas).
 */
import 'server-only'
import { sinEmpresa } from '@/lib/tenant'
import { cacheProtegida } from '@/lib/cache-revalidacion'
import { formatPrice } from '@/lib/format'
import { MARKETPLACE_TAG } from '@/modules/marketplace/cached'
import { catalogoPublicoDeEmpresa } from '@/modules/catalog/publico'
import { leerOfertasPublicas } from '@/modules/deals/publico'
import { rutaDeExcursion, rutaDeItem, rutaDePlan, type Espacio } from '@/modules/comercio/rutas'
import { origenDeDestino, tarjetaVigente, type TipoDestino } from './tarjetas-portada'
import type { HeroInicio } from './vista'

const EMPRESA_VISIBLE = { isPublished: true, isActive: true, esDemo: false } as const
/** Lo que se caduca al guardar una tarjeta: la empresa ve su cambio en el acto. */
export const TARJETAS_TAG = 'tarjetas-portada'

export interface Destino {
  tipo: TipoDestino
  id: string
  nombre: string
  href: string
  /** La foto propia del destino, si se sabe SIN letras (una promoción no la tiene). */
  foto: string | null
  /** La imagen que hoy tiene, aunque lleve letras: para enseñarla en la lista de la empresa. */
  imagen: string | null
}

export interface EmpresaDePortada {
  id: string
  name: string
  slug: string
  logoUrl: string | null
  colorPrimario: string | null
  categorias: string[]
}

/** La empresa, solo si hoy se ve en el marketplace (una suspendida no sale). */
export async function empresaDePortada(companyId: string): Promise<EmpresaDePortada | null> {
  const e = await sinEmpresa('portada: empresa de una tarjeta', (tx) =>
    tx.company.findFirst({
      where: { id: companyId, ...EMPRESA_VISIBLE },
      select: { id: true, name: true, slug: true, logoUrl: true, colorPrimario: true, categories: { select: { category: { select: { slug: true } } } } },
    })
  )
  return e ? { id: e.id, name: e.name, slug: e.slug, logoUrl: e.logoUrl, colorPrimario: e.colorPrimario, categorias: e.categories.map((c) => c.category.slug) } : null
}

/** Todo lo público de la empresa a lo que una tarjeta puede llevar. */
export async function destinosDeEmpresa(empresa: EmpresaDePortada, espacio: Espacio, ahora = new Date()): Promise<Destino[]> {
  const companyId = empresa.id
  const [items, ofertas, promos, planes, excursiones] = await Promise.all([
    catalogoPublicoDeEmpresa(companyId, 48),
    leerOfertasPublicas({ companySlug: empresa.slug, limite: 30 }, ahora),
    sinEmpresa('portada: promociones públicas de la empresa', (tx) =>
      tx.promocion.findMany({
        where: {
          companyId, activo: true, archivada: false, visibilidad: 'publica',
          publicadaEn: { lte: ahora }, vigenciaDesde: { lte: ahora },
          OR: [{ vigenciaHasta: null }, { vigenciaHasta: { gt: ahora } }],
        },
        orderBy: [{ publicadaEn: 'desc' }, { id: 'asc' }],
        take: 30,
        select: { id: true, titulo: true, imagenUrl: true },
      })
    ),
    sinEmpresa('portada: planes activos de la empresa', (tx) =>
      tx.plan.findMany({ where: { companyId, activo: true }, orderBy: { precio: 'asc' }, take: 20, select: { id: true, nombre: true, precio: true, imagenUrl: true } })
    ),
    sinEmpresa('portada: excursiones activas de la empresa', (tx) =>
      tx.excursion.findMany({ where: { companyId, estado: 'ACTIVA' }, orderBy: { createdAt: 'desc' }, take: 30, select: { id: true, nombre: true, slug: true, portadaUrl: true } })
    ),
  ])
  const base = espacio === 'app' ? '/cliente' : ''
  return [
    ...items.map((i): Destino => ({ tipo: 'PRODUCTO', id: i.id, nombre: i.name, href: rutaDeItem(espacio, empresa.slug, i.slug), foto: i.imageUrl, imagen: i.imageUrl })),
    ...ofertas.map((o): Destino => ({ tipo: 'OFERTA', id: o.id, nombre: o.title || o.itemName, href: `${base}/ofertas/${o.id}`, foto: o.imageUrl, imagen: o.imageUrl })),
    ...promos.map((p): Destino => ({ tipo: 'PROMOCION', id: p.id, nombre: p.titulo, href: `/cliente/promociones/${p.id}`, foto: null, imagen: p.imagenUrl })),
    ...planes.map((p): Destino => ({ tipo: 'PLAN', id: p.id, nombre: `${p.nombre} · ${formatPrice(Number(p.precio))}`, href: rutaDePlan(espacio, p.id), foto: p.imagenUrl, imagen: p.imagenUrl })),
    ...excursiones.map((e): Destino => ({ tipo: 'EXCURSION', id: e.id, nombre: e.nombre, href: rutaDeExcursion(espacio, empresa.slug, e.slug), foto: e.portadaUrl, imagen: e.portadaUrl })),
    { tipo: 'TIENDA', id: companyId, nombre: empresa.name, href: `/cliente/empresas/${empresa.slug}`, foto: null, imagen: empresa.logoUrl },
  ]
}

/** Las tarjetas encendidas y en fecha, de todas las empresas visibles, ya como las pinta la portada. */
export async function tarjetasPublicadasSinCache(espacio: Espacio, ahora = new Date()): Promise<HeroInicio[]> {
  const filas = await sinEmpresa('portada: tarjetas encendidas', (tx) =>
    tx.tarjetaPortada.findMany({
      where: {
        activa: true,
        company: EMPRESA_VISIBLE,
        AND: [{ OR: [{ desde: null }, { desde: { lte: ahora } }] }, { OR: [{ hasta: null }, { hasta: { gt: ahora } }] }],
      },
      orderBy: [{ orden: 'asc' }, { createdAt: 'desc' }, { id: 'asc' }],
      take: 30,
    })
  )
  const porEmpresa = new Map<string, Promise<{ empresa: EmpresaDePortada; destinos: Destino[] } | null>>()
  const deEmpresa = (companyId: string) => {
    let leida = porEmpresa.get(companyId)
    if (!leida) {
      leida = empresaDePortada(companyId).then(async (empresa) => (empresa ? { empresa, destinos: await destinosDeEmpresa(empresa, espacio, ahora) } : null))
      porEmpresa.set(companyId, leida)
    }
    return leida
  }
  const salida: HeroInicio[] = []
  for (const f of filas) {
    if (!tarjetaVigente(f, ahora)) continue
    const datos = await deEmpresa(f.companyId)
    const destino = datos?.destinos.find((d) => d.tipo === f.destinoTipo && d.id === f.destinoId)
    if (!datos || !destino) continue
    const { empresa } = datos
    const origen = origenDeDestino(f.destinoTipo)
    salida.push({
      titulo: f.titulo,
      subtitulo: f.linea,
      empresa: empresa.name,
      ciudad: null,
      imagen: f.foto,
      href: destino.href,
      cta: f.boton,
      planDesde: null,
      color: empresa.colorPrimario,
      colorFondo: f.colorDominante ?? empresa.colorPrimario,
      valoracion: null,
      ...(origen ? { origen: { tipo: origen, id: f.destinoId } } : {}),
      portada: {
        foto: f.foto,
        titulo: f.titulo,
        linea: f.linea,
        boton: f.boton,
        letrasOscuras: f.letrasOscuras,
        logo: empresa.logoUrl,
        colorNegocio: empresa.colorPrimario,
        categorias: empresa.categorias,
        esOferta: f.destinoTipo === 'OFERTA' || f.destinoTipo === 'PROMOCION',
      },
    })
  }
  return salida
}

export async function getTarjetasDePortada(espacio: Espacio): Promise<HeroInicio[]> {
  return cacheProtegida(() => tarjetasPublicadasSinCache(espacio), ['home-tarjetas-portada', espacio], { revalidate: 120, tags: [MARKETPLACE_TAG, TARJETAS_TAG] })()
}
