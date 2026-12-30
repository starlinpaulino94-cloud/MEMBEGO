/**
 * EL CUPÓN DENTRO DE UNA CITA. Puro. La cita guarda el código al final del servicio («Corte. Cupón MB-1234»): el negocio lo ve en su
 * agenda y sabe qué precio cobrar, y así se reconoce la cita que ya usa ese cupón.
 */
const MAX_SERVICIO = 300

export const marcaDeCupon = (code: string): string => `Cupón ${code}`

export function servicioConCupon(servicio: string | null, code: string): string {
  const marca = marcaDeCupon(code)
  const texto = (servicio ?? '').replaceAll(marca, '').trim().replace(/[.\s]+$/, '')
  return texto ? `${texto.slice(0, MAX_SERVICIO - marca.length - 2)}. ${marca}` : marca
}

/** Una cita que empieza cuando el cupón ya venció se cobra al precio normal. */
export const citaFueraDelCupon = (inicio: Date, vence: Date): boolean => inicio.getTime() >= vence.getTime()
