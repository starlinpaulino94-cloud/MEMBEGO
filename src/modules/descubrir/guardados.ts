import { sinEmpresa } from '@/lib/tenant'

/** El precio de cada promoción a la venta, para su tarjeta en «Guardados». Los ids salen de lo que la persona puede ver. */
export async function preciosDePromociones(ids: readonly string[]): Promise<ReadonlyMap<string, number>> {
  if (ids.length === 0) return new Map()
  const filas = await sinEmpresa('guardados: precio de las promociones guardadas por la persona', (tx) =>
    tx.promocion.findMany({ where: { id: { in: [...ids] }, esComprable: true }, select: { id: true, precio: true } })
  ).catch(() => [])
  return new Map(filas.map((f) => [f.id, Number(f.precio ?? 0)]))
}
