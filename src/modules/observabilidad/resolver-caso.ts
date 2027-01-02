'use server'

import { requireSection } from '@/lib/auth/guards'
import type { Respuesta } from '@/components/admin/diario/FormAccion'
import {
  anularPagoNoRecibidoAccion,
  cerrarSinEntregarAccion,
  consultarCobroEnDudaAccion,
  generarComprobanteAccion,
  generarComprobantesPendientesAccion,
  liberarCobroEnDudaAccion,
  marcarEntregadaAccion,
  reintentarEntregaAccion,
} from './conciliacion-actions'

/**
 * Resolver un caso de la conciliación desde un formulario. Solo reparte: quién puede, de qué empresa es el caso y qué exige
 * cada acción lo comprueban las acciones de siempre.
 */
export async function resolverCasoForm(_previo: Respuesta, datos: FormData): Promise<Respuesta> {
  const t = (clave: string) => String(datos.get(clave) ?? '').trim()
  const [id, nota] = [t('id'), t('nota')]
  const acciones: Record<string, () => ReturnType<typeof generarComprobanteAccion>> = {
    GENERAR_COMPROBANTE: () => generarComprobanteAccion(id),
    REINTENTAR_ENTREGA: () => reintentarEntregaAccion(id),
    MARCAR_ENTREGADA: () => marcarEntregadaAccion(id, nota),
    CERRAR_SIN_ENTREGAR: () => cerrarSinEntregarAccion(id, t('motivo'), nota),
    ANULAR_PAGO_NO_RECIBIDO: () => anularPagoNoRecibidoAccion(id, nota),
    CONSULTAR_COBRO_EN_DUDA: () => consultarCobroEnDudaAccion(id),
    LIBERAR_COBRO_EN_DUDA: () => liberarCobroEnDudaAccion(id, nota),
  }
  const accion = Object.hasOwn(acciones, t('que')) ? acciones[t('que')] : null
  if (!accion) return { error: 'Esa acción no existe.' }
  const r = await accion()
  if (!r.ok) return { error: r.error }
  const comprobante = r.transactionId && (await requireSection('facturas')) ? `/admin/facturas?comprobante=${r.transactionId}` : undefined
  return { ok: true, mensaje: r.mensaje, ir: comprobante }
}

/** «Generar los comprobantes que faltan»: los del mismo periodo que se está mirando. */
export async function generarComprobantesForm(_previo: Respuesta, datos: FormData): Promise<Respuesta> {
  if (!(await requireSection('pagos', 'confirmar_pago'))) return { error: 'Tu usuario no puede resolver cobros.' }
  const r = await generarComprobantesPendientesAccion(Number(datos.get('dias')))
  return r.ok ? { ok: true, mensaje: r.mensaje } : { error: r.error }
}
