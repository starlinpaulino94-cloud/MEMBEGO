'use server'

/**
 * LA FICHA DE PRODUCTO DEL PANEL NUEVO (docs/rediseno · fase 6, entrega 2).
 *
 * La demo junta en un formulario lo que hoy son cinco: el producto, su precio, sus tallas, su categoría y cuántos hay. Cada parte
 * sigue pasando por el servicio que ya la gobierna y por SU permiso, y todo va en una sola transacción: o queda todo, o nada.
 * La empresa sale siempre de la sesión.
 */

import { revalidatePath, revalidateTag } from 'next/cache'
import { after } from 'next/server'
import type { CatalogItemType } from '@prisma/client'
import { conEmpresa, type Tx } from '@/lib/tenant'
import { requireSection } from '@/lib/auth/guards'
import { resolveCompanyId } from '@/lib/auth/company-context'
import { getRequestMeta } from '@/lib/server-utils'
import { MARKETPLACE_TAG } from '@/modules/marketplace/cached'
import type { ContextoAuditoria } from '@/modules/catalog/auditoria'
import { CLAVES_CAPACIDAD, normalizarCapacidades, type DatosVariante } from '@/modules/catalog/domain'
import { CatalogoError } from '@/modules/catalog/errores'
import { asignarCategoriasEnTx, crearCategoriaEnTx, eliminarCategoriaEnTx } from '@/modules/catalog/medios'
import { compararNombres, conCategoriaPrincipal, precioUnico, separarNombres, textoEnAtributos, unidades } from '@/modules/catalog/producto-nuevo'
import { obtenerItemEnTx } from '@/modules/catalog/queries'
import { actualizarItemEnTx, actualizarVarianteEnTx, agregarVarianteEnTx, crearItemEnTx, eliminarVarianteEnTx, type CambiosVariante } from '@/modules/catalog/service'
import { avisarStockBajo } from '@/modules/inventory/avisos'
import { InventarioError } from '@/modules/inventory/errores'
import { contarEnTx, recibirEnTx } from '@/modules/inventory/service'

type Respuesta = { ok?: boolean; error?: string; id?: string }
type Quien = { companyId: string; ctx: ContextoAuditoria }

/** Lo que se le dice a la persona tal cual; cualquier otro error se queda en el registro del servidor. */
class Aviso extends Error {}

const dato = (fd: FormData, clave: string): string => {
  const v = fd.get(clave)
  return typeof v === 'string' ? v.trim() : ''
}

async function quien(seccion: 'catalogo' | 'inventario', funcion: string): Promise<Quien | null> {
  const user = await requireSection(seccion, funcion)
  const companyId = user ? await resolveCompanyId(user) : null
  if (!user || !companyId) return null
  return { companyId, ctx: { actorId: user.metadata.dbUserId ?? null, ...(await getRequestMeta()) } }
}

/** El permiso se pide solo cuando de verdad se va a cambiar esa parte. */
async function exigirPermiso(seccion: 'catalogo' | 'inventario', funcion: string, que: string): Promise<void> {
  if (!(await requireSection(seccion, funcion))) throw new Aviso(`Tu usuario no tiene permiso para ${que}.`)
}

async function enLaEmpresa(funcion: string, hacer: (tx: Tx, q: Quien) => Promise<Respuesta | void>): Promise<Respuesta> {
  const q = await quien('catalogo', funcion)
  if (!q) return { error: 'Tu usuario no tiene permiso para hacer esto.' }
  try {
    const r = await conEmpresa(q.companyId, (tx) => hacer(tx, q))
    revalidatePath('/admin/catalogo')
    revalidateTag(MARKETPLACE_TAG, 'max')
    return { ok: true, ...r }
  } catch (e) {
    if (e instanceof Aviso || e instanceof CatalogoError || e instanceof InventarioError) return { error: e.message }
    console.error('[producto]', e instanceof Error ? e.message : e)
    return { error: 'No se pudo guardar. Intenta de nuevo.' }
  }
}

const capacidadesDe = (fd: FormData) => Object.fromEntries(CLAVES_CAPACIDAD.map((c) => [c, fd.get(c) === 'on']))

function unidadesDe(fd: FormData): number | null {
  const escrito = dato(fd, 'cantidad')
  if (!escrito) return null
  const n = unidades(escrito)
  if (n === null) throw new Aviso('«Cuántos tienes» debe ser un número entero de cero en adelante.')
  return n
}

