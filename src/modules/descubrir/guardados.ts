import 'server-only'
import { conUsuario, sinEmpresa } from '@/lib/tenant'
import { itemsDelInicio, MAX_ITEMS_PUBLICOS } from '@/modules/catalog/publico'
import { cargarProductos } from '@/modules/home/inicio-nuevo-datos'
import type { ProductoDelInicio } from '@/modules/home/inicio-nuevo'
import { EMPRESA_EN_VITRINA } from '@/modules/promociones/vigencia'
import { getPromocionesGuardadas } from '@/modules/social/queries'
import { excursionComoProducto, promocionComoProducto, type TipoGuardado } from './reglas'

/**
 * LO QUE LA PERSONA GUARDÓ CON EL CORAZÓN: productos, servicios y excursiones (`productos_guardados`) y promociones (`promociones_guardadas`).
 *
 * Toda lectura y escritura lleva el usuario de la SESIÓN, que pone quien llama, nunca el navegador. `conUsuario` lo declara además a la base,
 * donde la política de la tabla solo deja pasar lo de esa persona.
 */

const columna = (tipo: TipoGuardado, id: string) => (tipo === 'excursion' ? { excursionId: id } : { catalogItemId: id })

/** Las excursiones que hoy se pueden abrir, entre esas. */
async function excursionesPublicas(ids: readonly string[]): Promise<Map<string, ProductoDelInicio>> {
  if (ids.length === 0) return new Map()
  return sinEmpresa('guardados: excursiones publicadas, de cualquier negocio', async (tx) => {
    const filas = await tx.excursion.findMany({
      where: { id: { in: [...ids] }, estado: 'ACTIVA' },
      select: {
        id: true,
        companyId: true,
        nombre: true,
        slug: true,
        portadaUrl: true,
        moneda: true,
        variantes: { where: { activa: true }, orderBy: { orden: 'asc' }, take: 1, select: { precioAdulto: true } },
      },
    })
    const empresas = await tx.company.findMany({
      where: { id: { in: filas.map((f) => f.companyId) }, ...EMPRESA_EN_VITRINA },
      select: { id: true, name: true, slug: true, moneda: true },
    })
    const porId = new Map(empresas.map((e) => [e.id, e]))
    return new Map(
      filas.flatMap((f) => {
        const empresa = porId.get(f.companyId)
        if (!empresa) return []
        const precio = f.variantes[0]?.precioAdulto
        const p = excursionComoProducto({ ...f, moneda: empresa.moneda || f.moneda, precioDesde: precio == null ? null : Number(precio), empresa })
        return p ? [[f.id, p] as const] : []
      })
    )
  })
}

/** ¿Existe y hoy es público? Solo lo que se puede ver se puede guardar. */
async function sePuedeGuardar(tipo: TipoGuardado, id: string): Promise<boolean> {
  if (tipo === 'excursion') return (await excursionesPublicas([id])).has(id)
  return (await itemsDelInicio(undefined, { ids: [id] })).length > 0
}

/** Deja algo guardado (o quitado). Pedir dos veces lo mismo no duplica ni falla. `false` = eso no existe o ya no es público. */
export async function ponerGuardado(userId: string, tipo: TipoGuardado, id: string, guardar: boolean): Promise<boolean> {
  if (!guardar) {
    await conUsuario(userId, (tx) => tx.productoGuardado.deleteMany({ where: { userId, ...columna(tipo, id) } }))
    return true
  }
  if (!(await sePuedeGuardar(tipo, id))) return false
  await conUsuario(userId, (tx) => tx.productoGuardado.createMany({ data: [{ userId, ...columna(tipo, id) }], skipDuplicates: true }))
  return true
}

export async function estaGuardado(userId: string, tipo: TipoGuardado, id: string): Promise<boolean> {
  const fila = await conUsuario(userId, (tx) => tx.productoGuardado.findFirst({ where: { userId, ...columna(tipo, id) }, select: { id: true } })).catch((e) => {
    console.error('[guardados] estaGuardado', e)
    return null
  })
  return fila !== null
}

/** El precio de cada promoción a la venta, para su tarjeta. Los ids salen de lo que la persona puede ver. */
async function preciosDePromociones(ids: readonly string[]): Promise<ReadonlyMap<string, number>> {
  if (ids.length === 0) return new Map()
  const filas = await sinEmpresa('guardados: precio de las promociones guardadas por la persona', (tx) =>
    tx.promocion.findMany({ where: { id: { in: [...ids] }, esComprable: true }, select: { id: true, precio: true } })
  ).catch(() => [])
  return new Map(filas.map((f) => [f.id, Number(f.precio ?? 0)]))
}

/** Los productos por id, de tanda en tanda: `cargarProductos` lee como mucho `MAX_ITEMS_PUBLICOS` por vez. */
async function productosPublicos(ids: readonly string[]): Promise<Map<string, ProductoDelInicio>> {
  const tandas = Array.from({ length: Math.ceil(ids.length / MAX_ITEMS_PUBLICOS) }, (_, i) => ids.slice(i * MAX_ITEMS_PUBLICOS, (i + 1) * MAX_ITEMS_PUBLICOS))
  const productos = (await Promise.all(tandas.map((t) => cargarProductos({ ids: t })))).flat()
  return new Map(productos.map((p) => [p.id, p]))
}

/**
 * Todo lo guardado, lo último primero, con el precio de HOY para esa persona. Lo que dejó de publicarse no aparece, pero su fila se queda: si
 * el negocio lo publica otra vez, vuelve.
 */
export async function misGuardados(userId: string): Promise<ProductoDelInicio[]> {
  const [filas, promociones, fechas] = await Promise.all([
    conUsuario(userId, (tx) =>
      tx.productoGuardado.findMany({ where: { userId }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], select: { catalogItemId: true, excursionId: true, createdAt: true } })
    ),
    getPromocionesGuardadas(userId),
    sinEmpresa('guardados: cuándo guardó la persona cada promoción', (tx) => tx.promocionGuardada.findMany({ where: { userId }, select: { promocionId: true, createdAt: true } })),
  ])
  const guardadaEn = new Map(fechas.map((f) => [f.promocionId, f.createdAt]))
  const [productos, excursiones, precios] = await Promise.all([
    productosPublicos(filas.flatMap((f) => f.catalogItemId ?? [])),
    excursionesPublicas(filas.flatMap((f) => f.excursionId ?? [])),
    preciosDePromociones(promociones.map((p) => p.id)),
  ])
  return [
    ...filas.flatMap((f) => {
      const p = f.excursionId ? excursiones.get(f.excursionId) : productos.get(f.catalogItemId ?? '')
      return p ? [{ p, en: f.createdAt }] : []
    }),
    ...promociones.map((x) => ({ p: promocionComoProducto(x, precios.get(x.id)), en: guardadaEn.get(x.id) ?? new Date(0) })),
  ]
    .sort((a, b) => b.en.getTime() - a.en.getTime())
    .map((x) => x.p)
}
