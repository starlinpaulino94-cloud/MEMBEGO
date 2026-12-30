'use server'

import { revalidatePath } from 'next/cache'
import { after } from 'next/server'
import type { SupplyV2PaymentMethod } from '@prisma/client'
import { sinEmpresa } from '@/lib/tenant'
import { createAdminClient } from '@/lib/supabase/admin'
import { uniqueFileName } from '@/lib/storage'
import { rutaOfertaSupply } from '@/lib/storage-rutas'
import { detectarTipoImagen, EXTENSION_DE_IMAGEN } from '@/lib/imagen-tipo'
import { exigirPermisoSupplyV2 } from './permisos'
import { comoError, contextoDeAuditoria, entero, fecha, fechaFinDeDia, refrescarSupplyV2, texto, type EstadoAccion } from './actions-util'
import type { SupplyV2AvailabilityMode, SupplyV2OfferPriceMode } from '@prisma/client'
import { cerrarOfertaEnTx, crearOfertaComisionEnTx, crearOfertaEnTx, editarOfertaEnTx, pausarOfertaEnTx, publicarOfertaEnTx, reanudarOfertaEnTx, type OfertaCreada } from './offers/service'
import { confirmarPagoEnTx, rechazarPagoEnTx, type PagoConfirmado } from './commerce/checkout'
import { RUTA_OFERTAS_CLIENTE, RUTA_OFERTAS_PUBLICAS } from './core/catalogo'
import { sincronizarOfertaMejorEsfuerzo } from '@/modules/supply-bridge/mejor-esfuerzo'

/**
 * MEMBEGO SUPPLY · server actions de OFERTAS y COBROS (lado plataforma).
 */

function refrescarOfertas(id?: string): void {
  refrescarSupplyV2('ofertas', 'supply', ...(id ? [`ofertas/${id}`] : []))
  revalidatePath('/promociones')
  revalidatePath(RUTA_OFERTAS_PUBLICAS, 'layout')
  revalidatePath(RUTA_OFERTAS_CLIENTE, 'layout')
  // Puente Supply → Catálogo (Fase 2.5): refleja el cambio en el catálogo de la
  // casa DESPUÉS de responder y sin poder tumbar la acción (la oferta ya se
  // guardó); si falla, el barrido del cron lo recoge.
  if (id) after(() => sincronizarOfertaMejorEsfuerzo(id))
}

/** El wizard crea y PUBLICA en una sola transacción: sin borradores que bloqueen supply (§12). */
const MODOS_PRECIO: readonly SupplyV2OfferPriceMode[] = ['FIXED', 'PERCENTAGE', 'FREE']

/**
 * Lee el modo de precio del formulario. Un modo que no reconocemos NO se
 * convierte en `FIXED` por su cuenta: eso cobraría el precio de lista en una
 * oferta que alguien quiso regalar. Se rechaza y se dice.
 */
function modoPrecio(fd: FormData): { priceMode: SupplyV2OfferPriceMode; priceModePercentage: string | null } {
  const bruto = texto(fd, 'priceMode', 20)
  const priceMode = (bruto || 'FIXED') as SupplyV2OfferPriceMode
  if (!MODOS_PRECIO.includes(priceMode)) throw new Error('El modo de precio no es válido.')
  const pct = texto(fd, 'priceModePercentage', 20)
  return { priceMode, priceModePercentage: priceMode === 'PERCENTAGE' ? pct || null : null }
}

/**
 * Igual, pero para EDITAR: si el formulario no manda el modo, no se toca.
 *
 * Aquí no vale el `?? 'FIXED'` de la creación: convertiría cada edición de una
 * oferta al 35 % en una de precio fijo, y el porcentaje que el operador escribió
 * desaparecería sin que nadie lo pidiera.
 */
function modoPrecioSiViene(fd: FormData): { priceMode?: SupplyV2OfferPriceMode; priceModePercentage?: string | null } {
  if (!fd.has('priceMode')) return {}
  return modoPrecio(fd)
}

