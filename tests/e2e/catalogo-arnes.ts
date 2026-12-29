import { randomBytes } from 'node:crypto'
import { expect, type Locator, type Page } from '@playwright/test'
import { hashearSecreto } from '../../src/modules/plataforma/credenciales'
import { prismaDeArnes } from './supply-v2-sesion'

/**
 * ARNÉS DE SIEMBRA · catálogo unificado (E2E).
 *
 * Siembra por Prisma lo que el recorrido NO debe hacer por la interfaz: las
 * empresas, sus capacidades y los ítems ya publicados que la vitrina y la API
 * leen. Lo que la prueba verifica (crear, editar, publicar) lo hace por la
 * interfaz, nunca por aquí.
 *
 * Todo lleva un sufijo propio de la corrida: dos corridas contra la misma base
 * no se pisan, y la base de CI nace vacía de todos modos.
 */

export interface EmpresaCatalogo {
  id: string
  slug: string
  name: string
}

export async function empresaCatalogo(
  sufijo: string,
  clave: string,
  o: { capacidad: boolean; /** Commerce Core · F3: también recibe pedidos Membego. */ pedidos?: boolean; /** Growth Engine · F5: también tiene ofertas con presupuesto. */ deals?: boolean; /** Fase 7: la caja conectada al catálogo y a los pedidos. */ pos?: boolean; publicada?: boolean }
): Promise<EmpresaCatalogo> {
  const slug = `e2e-cat-${clave}-${sufijo}`
  const name = `E2E Catálogo ${clave} ${sufijo}`
  const c = await prismaDeArnes().company.upsert({
    where: { slug },
    update: {},
    create: {
      name,
      slug,
      type: 'carwash',
      ciudad: 'Santo Domingo',
      isPublished: o.publicada ?? true,
      isActive: true,
      esDemo: false,
      // La capacidad se enciende por override ANTES de la primera petición: el
      // resolutor la cachea por empresa, y una empresa nueva no tiene caché.
      // Las tres capacidades de comercio NACEN ENCENDIDAS (experiencia comercial), así
      // que el arnés escribe SIEMPRE el override explícito: `false` apaga lo que el
      // recorrido quiere ver apagado («sin la capacidad, el panel no existe»).
      ...(true
        ? { capacidades: { overrides: { CATALOGO_UNIFICADO: Boolean(o.capacidad), PEDIDOS_MEMBEGO: Boolean(o.pedidos), DEALS_MARKETPLACE: Boolean(o.deals), ...(o.pos ? { POS_MEMBEGO: true } : {}) } } }
        : {}),
    },
    select: { id: true },
  })
  return { id: c.id, slug, name }
}

export interface ItemSembrado {
  id: string
  slug: string
}

/** Ítem con sus variantes, creado en UNA transacción (la base exige ≥1 variante al confirmar). */
export async function itemSembrado(
  empresaId: string,
  d: {
    name: string
    slug: string
    status?: 'DRAFT' | 'ACTIVE' | 'PAUSED'
    marketplace?: boolean
    /** Producto físico que CONTROLA inventario (Fase 2). Sin esto, es un servicio. */
    controlaInventario?: boolean
    variantes: { name: string; sku: string; barcode?: string; price: number; cost?: number; compareAt?: number; status?: 'ACTIVE' | 'OUT_OF_STOCK' | 'DISCONTINUED'; atributos?: Record<string, string>; porDefecto?: boolean }[]
  }
): Promise<ItemSembrado> {
  const status = d.status ?? 'ACTIVE'
  const prisma = prismaDeArnes()
  const previo = await prisma.catalogItem.findUnique({
    where: { companyId_slug: { companyId: empresaId, slug: d.slug } },
    select: { id: true, slug: true },
  })
  if (previo) return previo
  // Una transacción: el disparador diferido de la base rechaza un ítem sin
  // variantes AL CONFIRMAR, no al insertar.
  return prisma.$transaction(async (tx) => {
    const it = await tx.catalogItem.create({
      data: {
        companyId: empresaId,
        name: d.name,
        slug: d.slug,
        type: d.controlaInventario ? 'PHYSICAL_PRODUCT' : 'SERVICE',
        status,
        publishedAt: status === 'DRAFT' ? null : new Date(),
        capabilities: { availableMarketplace: d.marketplace ?? true, availablePOS: true, trackInventory: d.controlaInventario ?? false },
      },
      select: { id: true, slug: true },
    })
    await tx.catalogVariant.createMany({
      data: d.variantes.map((v, i) => ({
        companyId: empresaId,
        catalogItemId: it.id,
        name: v.name,
        sku: v.sku,
        barcode: v.barcode,
        price: v.price,
        cost: v.cost,
        compareAtPrice: v.compareAt,
        attributes: v.atributos ?? {},
        status: v.status ?? 'ACTIVE',
        isDefault: v.porDefecto ?? false,
        position: i,
      })),
    })
    return it
  })
}

