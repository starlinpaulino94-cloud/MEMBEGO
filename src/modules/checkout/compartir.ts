import 'server-only'
import { randomInt } from 'node:crypto'
import { conUsuario, sinEmpresa } from '@/lib/tenant'
import { precioCorto } from '@/modules/home/inicio-nuevo'
import {
  cuentaDeFila,
  DIAS_DEL_ENLACE,
  esCodigoDeCarrito,
  LARGO_DEL_CODIGO,
  LETRAS_DEL_CODIGO,
  MAX_RENGLONES_COMPARTIDOS,
  ponerOfertas,
  primerNombre,
  sePuedePedir,
  totales,
  type Fila,
} from './carrito-nuevo'
import { carritoAlDetalle, COMO_VISITANTE, type FichaPara } from './detalle'
import { leerCarrito, MAX_LINEAS_CARRITO, type LineaDeCarrito } from './domain'

/**
 * COMPARTIR EL CARRITO CON UN ENLACE (fase 4, entrega 4.2).
 *
 * Se guarda QUÉ opciones y CUÁNTAS. Nunca precios, dirección, teléfono ni forma de pago. Quien abre el enlace ve los precios que le tocan a
 * ÉL, y solo lo que hoy es público: una oferta exclusiva del que comparte no viaja, y un producto que se ocultó no aparece.
 *
 * Escribir y borrar es de la persona de la sesión (`conUsuario`). Abrir el enlace de otra es una lectura del sistema que pide UN código
 * exacto: no hay forma de listar los de nadie.
 */

export type LineasCompartidas = readonly LineaDeCarrito[]

/** Lo que llega del navegador (o de la base), saneado con las reglas del carrito y con su propio tope. */
export function lineasParaCompartir(v: unknown): LineaDeCarrito[] {
  if (!Array.isArray(v)) return []
  const tandas = Array.from({ length: Math.ceil(Math.min(v.length, MAX_RENGLONES_COMPARTIDOS) / MAX_LINEAS_CARRITO) }, (_, i) => v.slice(i * MAX_LINEAS_CARRITO, Math.min((i + 1) * MAX_LINEAS_CARRITO, MAX_RENGLONES_COMPARTIDOS)))
  const porId = new Map<string, number>()
  for (const t of tandas) for (const l of leerCarrito({ v: 1, negocios: { x: t } }).negocios.x ?? []) if (!porId.has(l.varianteId)) porId.set(l.varianteId, l.cantidad)
  return [...porId].map(([varianteId, cantidad]) => ({ varianteId, cantidad }))
}

const nuevoCodigo = () => Array.from({ length: LARGO_DEL_CODIGO }, () => LETRAS_DEL_CODIGO[randomInt(LETRAS_DEL_CODIGO.length)]).join('')

function enFilas(lineas: LineasCompartidas, tiendas: Awaited<ReturnType<typeof carritoAlDetalle>>): Fila[] {
  const detalle = new Map(tiendas.flatMap((t) => t.renglones.map((r) => [r.varianteId, { ...r, slug: t.slug }] as const)))
  const filas = lineas.flatMap((l) => {
    const r = detalle.get(l.varianteId)
    return r?.articulo ? [{ slug: r.slug, varianteId: l.varianteId, cantidad: l.cantidad, articulo: r.articulo, problema: r.problema }] : []
  })
  return ponerOfertas(filas)
}

/** Lo que se pega en WhatsApp: la lista y los precios que ve cualquiera, no los de quien comparte. */
function textoDeLaLista(filas: readonly Fila[], url: string): string {
  const total = totales(filas).map((t) => precioCorto(t.paga.toFixed(2), t.moneda)).join(' + ')
  const renglon = (f: Fila) => {
    const a = f.articulo!
    return `- ${a.nombre}${a.opcion ? ` (${a.opcion})` : ''}, ${f.cantidad} por ${precioCorto(cuentaDeFila(a, f.cantidad).paga.toFixed(2), a.moneda)}`
  }
  return `Mira lo que elegí en Membego:\n${filas.map(renglon).join('\n')}\nTotal: ${total}\n${url}`
}

export interface CarritoParaCompartir {
  readonly codigo: string
  readonly url: string
  readonly texto: string
}

/** Crea el enlace. `null` si nada de lo elegido se puede pedir hoy. */
export async function crearCarritoCompartido(userId: string, crudo: unknown, base: string, ahora = new Date()): Promise<CarritoParaCompartir | null> {
  const lineas = lineasParaCompartir(crudo)
  const filas = enFilas(lineas, await carritoAlDetalle(lineas.map((l) => l.varianteId), COMO_VISITANTE)).filter(sePuedePedir)
  if (filas.length === 0) return null
  const guardadas = filas.map((f) => ({ varianteId: f.varianteId, cantidad: f.cantidad }))
  const codigo = nuevoCodigo()
  await conUsuario(userId, async (tx) => {
    // Lo suyo que ya venció se borra aquí: no hace falta una tarea aparte para que no se acumule.
    await tx.carritoCompartido.deleteMany({ where: { userId, venceEn: { lte: ahora } } })
    await tx.carritoCompartido.create({ data: { codigo, userId, lineas: guardadas, venceEn: new Date(ahora.getTime() + DIAS_DEL_ENLACE * 24 * 3_600_000) } })
  })
  const url = `${base}/c/${codigo}`
  return { codigo, url, texto: textoDeLaLista(filas, url) }
}

export interface CarritoRecibido {
  /** Solo el primer nombre. */
  readonly de: string
  readonly filas: readonly Fila[]
}

/** Lo que ve quien abre el enlace, con SUS precios. `null` = no existe, venció, o ya no queda nada a la venta: se ven igual. */
export async function abrirCarritoCompartido(codigo: unknown, ahora = new Date(), fichaPara?: FichaPara): Promise<CarritoRecibido | null> {
  if (!esCodigoDeCarrito(codigo)) return null
  const fila = await sinEmpresa('carrito compartido: abrir un enlace por su código exacto', (tx) =>
    tx.carritoCompartido.findFirst({ where: { codigo, venceEn: { gt: ahora } }, select: { lineas: true, user: { select: { name: true } } } })
  )
  if (!fila) return null
  const lineas = lineasParaCompartir(fila.lineas)
  const filas = enFilas(lineas, await carritoAlDetalle(lineas.map((l) => l.varianteId), fichaPara))
  return filas.length > 0 ? { de: primerNombre(fila.user.name), filas } : null
}