export async function crearYPublicarOfertaAction(_prev: EstadoAccion<OfertaCreada>, fd: FormData): Promise<EstadoAccion<OfertaCreada>> {
  try {
    const actor = await exigirPermisoSupplyV2('SUPPLY_V2_OFFER_PUBLISH')
    const ctx = await contextoDeAuditoria(actor)
    const startsAt = fecha(fd, 'startsAt') ?? new Date()
    const quantity = entero(fd, 'quantity')
    if (quantity == null) return { error: 'Indica cuántas unidades destinar.' }
    const r = await sinEmpresa('Supply: crear y publicar una oferta', async (tx) => {
      const creada = await crearOfertaEnTx(
        tx,
        {
          catalogItemId: texto(fd, 'catalogItemId', 60),
          title: texto(fd, 'title', 160),
          description: texto(fd, 'description', 2000) || null,
          publicPrice: texto(fd, 'publicPrice', 20),
          salePrice: texto(fd, 'salePrice', 20) || null,
          ...modoPrecio(fd),
          quantity,
          // Vacío = no se toca, NO «vuelve a 1»: reiniciar un límite que nadie
      // escribió sería un cambio silencioso de las reglas de la oferta.
      perCustomerLimit: entero(fd, 'perCustomerLimit') ?? undefined,
          startsAt,
          endsAt: fechaFinDeDia(fd, 'endsAt'),
        },
        ctx
      )
      const pub = await publicarOfertaEnTx(tx, creada.id, ctx)
      return { ...creada, status: pub.status }
    })
    refrescarOfertas(r.id)
    return { success: `Oferta ${r.code} publicada.`, id: r.id, data: r }
  } catch (e) {
    return comoError(e, 'crearYPublicarOferta')
  }
}

/**
 * Slice 5 (§10–§12): oferta a COMISIÓN. Sin lote ni asignación: lo que se
 * congela es el acuerdo (resuelto en el servidor) y la disponibilidad propia.
 */
export async function crearYPublicarOfertaComisionAction(_prev: EstadoAccion<OfertaCreada>, fd: FormData): Promise<EstadoAccion<OfertaCreada>> {
  try {
    const actor = await exigirPermisoSupplyV2('SUPPLY_V2_COMMISSION_OFFER_MANAGE')
    const ctx = await contextoDeAuditoria(actor)
    const startsAt = fecha(fd, 'startsAt') ?? new Date()
    const availabilityMode = (texto(fd, 'availabilityMode', 20) || 'UNLIMITED') as SupplyV2AvailabilityMode
    const r = await sinEmpresa('Supply: crear y publicar una oferta a comisión', async (tx) => {
      const creada = await crearOfertaComisionEnTx(
        tx,
        {
          catalogItemId: texto(fd, 'catalogItemId', 60),
          title: texto(fd, 'title', 160),
          description: texto(fd, 'description', 2000) || null,
          publicPrice: texto(fd, 'publicPrice', 20),
          salePrice: texto(fd, 'salePrice', 20) || null,
          ...modoPrecio(fd),
          availabilityMode,
          availabilityQuantity: availabilityMode === 'UNLIMITED' ? null : entero(fd, 'availabilityQuantity'),
          perCustomerLimit: entero(fd, 'perCustomerLimit') ?? 1,
          startsAt,
          endsAt: fechaFinDeDia(fd, 'endsAt'),
        },
        ctx
      )
      const pub = await publicarOfertaEnTx(tx, creada.id, ctx)
      return { ...creada, status: pub.status }
    })
    refrescarOfertas(r.id)
    return { success: `Oferta a comisión ${r.code} publicada (${r.commissionPercentage} % según el acuerdo ${r.agreementCode}).`, id: r.id, data: r }
  } catch (e) {
    return comoError(e, 'crearYPublicarOfertaComision')
  }
}

export async function publicarOfertaAction(_prev: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  const id = texto(fd, 'offerId', 60)
  try {
    const actor = await exigirPermisoSupplyV2('SUPPLY_V2_OFFER_PUBLISH')
    const ctx = await contextoDeAuditoria(actor)
    await sinEmpresa('Supply: publicar una oferta', (tx) => publicarOfertaEnTx(tx, id, ctx))
    refrescarOfertas(id)
    return { success: 'Oferta publicada.', id }
  } catch (e) {
    return comoError(e, 'publicarOferta')
  }
}

/**
 * EDITAR una oferta publicada. Permiso de gestión, no de publicación: editar no
 * aparta supply. Solo viajan los campos que el formulario mandó: lo ausente no
 * se toca, y `description`/`endsAt` vacíos SÍ son un cambio (se borran).
 */