/**
 * Clave de API de EMPRESA. Se inserta la fila directamente: el límite
 * `api_keys.max` (cero por defecto, se concede empresa a empresa) es una regla
 * del panel, no de la API que aquí se prueba.
 */
export async function claveApi(empresaId: string, scopes: string[]): Promise<string> {
  const prefijo = `mbk_${randomBytes(6).toString('hex')}`
  const secreto = randomBytes(32).toString('base64url')
  await prismaDeArnes().claveApiEmpresa.create({
    data: { companyId: empresaId, nombre: 'e2e catálogo', prefijo, secretoHash: hashearSecreto(secreto), scopes },
  })
  return `${prefijo}.${secreto}`
}

/** Una sucursal de la empresa (las existencias se llevan por sucursal). */
export async function sucursalSembrada(empresaId: string, nombre: string): Promise<{ id: string; nombre: string }> {
  const prisma = prismaDeArnes()
  const previa = await prisma.sucursal.findFirst({ where: { companyId: empresaId, nombre }, select: { id: true } })
  if (previa) return { id: previa.id, nombre }
  const s = await prisma.sucursal.create({ data: { companyId: empresaId, nombre }, select: { id: true } })
  return { id: s.id, nombre }
}

/** El id de la primera variante de un ítem sembrado. */
export async function varianteDe(itemId: string): Promise<string> {
  const v = await prismaDeArnes().catalogVariant.findFirstOrThrow({ where: { catalogItemId: itemId }, orderBy: { position: 'asc' }, select: { id: true } })
  return v.id
}

/** Existencias de una variante en una sucursal (la lista de saldos que el inventario lee). */
export async function existenciasSembradas(empresaId: string, varianteId: string, sucursalId: string, cantidad: number): Promise<void> {
  const prisma = prismaDeArnes()
  const previo = await prisma.inventoryLevel.findUnique({ where: { catalogVariantId_locationId: { catalogVariantId: varianteId, locationId: sucursalId } }, select: { id: true } })
  if (previo) return
  await prisma.inventoryLevel.create({ data: { companyId: empresaId, catalogVariantId: varianteId, locationId: sucursalId, onHand: cantidad } })
}

/**
 * Pulsa «Publicar» y deja la pantalla lista para seguir.
 *
 * Al publicar, el panel abre «¿La destacamos en el inicio?» (`DestacarEnInicio`).
 * Mientras está abierto, el resto de la página queda oculto para los roles de
 * accesibilidad y botones como «Pausar» no se encuentran. Se responde «Ahora no»
 * si el aviso sale; si la pieza aún no es pública el aviso se cierra solo y no
 * hay nada que responder. `listo` es lo que debe verse al terminar.
 */
export async function publicarSinDestacar(p: Page, listo: Locator): Promise<void> {
  await p.getByRole('button', { name: 'Publicar' }).click()
  const ahoraNo = p.getByRole('button', { name: 'Ahora no' })
  await expect(ahoraNo.or(listo).first()).toBeVisible({ timeout: 15_000 })
  if (await ahoraNo.isVisible()) await ahoraNo.click()
  await expect(listo).toBeVisible({ timeout: 15_000 })
}

/**
 * La ficha de una persona en ese negocio con un vehículo completo (tipo y placa): los negocios sembrados aquí son car wash, y
 * en ellos un SERVICIO no se obtiene ni se pide sin él.
 */
export async function vehiculoRegistrado(companyId: string, persona: { supabaseId: string; email: string; nombre: string }): Promise<void> {
  const db = prismaDeArnes()
  const { supabaseId, email, nombre } = persona
  const ficha = await db.cliente.upsert({
    where: { supabaseId_companyId: { supabaseId, companyId } },
    create: { companyId, supabaseId, email, nombre },
    update: {},
    select: { id: true },
  })
  const marca = randomBytes(3).toString('hex').toUpperCase()
  const tipo = await db.tipoVehiculo.create({ data: { companyId, nombre: `Sedán ${marca}` }, select: { id: true } })
  await db.vehiculo.create({ data: { clienteId: ficha.id, tipoVehiculoId: tipo.id, marca: 'Toyota', modelo: 'Corolla', anio: 2020, color: 'Gris', placa: `C${marca}`, placaNormalizada: `C${marca}` } })
}
