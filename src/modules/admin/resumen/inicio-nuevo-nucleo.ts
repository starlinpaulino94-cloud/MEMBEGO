import type { MembegoOrderStatus } from '@prisma/client'

/** REGLAS DEL INICIO NUEVO DE LA EMPRESA (docs/rediseno · fase 6). Puras: sin base de datos, para poder probarlas. */

/** La hora del negocio (0 a 23) en la que ocurrió algo. */
export function horaLocal(fecha: Date, timeZone: string): number {
  return Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone }).format(fecha)) % 24
}

/** Suma en centavos: sumar decimales de dinero uno a uno arrastra errores de coma flotante. */
export const sumarDinero = (montos: readonly number[]): number => montos.reduce((t, n) => t + Math.round(n * 100), 0) / 100

/**
 * Lo vendido en cada hora de hoy, para la curva. Empieza a las 8 de la mañana (o antes, si ya se cobró algo) y termina en la
 * hora actual: dibujar horas que aún no han pasado haría parecer que las ventas cayeron a cero.
 */
export function ventasPorHora(cobros: readonly { monto: number; fecha: Date }[], ahora: Date, timeZone: string): number[] {
  const actual = horaLocal(ahora, timeZone)
  const porHora = new Map<number, number>()
  for (const c of cobros) {
    const h = horaLocal(c.fecha, timeZone)
    porHora.set(h, (porHora.get(h) ?? 0) + c.monto)
  }
  const desde = Math.max(0, Math.min(8, actual - 1, ...porHora.keys()))
  const hasta = Math.max(actual, desde + 1, ...porHora.keys())
  return Array.from({ length: hasta - desde + 1 }, (_, i) => porHora.get(desde + i) ?? 0)
}

/** El dibujo de la demo: una curva suave sobre un lienzo de 600 × 120, del nivel 4 al 92. Sin ventas es una línea plana. */
export function trazoDeVentas(horas: readonly number[]): string {
  const maximo = Math.max(...horas, 0)
  const x = (i: number) => redondo((i / Math.max(1, horas.length - 1)) * 600)
  const y = (v: number) => redondo(112 - 4 - (maximo > 0 ? (Math.max(0, v) / maximo) * 88 : 0))
  let d = `M0 ${y(horas[0] ?? 0)}`
  for (let i = 1; i < horas.length; i++) {
    const medio = redondo((x(i - 1) + x(i)) / 2)
    d += `C${medio} ${y(horas[i - 1]!)} ${medio} ${y(horas[i]!)} ${x(i)} ${y(horas[i]!)}`
  }
  return `${d}L600 120L0 120Z`
}
const redondo = (n: number) => Math.round(n * 10) / 10

/** Qué se puede hacer con un pedido desde la tabla del Inicio. Entregar se hace con el QR del cliente: lleva al escáner. */
export function siguientePaso(estado: MembegoOrderStatus): 'aceptar' | 'listo' | 'entregar' | null {
  if (estado === 'AWAITING_MERCHANT') return 'aceptar'
  if (estado === 'IN_PROGRESS') return 'listo'
  if (estado === 'READY') return 'entregar'
  return null
}

/** «3 transferencias, 1 en sucursal, 1 cambio de plan»: solo las colas que tienen algo. */
export function detalleDePagos(p: { transferencias: number; sucursal: number; compras: number; cambios: number }): string {
  const uno = (n: number, singular: string, plural: string) => (n > 0 ? `${n} ${n === 1 ? singular : plural}` : null)
  return [
    uno(p.transferencias, 'transferencia', 'transferencias'),
    uno(p.sucursal, 'en sucursal', 'en sucursal'),
    uno(p.compras, 'compra', 'compras'),
    uno(p.cambios, 'cambio de plan', 'cambios de plan'),
  ]
    .filter(Boolean)
    .join(', ')
}

/** «Café, quedan 3. Aspiradora, agotado. Y 4 más». */
export function fraseDeExistencias(lista: readonly { nombre: string; quedan: number }[], total: number): string {
  const frases = lista.map((p) => (p.quedan <= 0 ? `${p.nombre}, agotado` : `${p.nombre}, ${p.quedan === 1 ? 'queda' : 'quedan'} ${p.quedan}`))
  if (total > lista.length) frases.push(`Y ${total - lista.length} más`)
  return frases.join('. ')
}

/** Cuántas filas de la tarjeta «Termina de configurar tu negocio»: dos ya hechas y las tres que siguen. */
export function pasosAMostrar<T extends { done: boolean; requeridoParaPublicar: boolean }>(items: readonly T[]): T[] {
  const pendientes = items.filter((i) => !i.done).sort((a, b) => Number(b.requeridoParaPublicar) - Number(a.requeridoParaPublicar))
  return [...items.filter((i) => i.done).slice(-2), ...pendientes.slice(0, 3)]
}

/** Lo que no tiene costo no suma en el valor ni en el margen: si lo hay, la fila lo dice, o la cifra parecería completa. */
export const sinCosto = (unidades: number | null): string => (unidades && unidades > 0 ? `, sin contar ${unidades.toLocaleString('es-DO')} sin costo` : '')

/** «Vence pronto»: un lote ya vencido se dice siempre, aunque ninguno esté por vencer. */
export function venceElInventario(porVencer: number, vencidos: number): string {
  const partes = [
    porVencer > 0 ? `${porVencer} ${porVencer === 1 ? 'lote' : 'lotes'}` : null,
    vencidos > 0 ? `${vencidos} ${vencidos === 1 ? 'ya vencido' : 'ya vencidos'}` : null,
  ].filter(Boolean)
  return partes.length ? partes.join(', ') : 'Nada'
}