export async function editarOfertaAction(_prev: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  const id = texto(fd, 'offerId', 60)
  try {
    const actor = await exigirPermisoSupplyV2('SUPPLY_V2_OFFER_MANAGE')
    const ctx = await contextoDeAuditoria(actor)
    const fin = fd.get('endsAt')
    const d = {
      title: texto(fd, 'title', 160),
      description: texto(fd, 'description', 2000) || null,
      publicPrice: texto(fd, 'publicPrice', 20),
      salePrice: texto(fd, 'salePrice', 20) || undefined,
      ...modoPrecioSiViene(fd),
      perCustomerLimit: entero(fd, 'perCustomerLimit') ?? 1,
      endsAt: typeof fin === 'string' && fin.trim() ? fechaFinDeDia(fd, 'endsAt') : null,
    }
    const r = await sinEmpresa('Supply: editar una oferta', (tx) => editarOfertaEnTx(tx, id, d, ctx))
    refrescarOfertas(id)
    return {
      success: r.cambios.length ? `Oferta actualizada: ${r.cambios.join(', ')}.` : 'No había nada que cambiar.',
      id,
    }
  } catch (e) {
    return comoError(e, 'editarOferta')
  }
}

const MAX_BYTES_FOTO = 5 * 1024 * 1024
const BUCKET_FOTOS = 'promociones'

/**
 * Sube la foto de una oferta. El permiso se exige ANTES de tocar el almacén, el
 * tipo lo decide la firma del archivo (no `file.type`) y nunca se sobrescribe.
 * `imagePath` guarda la ruta del bucket; si la oferta no admite cambios, el
 * archivo recién subido se retira.
 */
export async function subirFotoOfertaAction(fd: FormData): Promise<EstadoAccion> {
  const id = texto(fd, 'offerId', 60)
  try {
    const actor = await exigirPermisoSupplyV2('SUPPLY_V2_OFFER_MANAGE')
    const ctx = await contextoDeAuditoria(actor)
    const file = fd.get('archivo')
    if (!(file instanceof File)) return { error: 'Archivo no válido.' }
    if (file.size > MAX_BYTES_FOTO) return { error: 'La imagen no puede superar 5 MB.' }
    const buffer = Buffer.from(await file.arrayBuffer())
    const tipo = detectarTipoImagen(buffer)
    if (!tipo) return { error: 'Formato no permitido. Usa JPG, PNG o WebP.' }

    const path = rutaOfertaSupply(id, uniqueFileName(EXTENSION_DE_IMAGEN[tipo]))
    const almacen = createAdminClient().storage.from(BUCKET_FOTOS)
    const { error } = await almacen.upload(path, buffer, { contentType: tipo, upsert: false })
    if (error) {
      console.error('[supply-oferta] subir foto:', error.message)
      return { error: 'No se pudo subir la imagen. Intenta de nuevo.' }
    }
    try {
      await sinEmpresa('Supply: foto de una oferta', (tx) => editarOfertaEnTx(tx, id, { imagePath: path }, ctx))
    } catch (e) {
      await almacen.remove([path]).catch(() => undefined)
      throw e
    }
    refrescarOfertas(id)
    return { success: 'Foto guardada.', id }
  } catch (e) {
    return comoError(e, 'subirFotoOferta')
  }
}

export async function quitarFotoOfertaAction(fd: FormData): Promise<EstadoAccion> {
  const id = texto(fd, 'offerId', 60)
  try {
    const actor = await exigirPermisoSupplyV2('SUPPLY_V2_OFFER_MANAGE')
    const ctx = await contextoDeAuditoria(actor)
    await sinEmpresa('Supply: quitar la foto de una oferta', (tx) => editarOfertaEnTx(tx, id, { imagePath: null }, ctx))
    refrescarOfertas(id)
    return { success: 'Foto quitada.', id }
  } catch (e) {
    return comoError(e, 'quitarFotoOferta')
  }
}

export async function pausarOfertaAction(_prev: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  const id = texto(fd, 'offerId', 60)
  try {
    const actor = await exigirPermisoSupplyV2('SUPPLY_V2_OFFER_MANAGE')
    const ctx = await contextoDeAuditoria(actor)
    await sinEmpresa('Supply: pausar una oferta', (tx) => pausarOfertaEnTx(tx, id, ctx))
    refrescarOfertas(id)
    return { success: 'Oferta pausada: no acepta compras nuevas.', id }
  } catch (e) {
    return comoError(e, 'pausarOferta')
  }
}