/** Nace como borrador, con sus tallas, su categoría y sus existencias. Publicarlo y subir la foto son pasos aparte de la pantalla. */
export async function crearProducto(_previo: Respuesta, fd: FormData): Promise<Respuesta> {
  return enLaEmpresa('crear', async (tx, { companyId, ctx }) => {
    const nombres = separarNombres(dato(fd, 'variantes'))
    const sku = dato(fd, 'sku')
    const barcode = dato(fd, 'barras')
    if (nombres.length > 0 && (sku || barcode)) throw new Aviso('Con tallas, colores o tamaños, el SKU y el código de barras van en cada variante. Déjalos vacíos aquí.')
    const comun = { price: dato(fd, 'precio'), cost: dato(fd, 'costo') || null, compareAtPrice: dato(fd, 'anterior') || null }
    const tipo = dato(fd, 'tipo') as CatalogItemType
    const capabilities = capacidadesDe(fd)
    const item = await crearItemEnTx(
      tx,
      companyId,
      { name: dato(fd, 'nombre'), description: dato(fd, 'descripcion') || null, type: tipo, capabilities, ...comun, sku: sku || null, barcode: barcode || null, variants: nombres.map((name) => ({ name, ...comun })) },
      ctx
    )

    const categoria = dato(fd, 'categoria')
    if (categoria) {
      await exigirPermiso('catalogo', 'editar', 'poner categorías')
      await asignarCategoriasEnTx(tx, companyId, item.id, [categoria], ctx)
    }

    const cantidad = unidadesDe(fd)
    const sucursalId = dato(fd, 'sucursal')
    if (cantidad && sucursalId && normalizarCapacidades(tipo, capabilities).trackInventory) {
      await exigirPermiso('inventario', 'ajustar', 'registrar existencias')
      for (const v of item.variants) await recibirEnTx(tx, companyId, { varianteId: v.id, sucursalId, cantidad, motivo: 'Existencias al crear el producto' }, ctx)
    }
    return { id: item.id }
  })
}

export async function guardarProducto(itemId: string, _previo: Respuesta, fd: FormData): Promise<Respuesta> {
  let bajo: { companyId: string; varianteId: string } | null = null
  const r = await enLaEmpresa('editar', async (tx, { companyId, ctx }) => {
    const item = await obtenerItemEnTx(tx, companyId, itemId)
    await actualizarItemEnTx(tx, companyId, itemId, { name: dato(fd, 'nombre'), description: dato(fd, 'descripcion') || null }, ctx)

    if (fd.has('categoria')) {
      const actuales = item.categories.map((c) => c.categoryId)
      // La misma cuenta que hizo la pantalla: la primera es la que enseñó.
      const principal = dato(fd, 'categoriaDeAntes')
      const ordenadas = [principal, ...actuales.filter((c) => c !== principal)].filter(Boolean)
      const nuevas = conCategoriaPrincipal(ordenadas, dato(fd, 'categoria'))
      if (nuevas.join() !== ordenadas.join()) await asignarCategoriasEnTx(tx, companyId, itemId, nuevas, ctx)
    }

    const precio = dato(fd, 'precio')
    const deAntes = precioUnico(item.variants)
    if (fd.has('precio') && deAntes !== null && Number(precio) !== Number(deAntes)) {
      await exigirPermiso('catalogo', 'variante', 'cambiar precios')
      for (const v of item.variants) await actualizarVarianteEnTx(tx, companyId, v.id, { price: precio }, ctx)
    }

    if (fd.has('variantes')) {
      const { crear, faltan } = compararNombres(item.variants, separarNombres(dato(fd, 'variantes')))
      if (faltan.length > 0) throw new Aviso(`Para quitar «${faltan.join('», «')}» entra en la pestaña Variantes.`)
      if (crear.length > 0) {
        await exigirPermiso('catalogo', 'variante', 'crear variantes')
        const modelo = item.variants[0]!
        for (const name of crear) await agregarVarianteEnTx(tx, companyId, itemId, { name, price: precio || modelo.price, cost: modelo.cost, compareAtPrice: modelo.compareAtPrice }, ctx)
      }
    }

    const cantidad = unidadesDe(fd)
    const habia = unidades(dato(fd, 'habia'))
    const unica = item.variants.length === 1 ? item.variants[0] : undefined
    if (cantidad !== null && habia !== null && cantidad !== habia && unica) {
      await exigirPermiso('inventario', 'ajustar', 'cambiar existencias')
      const sucursalId = dato(fd, 'sucursal')
      const nivel = await tx.inventoryLevel.findFirst({ where: { companyId, catalogVariantId: unica.id, locationId: sucursalId }, select: { onHand: true } })
      // Entre que abrió la pantalla y guardó pudo venderse algo: contar encima de un número viejo lo borraría.
      if ((nivel?.onHand ?? 0) !== habia) throw new Aviso('Las existencias cambiaron mientras editabas. Vuelve a abrir el producto para ver cuántas quedan.')
      const conteo = await contarEnTx(tx, companyId, { varianteId: unica.id, sucursalId, conteo: cantidad, motivo: 'Cambiado desde la ficha del producto' }, ctx)
      if (conteo.diferencia < 0) bajo = { companyId, varianteId: unica.id }
    }
  })
  const aviso = bajo as { companyId: string; varianteId: string } | null
  if (r.ok && aviso) after(() => avisarStockBajo(aviso.companyId, [aviso.varianteId]))
  return r
}

