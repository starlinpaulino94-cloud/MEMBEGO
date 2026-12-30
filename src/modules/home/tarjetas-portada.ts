/**
 * LAS TARJETAS QUE UNA EMPRESA ARMA PARA LA PORTADA (diseño nuevo). Puro: sin Prisma ni Next.
 *
 * Una tarjeta es una foto SIN letras, el texto aparte y a dónde lleva. Solo apunta a algo que hoy es público de la
 * propia empresa; si deja de serlo, la tarjeta no sale (se resuelve al leer, no se borra).
 */
import { z } from 'zod'
import { BOTONES_PORTADA, MAX_LINEA_PORTADA, MAX_TITULO_PORTADA } from './portada'

export const TIPOS_DESTINO = ['PRODUCTO', 'OFERTA', 'PROMOCION', 'PLAN', 'EXCURSION', 'TIENDA'] as const
export type TipoDestino = (typeof TIPOS_DESTINO)[number]

export const NOMBRE_DE_TIPO: Record<TipoDestino, string> = {
  PRODUCTO: 'Productos y servicios',
  OFERTA: 'Ofertas',
  PROMOCION: 'Promociones',
  PLAN: 'Planes',
  EXCURSION: 'Excursiones',
  TIENDA: 'Mi tienda',
}

/** Cuántas tarjetas puede tener una empresa (encendidas o apagadas). */
export const MAX_TARJETAS_POR_EMPRESA = 6

/** `TIPO:id`, como viaja en el formulario. */
export function partirDestino(valor: string): { tipo: TipoDestino; id: string } | null {
  const corte = valor.indexOf(':')
  const tipo = valor.slice(0, corte) as TipoDestino
  const id = valor.slice(corte + 1)
  return corte > 0 && TIPOS_DESTINO.includes(tipo) && /^[\w-]{1,64}$/.test(id) ? { tipo, id } : null
}

const Dia = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'La fecha no es válida.')
  .nullable()
  .default(null)

export const EntradaTarjeta = z
  .object({
    destino: z.string().refine((v) => partirDestino(v) !== null, 'Elige a dónde lleva la tarjeta.'),
    foto: z.string().trim().min(1, 'Sube una foto.').max(1000),
    sinLetras: z.literal(true, { message: 'Confirma que la foto no tiene letras, precios ni logos.' }),
    titulo: z.string().trim().min(1, 'Escribe el título.').max(MAX_TITULO_PORTADA, `El título admite hasta ${MAX_TITULO_PORTADA} letras.`),
    linea: z.string().trim().min(1, 'Escribe la línea corta.').max(MAX_LINEA_PORTADA, `La línea corta admite hasta ${MAX_LINEA_PORTADA} letras.`),
    boton: z.enum(BOTONES_PORTADA),
    letrasOscuras: z.boolean().default(false),
    desde: Dia,
    hasta: Dia,
  })
  .refine((v) => !v.desde || !v.hasta || v.desde <= v.hasta, { message: 'La fecha final va después de la inicial.', path: ['hasta'] })

export type EntradaTarjeta = z.infer<typeof EntradaTarjeta>

/** Un día escrito por la empresa, en hora dominicana (UTC-4, sin horario de verano). `fin` incluye el día entero. */
export function instanteDeDia(dia: string | null, fin = false): Date | null {
  if (!dia) return null
  const d = new Date(`${dia}T00:00:00-04:00`)
  if (fin) d.setUTCDate(d.getUTCDate() + 1)
  return d
}

export const diaDeInstante = (d: Date | null, fin = false): string | null =>
  d ? new Date(d.getTime() - (fin ? 1 : 0) - 4 * 3_600_000).toISOString().slice(0, 10) : null

export function tarjetaVigente(t: { activa: boolean; desde: Date | null; hasta: Date | null }, ahora: Date): boolean {
  return t.activa && (!t.desde || t.desde <= ahora) && (!t.hasta || t.hasta > ahora)
}

/** El origen de banner que corresponde a un destino (Relámpago no repite lo que ya está en la portada). */
export function origenDeDestino(tipo: string): 'CATALOGO' | 'OFERTA' | 'PROMOCION' | 'PLAN' | null {
  if (tipo === 'PRODUCTO') return 'CATALOGO'
  return tipo === 'OFERTA' || tipo === 'PROMOCION' || tipo === 'PLAN' ? tipo : null
}