export async function reanudarOfertaAction(_prev: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  const id = texto(fd, 'offerId', 60)
  try {
    const actor = await exigirPermisoSupplyV2('SUPPLY_V2_OFFER_MANAGE')
    const ctx = await contextoDeAuditoria(actor)
    await sinEmpresa('Supply: reanudar una oferta', (tx) => reanudarOfertaEnTx(tx, id, ctx))
    refrescarOfertas(id)
    return { success: 'Oferta reactivada.', id }
  } catch (e) {
    return comoError(e, 'reanudarOferta')
  }
}

export async function finalizarOfertaAction(_prev: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  const id = texto(fd, 'offerId', 60)
  try {
    const actor = await exigirPermisoSupplyV2('SUPPLY_V2_OFFER_MANAGE')
    const ctx = await contextoDeAuditoria(actor)
    const motivo = texto(fd, 'reason', 500) || 'Finalizada desde la administración.'
    const r = await sinEmpresa('Supply: finalizar una oferta', (tx) => cerrarOfertaEnTx(tx, id, 'ENDED', motivo, ctx))
    refrescarOfertas(id)
    return { success: `Oferta finalizada. ${r.liberadas.toLocaleString('es-DO')} unidades volvieron al supply disponible.`, id }
  } catch (e) {
    return comoError(e, 'finalizarOferta')
  }
}

export async function cancelarOfertaAction(_prev: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  const id = texto(fd, 'offerId', 60)
  try {
    const actor = await exigirPermisoSupplyV2('SUPPLY_V2_OFFER_MANAGE')
    const ctx = await contextoDeAuditoria(actor)
    const motivo = texto(fd, 'reason', 500)
    if (!motivo) return { error: 'Escribe el motivo de la cancelación.' }
    const r = await sinEmpresa('Supply: cancelar una oferta', (tx) => cerrarOfertaEnTx(tx, id, 'CANCELLED', motivo, ctx))
    refrescarOfertas(id)
    return { success: `Oferta cancelada. ${r.liberadas.toLocaleString('es-DO')} unidades volvieron al supply disponible.`, id }
  } catch (e) {
    return comoError(e, 'cancelarOferta')
  }
}

// ── Cobros ──────────────────────────────────────────────────────────────────

export async function confirmarPagoClienteAction(_prev: EstadoAccion<PagoConfirmado>, fd: FormData): Promise<EstadoAccion<PagoConfirmado>> {
  const id = texto(fd, 'orderId', 60)
  try {
    const actor = await exigirPermisoSupplyV2('SUPPLY_V2_OFFER_MANAGE')
    const ctx = await contextoDeAuditoria(actor)
    const monto = texto(fd, 'amountSeen', 20)
    if (!monto) return { error: 'Indica el monto que viste en el banco.' }
    const metodo = (texto(fd, 'method', 20) || null) as SupplyV2PaymentMethod | null
    const r = await sinEmpresa('Supply: confirmar el pago de un cliente', (tx) => confirmarPagoEnTx(tx, { orderId: id, amountSeen: monto, method: metodo }, ctx))
    refrescarOfertas()
    revalidatePath('/superadmin/supply/ofertas/ventas')
    revalidatePath('/cliente/compras', 'layout')
    return {
      success: r.repetido ? `La compra ${r.number} ya estaba pagada.` : `Pago confirmado: ${r.entitlements.length} derecho(s) emitido(s) para ${r.number}.`,
      id,
      data: r,
    }
  } catch (e) {
    return comoError(e, 'confirmarPagoCliente')
  }
}

export async function rechazarPagoClienteAction(_prev: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  const id = texto(fd, 'orderId', 60)
  try {
    const actor = await exigirPermisoSupplyV2('SUPPLY_V2_OFFER_MANAGE')
    const ctx = await contextoDeAuditoria(actor)
    const motivo = texto(fd, 'reason', 500)
    if (!motivo) return { error: 'Escribe por qué se rechaza el pago.' }
    await sinEmpresa('Supply: rechazar el pago de un cliente', (tx) => rechazarPagoEnTx(tx, id, motivo, ctx))
    refrescarOfertas()
    revalidatePath('/superadmin/supply/ofertas/ventas')
    revalidatePath('/cliente/compras', 'layout')
    return { success: 'Pago rechazado: la unidad volvió a la oferta.', id }
  } catch (e) {
    return comoError(e, 'rechazarPagoCliente')
  }
}