/** «Más datos»: las opciones del producto y, si no tiene variantes, su precio anterior, su costo y sus códigos. */
export async function guardarMasDatos(itemId: string, _previo: Respuesta, fd: FormData): Promise<Respuesta> {
  return enLaEmpresa('editar', async (tx, { companyId, ctx }) => {
    const item = await obtenerItemEnTx(tx, companyId, itemId)
    const nuevas = normalizarCapacidades(item.type, capacidadesDe(fd))
    const hoy = normalizarCapacidades(item.type, item.capabilities)
    if (CLAVES_CAPACIDAD.some((c) => nuevas[c] !== hoy[c])) await actualizarItemEnTx(tx, companyId, itemId, { capabilities: nuevas }, ctx)

    const unica = item.variants.length === 1 ? item.variants[0] : undefined
    if (!unica || !fd.has('sku')) return
    const cambios = cambiosDeVariante(fd, unica)
    if (!cambios) return
    await exigirPermiso('catalogo', 'variante', 'cambiar costos y códigos')
    await actualizarVarianteEnTx(tx, companyId, unica.id, cambios, ctx)
  })
}

/** Los datos de la variante que vinieron en el formulario, o `null` si ninguno cambió (no se escribe un cambio que no lo es). */
function cambiosDeVariante(fd: FormData, v: { sku: string; barcode: string | null; cost: string | null; compareAtPrice: string | null }): CambiosVariante | null {
  const monto = (clave: string, antes: string | null) => (Number(dato(fd, clave)) === Number(antes ?? '') && !!dato(fd, clave) === !!antes ? undefined : dato(fd, clave) || null)
  const cambios: CambiosVariante = {
    cost: fd.has('costo') ? monto('costo', v.cost) : undefined,
    compareAtPrice: fd.has('anterior') ? monto('anterior', v.compareAtPrice) : undefined,
    sku: dato(fd, 'sku') && dato(fd, 'sku').toUpperCase() !== v.sku ? dato(fd, 'sku') : undefined,
    barcode: dato(fd, 'barras') !== (v.barcode ?? '') ? dato(fd, 'barras') || null : undefined,
  }
  return Object.values(cambios).some((c) => c !== undefined) ? cambios : null
}

/** Crea una variante (sin `varianteId`) o cambia la que hay. */
export async function guardarVariante(itemId: string, varianteId: string | null, _previo: Respuesta, fd: FormData): Promise<Respuesta> {
  return enLaEmpresa('variante', async (tx, { companyId, ctx }) => {
    const datos: DatosVariante = {
      price: dato(fd, 'precio'),
      compareAtPrice: dato(fd, 'anterior') || null,
      cost: dato(fd, 'costo') || null,
      barcode: dato(fd, 'barras') || null,
      status: dato(fd, 'estado') as DatosVariante['status'],
      attributes: textoEnAtributos(dato(fd, 'atributos')),
    }
    if (!varianteId) {
      await agregarVarianteEnTx(tx, companyId, itemId, { ...datos, name: dato(fd, 'nombre'), sku: dato(fd, 'sku') || null }, ctx)
      return
    }
    const nombre = dato(fd, 'nombre')
    if (fd.has('nombre') && !nombre) throw new Aviso('La variante necesita un nombre, por ejemplo «M / Rojo».')
    await actualizarVarianteEnTx(tx, companyId, varianteId, { ...datos, ...(nombre ? { name: nombre } : {}), ...(dato(fd, 'sku') ? { sku: dato(fd, 'sku') } : {}) }, ctx)
  })
}

export async function quitarVariante(varianteId: string): Promise<Respuesta> {
  return enLaEmpresa('variante', (tx, { companyId, ctx }) => eliminarVarianteEnTx(tx, companyId, varianteId, ctx))
}

/** Crea la categoría y se la pone al producto desde el que se creó. */
export async function crearCategoriaDelProducto(itemId: string, _previo: Respuesta, fd: FormData): Promise<Respuesta> {
  return enLaEmpresa('editar', async (tx, { companyId, ctx }) => {
    const item = await obtenerItemEnTx(tx, companyId, itemId)
    const nueva = await crearCategoriaEnTx(tx, companyId, dato(fd, 'nombre'))
    await asignarCategoriasEnTx(tx, companyId, itemId, [...item.categories.map((c) => c.categoryId), nueva.id], ctx)
  })
}

export async function ponerCategoriaAlProducto(itemId: string, categoriaId: string): Promise<Respuesta> {
  return enLaEmpresa('editar', async (tx, { companyId, ctx }) => {
    const item = await obtenerItemEnTx(tx, companyId, itemId)
    await asignarCategoriasEnTx(tx, companyId, itemId, [...item.categories.map((c) => c.categoryId), categoriaId], ctx)
  })
}

/** «Quitar»: el producto pierde la categoría; la categoría sigue existiendo para los demás. */
export async function quitarCategoriaDelProducto(itemId: string, categoriaId: string): Promise<Respuesta> {
  return enLaEmpresa('editar', async (tx, { companyId, ctx }) => {
    const item = await obtenerItemEnTx(tx, companyId, itemId)
    await asignarCategoriasEnTx(tx, companyId, itemId, item.categories.map((c) => c.categoryId).filter((c) => c !== categoriaId), ctx)
  })
}

export async function borrarCategoria(categoriaId: string): Promise<Respuesta> {
  return enLaEmpresa('editar', (tx, { companyId }) => eliminarCategoriaEnTx(tx, companyId, categoriaId))
}
