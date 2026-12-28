/**
 * CUÁNTO CUESTA UN PLAN PARA UNA MEMBRESÍA CONCRETA.
 *
 * Cada membresía paga la tarifa de la categoría del vehículo que protege. Sin vehículo asociado, o sin tarifa activa
 * para esa categoría, paga el precio base. Es la misma regla de `decidirPlan` (lo que se enseña al comprar) y del
 * recurrente esperado del panel. Leer `plan.precio` a secas para cobrar le cobra a una camioneta el precio del sedán.
 *
 * Es PURA (sin base de datos) para que la usen la pasarela, la caja, el panel y las pantallas del cliente.
 */
export interface PlanTarifado {
  precio: unknown
  preciosPorCategoria: { tipoVehiculoId: string; precio: unknown }[]
}

export interface VehiculoProtegido {
  vehiculo: { tipoVehiculoId: string | null }
}

export function precioDelPlan(plan: PlanTarifado, vehiculos: VehiculoProtegido[]): number {
  const tipos = new Set(vehiculos.map((v) => v.vehiculo.tipoVehiculoId))
  const tarifas = plan.preciosPorCategoria.filter((t) => tipos.has(t.tipoVehiculoId)).map((t) => Number(t.precio))
  return tarifas.length > 0 ? Math.max(...tarifas) : Number(plan.precio)
}

/** `preciosPorCategoria: TARIFAS_DEL_PLAN` dentro del `select`/`include` del plan. */
export const TARIFAS_DEL_PLAN = {
  where: { activo: true },
  select: { tipoVehiculoId: true, precio: true },
} as const

/** `vehiculos: VEHICULOS_PROTEGIDOS` dentro del `select`/`include` de la membresía. */
export const VEHICULOS_PROTEGIDOS = {
  select: { vehiculo: { select: { tipoVehiculoId: true } } },
} as const

/** El plan con `precio` ya resuelto para esos vehículos. Las tarifas se sueltan: son Decimal y no viajan al navegador. */
export type PlanConSuPrecio<P> = P extends PlanTarifado ? Omit<P, 'precio' | 'preciosPorCategoria'> & { precio: number } : P

export function planParaVehiculo<P extends PlanTarifado>(plan: P, vehiculos: VehiculoProtegido[]): PlanConSuPrecio<P> {
  return { ...plan, preciosPorCategoria: undefined, precio: precioDelPlan(plan, vehiculos) } as unknown as PlanConSuPrecio<P>
}

export type MembresiaConSuPrecio<M> = {
  [K in keyof M]: K extends 'plan' | 'planSolicitado' ? PlanConSuPrecio<M[K]> : M[K]
}

/**
 * La membresía recién leída, con `plan.precio` (y `planSolicitado.precio`) ya al precio de SU vehículo. Se aplica al
 * salir de la consulta, para que todo lo que venga detrás —cobro, historial, pantalla— diga la misma cifra.
 */
export function conPrecioDeSuVehiculo<M extends { plan: PlanTarifado; vehiculos: VehiculoProtegido[]; planSolicitado?: PlanTarifado | null }>(
  m: M
): MembresiaConSuPrecio<M> {
  return {
    ...m,
    plan: planParaVehiculo(m.plan, m.vehiculos),
    ...(m.planSolicitado ? { planSolicitado: planParaVehiculo(m.planSolicitado, m.vehiculos) } : {}),
  } as MembresiaConSuPrecio<M>
}
