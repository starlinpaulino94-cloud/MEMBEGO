import { randomUUID } from 'node:crypto'
import { Prisma, type MembegoOrderOrigin, type MembegoOrderStatus, type MembegoPaymentEvidenceSource, type MembegoPaymentMethod, type MembegoVerificationLevel } from '@prisma/client'
import { siguienteNumero } from '@/lib/commerce-primitives/numeracion'
import type { Tx } from '@/lib/tenant'
import { normalizarCapacidades } from '@/modules/catalog/domain'
import type { ContextoAuditoria } from '@/modules/inventory/auditoria'
import type { CuotaDeOferta } from '@/modules/billing/domain'
import { FacturacionError } from '@/modules/billing/errores'
import { cerrarReclamoSinCanjeEnTx, liquidarReclamoEnTx, revertirReclamoEnTx, type ReclamoLiquidado } from '@/modules/deals/reclamos'
import { ajustarComisionPorVerificacionEnTx, registrarComisionDePedidoEnTx, revertirComisionDePedidoEnTx } from '@/modules/billing/service'
import { TTL_MAXIMO_MINUTOS } from '@/modules/inventory/domain'
import { InventarioError } from '@/modules/inventory/errores'
import { consumirReservaEnTx, devolverEnTx, liberarReservaEnTx, reservarEnTx, venderEnTx } from '@/modules/inventory/service'
import { recetasDeKitsEnTx } from '@/modules/inventory/kits-queries'
import { consumirKitsDeReferenciaEnTx, devolverKitsDeReferenciaEnTx, liberarKitsDeReferenciaEnTx, reservarKitEnTx } from '@/modules/inventory/kits-service'
import { nuevoTokenQr } from '@/modules/qr/token'
import { auditarPedido } from './auditoria'
import {
  ESTADOS_ABIERTOS,
  ESTADOS_AJUSTABLES,
  ESTADOS_CANCELABLES,
  ESTADOS_CANCELABLES_POR_CLIENTE,
  ESTADOS_CON_PAGO_REGISTRABLE,
  ESTADOS_CONFIRMABLES,
  ESTADOS_CON_TRANSFERENCIA_PENDIENTE,
  calcularPedido,
  confirmacionVigente,
  nivelDeVerificacion,
  normalizarMotivoPedido,
  normalizarNota,
  qrDePedidoVencido,
  validarAtribucion,
  validarPago,
  validarVerificacionExterna,
  vencimientoQrPedido,
  type DatosAtribucion,
  type PagoRegistrado,
} from './domain'
import { fallo } from './errores'
import { formatearFechaHora } from './formato'
import { MOTIVO_SIN_RESPUESTA } from './motivos'

/**
 * COMMERCE CORE · pedidos Membego — el servicio (Fase 3).
 *
 * El pedido unificado del marketplace. Cada función corre dentro de la `tx` de
 * quien llama (`conEmpresa`), así que el pedido, el inventario, la atribución y
 * la bitácora se confirman o se deshacen JUNTOS.
 *
 * CONCURRENCIA. Toda mutación de un pedido toma `SELECT … FOR UPDATE` sobre su
 * fila antes de leer su estado: dos escaneos del mismo QR, o un ajuste que se
 * cruza con una confirmación, se serializan. Quien llega segundo ve el estado
 * nuevo y recibe un mensaje claro, nunca un doble cierre. Debajo hay otra red:
 * el disparador `membego_orders_reglas` rechaza cualquier transición ilegal.
 *
 * PRECIOS. Salen SIEMPRE de la variante en la base, nunca de lo que mande quien
 * pide. Se congelan en la línea (el catálogo cambia; el pedido no).
 *
 * INVENTARIO. Las variantes que controlan inventario se APARTAN al crear el
 * pedido (reserva con la vigencia máxima), se VENDEN al cerrarlo y se LIBERAN al
 * cancelarlo. Si la reserva venció antes de cerrarse, se vende directamente de
 * lo disponible; si ya no alcanza, el cierre falla con un mensaje claro y el
 * pedido sigue LISTO (la empresa decide). Un servicio sin inventario no aparta
 * nada.
 *
 * QUIÉN. `ctx.actor` distingue empresa, cliente y sistema. Las acciones del
 * cliente exigen `customerId` y comprueban que el pedido sea suyo: el servicio
 * no confía en que la capa de arriba lo haya hecho.
 */

export interface ContextoPedido extends ContextoAuditoria {
  actor: 'EMPRESA' | 'CLIENTE' | 'SISTEMA'
}

/** El id que va a la bitácora: la FK es a `User`, y un cliente no siempre lo es. */
function contextoDeAuditoria(ctx: ContextoPedido): ContextoAuditoria {
  return { actorId: ctx.actor === 'CLIENTE' ? null : ctx.actorId, ipAddress: ctx.ipAddress, userAgent: ctx.userAgent }
}

/** Para el ledger de inventario: sí admite cualquier identificador (sin FK). */
function contextoDeInventario(ctx: ContextoPedido): ContextoAuditoria {
  return { actorId: ctx.actorId, ipAddress: ctx.ipAddress, userAgent: ctx.userAgent }
}

const REF_PEDIDO = 'ORDER'

export interface LineaPedido {
  varianteId: string
  cantidad: number
  /** Descuento en dinero sobre la línea (promociones). El cliente no lo fija. */
  descuento?: number | string
  /**
   * Precio unitario YA acordado en otro sistema (la compra de Supply que este
   * pedido envuelve). Solo lo admite el SISTEMA: el precio de quien pide sale
   * siempre del catálogo.
   */
  precioUnitario?: number | string
}

export interface EntradaPedido {
  customerId: string
  locationId: string
  origin: MembegoOrderOrigin
  lineas: readonly LineaPedido[]
  atribucion: DatosAtribucion
  paymentMethod?: MembegoPaymentMethod | null
  notas?: string | null
  /** Reintentar la MISMA creación devuelve el pedido ya creado. */
  idempotencyKey?: string | null
  /** El documento externo del que nace (envoltorio de Supply). */
  fuente?: { tipo: string; id: string } | null
  /** Impuestos del pedido (0 por defecto: la decisión fiscal es de una fase posterior). */
  impuesto?: number | string
  ahora?: Date
}

export interface ResultadoCreacion {
  pedidoId: string
  code: string
  status: MembegoOrderStatus
  total: string
  /** true si ya existía (misma clave de idempotencia o mismo documento de origen). */
  repetido: boolean
}

// ── Lectura y candado ────────────────────────────────────────────────────────

const INCLUIR_PEDIDO = {
  lines: { orderBy: { createdAt: 'asc' } },
  attribution: true,
  confirmation: true,
  payment: true,
} satisfies Prisma.MembegoOrderInclude

export type PedidoCompleto = Prisma.MembegoOrderGetPayload<{ include: typeof INCLUIR_PEDIDO }>

/** Cuántos pedidos tiene abiertos (esperando, en preparación o listos) esta ficha de cliente. */
export async function contarPedidosAbiertosEnTx(tx: Tx, companyId: string, customerId: string): Promise<number> {
  return tx.membegoOrder.count({ where: { companyId, customerId, status: { in: [...ESTADOS_ABIERTOS] } } })
}

/** Toma el candado de la fila del pedido y lo lee ya bloqueado. */
async function pedidoBloqueado(tx: Tx, companyId: string, pedidoId: string): Promise<PedidoCompleto> {
  if (typeof pedidoId !== 'string' || pedidoId === '') fallo('PEDIDO_NO_ENCONTRADO', 'El pedido no existe.')
  const filas = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "membego_orders" WHERE "id" = ${pedidoId} AND "companyId" = ${companyId} FOR UPDATE`
  if (filas.length === 0) fallo('PEDIDO_NO_ENCONTRADO', 'El pedido no existe.')
  return tx.membegoOrder.findFirstOrThrow({ where: { id: pedidoId, companyId }, include: INCLUIR_PEDIDO })
}

/** Toma el candado de la fila del pedido y lo lee ya bloqueado (para quien necesita decidir con el pedido congelado, como la caja). */
export const bloquearPedidoEnTx = pedidoBloqueado

/** Lectura sin candado (consultas). */
export async function obtenerPedidoEnTx(tx: Tx, companyId: string, pedidoId: string): Promise<PedidoCompleto | null> {
  return tx.membegoOrder.findFirst({ where: { id: pedidoId, companyId }, include: INCLUIR_PEDIDO })
}

function exigirDelCliente(pedido: { customerId: string }, ctx: ContextoPedido, customerId: string | undefined): void {
  if (ctx.actor !== 'CLIENTE') return
  // Mismo mensaje que «no existe»: no se revela que el pedido es de otra persona.
  if (!customerId || pedido.customerId !== customerId) fallo('PEDIDO_NO_ENCONTRADO', 'El pedido no existe.')
}

const decimalATexto = (d: Prisma.Decimal): string => d.toFixed(2)

// ── Crear ────────────────────────────────────────────────────────────────────

function claveValida(k: unknown): string | null {
  if (k === undefined || k === null || k === '') return null
  if (typeof k !== 'string' || k.length > 120) fallo('CLAVE_INVALIDA', 'La clave de idempotencia no es válida.')
  return k
}

function fuenteValida(f: EntradaPedido['fuente']): { tipo: string; id: string } | null {
  if (f === undefined || f === null) return null
  if (typeof f.tipo !== 'string' || typeof f.id !== 'string' || f.tipo === '' || f.id === '' || f.tipo.length > 60 || f.id.length > 120) {
    fallo('FUENTE_INVALIDA', 'El documento de origen del pedido no es válido.')
  }
  return f
}

/** Une las líneas que piden la misma variante: dos renglones iguales son uno solo. */
function unirLineas(lineas: readonly LineaPedido[]): LineaPedido[] {
  if (!Array.isArray(lineas) || lineas.length === 0) fallo('SIN_LINEAS', 'El pedido no tiene nada que pedir.')
  const porVariante = new Map<string, LineaPedido>()
  for (const l of lineas) {
    if (typeof l?.varianteId !== 'string' || l.varianteId === '') fallo('VARIANTE_NO_ENCONTRADA', 'Una de las líneas no indica qué se pide.')
    const previa = porVariante.get(l.varianteId)
    if (!previa) {
      porVariante.set(l.varianteId, { ...l })
      continue
    }
    // Dos renglones de la misma variante con precios distintos no se pueden fundir en uno.
    if (String(previa.precioUnitario ?? '') !== String(l.precioUnitario ?? '')) fallo('PRECIOS_DISTINTOS', 'Dos renglones de la misma variante tienen precios distintos.')
    previa.cantidad = (previa.cantidad ?? 0) + (l.cantidad ?? 0)
    if (l.descuento !== undefined || previa.descuento !== undefined) {
      previa.descuento = new Prisma.Decimal(previa.descuento ?? 0).plus(l.descuento ?? 0).toString()
    }
  }
  return [...porVariante.values()]
}

/**
 * Crea un pedido: valida cliente, sucursal y variantes, fija los precios desde el
 * catálogo, aparta el inventario de lo que lo controla, registra la atribución y
 * lo deja AWAITING_MERCHANT esperando a la empresa.
 */
export async function crearPedidoEnTx(tx: Tx, companyId: string, e: EntradaPedido, ctx: ContextoPedido): Promise<ResultadoCreacion> {
  const ahora = e.ahora ?? new Date()
  const clave = claveValida(e.idempotencyKey)
  const fuente = fuenteValida(e.fuente)

  // ¿Ya existe? Reintentar la misma creación no duplica el pedido.
  if (clave) {
    const previo = await tx.membegoOrder.findFirst({ where: { companyId, idempotencyKey: clave } })
    if (previo) {
      if (previo.customerId !== e.customerId) fallo('CLAVE_REUTILIZADA', 'Esa clave de idempotencia ya se usó para otro pedido.')
      return { pedidoId: previo.id, code: previo.code, status: previo.status, total: decimalATexto(previo.total), repetido: true }
    }
  }
  if (fuente) {
    const previo = await tx.membegoOrder.findFirst({ where: { companyId, sourceType: fuente.tipo, sourceId: fuente.id } })
    if (previo) return { pedidoId: previo.id, code: previo.code, status: previo.status, total: decimalATexto(previo.total), repetido: true }
  }

  const errorAtribucion = validarAtribucion(e.atribucion)
  if (errorAtribucion) fallo('ATRIBUCION_INVALIDA', errorAtribucion)
  const notas = normalizarNota(e.notas)
  if (!notas.ok) fallo('NOTA_INVALIDA', notas.error)

  const cliente = await tx.cliente.findFirst({ where: { id: e.customerId, companyId }, select: { id: true } })
  if (!cliente) fallo('CLIENTE_NO_ENCONTRADO', 'El cliente no existe.')
  const sucursal = await tx.sucursal.findFirst({ where: { id: e.locationId, companyId }, select: { id: true, nombre: true, activa: true } })
  if (!sucursal) fallo('SUCURSAL_NO_ENCONTRADA', 'La sucursal no existe.')
  if (!sucursal.activa) fallo('SUCURSAL_INACTIVA', `La sucursal «${sucursal.nombre}» está desactivada.`)

  const unidas = unirLineas(e.lineas)
  // Un pedido que ENVUELVE una compra ya hecha en otro sistema (Supply) refleja un hecho
  // consumado: el precio es el que se pagó y el ítem pudo haberse pausado después de la compra.
  const hechoConsumado = e.origin === 'SUPPLY' && ctx.actor === 'SISTEMA'
  if (unidas.some((l) => l.precioUnitario !== undefined) && ctx.actor !== 'SISTEMA') {
    fallo('PRECIO_NO_PERMITIDO', 'El precio de un pedido sale del catálogo: no se puede fijar desde aquí.')
  }
  // El descuento de una línea lo fija un flujo del servidor que lo verificó (una oferta con presupuesto, el envoltorio de Supply): quien pide nunca lo fija.
  if (unidas.some((l) => l.descuento !== undefined) && ctx.actor !== 'SISTEMA') {
    fallo('DESCUENTO_NO_PERMITIDO', 'El descuento de un pedido no se puede fijar desde aquí.')
  }
  const variantes = await tx.catalogVariant.findMany({
    where: { companyId, id: { in: unidas.map((l) => l.varianteId) } },
    include: { item: { select: { id: true, name: true, type: true, status: true, source: true, currency: true, capabilities: true } } },
  })
  const porId = new Map(variantes.map((v) => [v.id, v]))

  const lineasCalculo: { quantity: number; unitPrice: number | string | Prisma.Decimal; discount?: number | string }[] = []
  for (const l of unidas) {
    const v = porId.get(l.varianteId)
    if (!v) fallo('VARIANTE_NO_ENCONTRADA', 'Uno de los productos ya no existe.')
    const nombre = v.item.name
    if (!hechoConsumado) {
      if (v.item.status !== 'ACTIVE') fallo('ITEM_NO_DISPONIBLE', `«${nombre}» no está a la venta.`)
      if (v.status !== 'ACTIVE') fallo('VARIANTE_NO_DISPONIBLE', `«${nombre}» (${v.name}) no está disponible.`)
      const capacidades = normalizarCapacidades(v.item.type, v.item.capabilities)
      if (e.origin === 'MARKETPLACE' && !capacidades.availableMarketplace) fallo('ITEM_NO_DISPONIBLE', `«${nombre}» no se vende por el marketplace.`)
      if (e.origin === 'POS' && !capacidades.availablePOS) fallo('ITEM_NO_DISPONIBLE', `«${nombre}» no se vende en caja.`)
    }
    // Las ofertas de Supply se compran por el checkout de Supply; el pedido de
    // Membego las envuelve (origin SUPPLY) pero no las vende por su cuenta.
    if (v.item.source === 'SUPPLY' && e.origin !== 'SUPPLY') fallo('ITEM_DE_SUPPLY', `«${nombre}» es una oferta de Membego Supply: se compra por su propio checkout.`)
    if (v.item.source !== 'SUPPLY' && e.origin === 'SUPPLY') fallo('ORIGEN_INCOHERENTE', `«${nombre}» no es una oferta de Supply.`)
    lineasCalculo.push({ quantity: l.cantidad, unitPrice: l.precioUnitario !== undefined ? l.precioUnitario : v.price, discount: l.descuento })
  }

  const monedas = new Set(variantes.map((v) => v.item.currency))
  if (monedas.size > 1) fallo('MONEDAS_MEZCLADAS', 'Un pedido no puede mezclar monedas.')
  const moneda = [...monedas][0] ?? 'DOP'

  let totales: ReturnType<typeof calcularPedido>
  try {
    totales = calcularPedido(lineasCalculo, { tax: e.impuesto })
  } catch (err) {
    fallo('PEDIDO_INVALIDO', err instanceof Error ? err.message : 'El pedido no es válido.')
  }

  const code = await siguienteNumero(
    tx,
    'MBG-PED',
    async (prefijo) => {
      const ultimo = await tx.membegoOrder.findFirst({
        where: { companyId, code: { startsWith: prefijo } },
        orderBy: { code: 'desc' },
        select: { code: true },
      })
      return ultimo?.code ?? null
    },
    ahora,
    `pedido:${companyId}`
  )

  const pedido = await tx.membegoOrder.create({
    data: {
      companyId,
      code,
      locationId: sucursal.id,
      customerId: cliente.id,
      status: 'CREATED',
      origin: e.origin,
      paymentMethod: e.paymentMethod ?? null,
      currency: moneda,
      subtotal: totales.subtotal,
      discount: totales.discount,
      adjustment: totales.adjustment,
      commissionableBase: totales.commissionableBase,
      tax: totales.tax,
      total: totales.total,
      notes: notas.valor,
      idempotencyKey: clave,
      sourceType: fuente?.tipo ?? null,
      sourceId: fuente?.id ?? null,
    },
  })

  // Aparta el inventario ANTES de escribir las líneas: la línea guarda el id de
  // su reserva y es inmutable. Si algo no alcanza, falla todo y no queda nada.
  // INV-5d: un KIT no tiene existencias propias (su línea no guarda reserva): aparta sus COMPONENTES, que quedan anotados por pedido.
  const kits = await recetasDeKitsEnTx(tx, companyId, unidas.map((l) => l.varianteId))
  for (let i = 0; i < unidas.length; i++) {
    const l = unidas[i]
    const v = porId.get(l.varianteId)!
    const calculada = totales.lineas[i]
    let reservaId: string | null = null
    if (!normalizarCapacidades(v.item.type, v.item.capabilities).trackInventory && kits.has(v.id)) {
      await reservarKitEnTx(
        tx,
        companyId,
        { kitVarianteId: v.id, sucursalId: sucursal.id, cantidad: l.cantidad, ttlMinutos: TTL_MAXIMO_MINUTOS, referencia: { tipo: REF_PEDIDO, id: pedido.id }, claveBase: `pedido:${pedido.id}`, ahora },
        contextoDeInventario(ctx)
      )
    } else if (normalizarCapacidades(v.item.type, v.item.capabilities).trackInventory) {
      const r = await reservarEnTx(
        tx,
        companyId,
        {
          varianteId: v.id,
          sucursalId: sucursal.id,
          cantidad: l.cantidad,
          ttlMinutos: TTL_MAXIMO_MINUTOS,
          referencia: { tipo: REF_PEDIDO, id: pedido.id },
          idempotencyKey: `pedido:${pedido.id}:${v.id}`,
          ahora,
        },
        contextoDeInventario(ctx)
      )
      reservaId = r.reservaId
    }
    await tx.membegoOrderLine.create({
      data: {
        companyId,
        orderId: pedido.id,
        catalogVariantId: v.id,
        description: v.name && v.name !== v.item.name ? `${v.item.name} — ${v.name}` : v.item.name,
        sku: v.sku,
        quantity: calculada.quantity,
        unitPrice: calculada.unitPrice,
        discount: calculada.discount,
        lineTotal: calculada.lineTotal,
        inventoryReservationId: reservaId,
      },
    })
  }

  await tx.orderAttribution.create({
    data: {
      companyId,
      orderId: pedido.id,
      channel: e.atribucion.channel,
      campaignId: e.atribucion.campaignId ?? null,
      promotionId: e.atribucion.promotionId ?? null,
      referralCode: e.atribucion.referralCode ?? null,
      supplyV2OfferId: e.atribucion.supplyV2OfferId ?? null,
    },
  })

  await tx.membegoOrder.update({ where: { id: pedido.id }, data: { status: 'AWAITING_MERCHANT' } })

  await auditarPedido(tx, contextoDeAuditoria(ctx), companyId, 'ORDER_CREATED', pedido.id, {
    code,
    por: ctx.actor,
    origen: e.origin,
    canal: e.atribucion.channel,
    lineas: unidas.length,
    total: decimalATexto(totales.total),
  })

  return { pedidoId: pedido.id, code, status: 'AWAITING_MERCHANT', total: decimalATexto(totales.total), repetido: false }
}

// ── Aceptar, ajustar, marcar listo ───────────────────────────────────────────

function exigirEstado(pedido: { code: string; status: MembegoOrderStatus }, permitidos: readonly MembegoOrderStatus[], mensaje: string): void {
  if (!permitidos.includes(pedido.status)) fallo('ESTADO_INVALIDO', `${mensaje} (el pedido ${pedido.code} está en ${pedido.status}).`)
}

/** La empresa acepta el pedido: empieza a atenderlo. */
export async function aceptarPedidoEnTx(tx: Tx, companyId: string, pedidoId: string, ctx: ContextoPedido, ahora = new Date()) {
  const p = await pedidoBloqueado(tx, companyId, pedidoId)
  if (p.status === 'IN_PROGRESS') return { pedidoId: p.id, status: p.status, repetido: true }
  exigirEstado(p, ['AWAITING_MERCHANT'], 'Solo se acepta un pedido que espera a la empresa')
  await tx.membegoOrder.update({ where: { id: p.id }, data: { status: 'IN_PROGRESS', acceptedAt: ahora } })
  await auditarPedido(tx, contextoDeAuditoria(ctx), companyId, 'ORDER_ACCEPTED', p.id, { code: p.code, por: ctx.actor })
  return { pedidoId: p.id, status: 'IN_PROGRESS' as const, repetido: false }
}

/**
 * La empresa fija el ajuste del monto (+ recargo, − rebaja) con un motivo. Es el
 * valor TOTAL del ajuste, no un incremento: pedir el mismo dos veces no lo suma.
 * El cliente tiene que volver a confirmar el monto nuevo.
 */
export async function ajustarMontoEnTx(
  tx: Tx,
  companyId: string,
  pedidoId: string,
  e: { ajuste: number | string; motivo: string },
  ctx: ContextoPedido
) {
  const p = await pedidoBloqueado(tx, companyId, pedidoId)
  exigirEstado(p, ESTADOS_AJUSTABLES, 'El monto solo se ajusta mientras el pedido se atiende')
  const motivo = normalizarMotivoPedido(e.motivo)
  if (!motivo.ok) fallo('MOTIVO_INVALIDO', motivo.error)

  let totales: ReturnType<typeof calcularPedido>
  try {
    // Mismas cifras que el pedido, con el ajuste nuevo: reutiliza la aritmética del dominio.
    totales = calcularPedido([{ quantity: 1, unitPrice: p.subtotal, discount: p.discount }], { adjustment: e.ajuste, tax: p.tax })
  } catch (err) {
    fallo('AJUSTE_INVALIDO', err instanceof Error ? err.message : 'El ajuste no es válido.')
  }

  const cambia = !totales.adjustment.equals(p.adjustment)
  if (!cambia) return { pedidoId: p.id, total: decimalATexto(p.total), repetido: true }

  await tx.membegoOrder.update({
    where: { id: p.id },
    data: {
      adjustment: totales.adjustment,
      adjustmentReason: totales.adjustment.isZero() ? null : motivo.valor,
      commissionableBase: totales.commissionableBase,
      total: totales.total,
      // La confirmación anterior era de otro monto: el cliente confirma de nuevo.
      customerConfirmedAt: null,
    },
  })
  await auditarPedido(tx, contextoDeAuditoria(ctx), companyId, 'ORDER_ADJUSTED', p.id, {
    code: p.code,
    por: ctx.actor,
    motivo: motivo.valor,
    antes: { ajuste: decimalATexto(p.adjustment), total: decimalATexto(p.total) },
    despues: { ajuste: decimalATexto(totales.adjustment), total: decimalATexto(totales.total) },
  })
  return { pedidoId: p.id, total: decimalATexto(totales.total), repetido: false }
}

/**
 * La empresa marca el pedido LISTO: se emite el QR con el que el cliente lo
 * recoge. Puede venir directo de AWAITING_MERCHANT cuando no hay nada que preparar.
 */
export async function marcarListoEnTx(tx: Tx, companyId: string, pedidoId: string, ctx: ContextoPedido, ahora = new Date()) {
  const p = await pedidoBloqueado(tx, companyId, pedidoId)
  if (p.status === 'READY') return { pedidoId: p.id, status: p.status, qrToken: p.qrToken, qrExpiresAt: p.qrExpiresAt, repetido: true }
  exigirEstado(p, ['AWAITING_MERCHANT', 'IN_PROGRESS'], 'Solo se marca listo un pedido que se está atendiendo')
  const qrToken = nuevoTokenQr()
  const qrExpiresAt = vencimientoQrPedido(ahora)
  await tx.membegoOrder.update({
    where: { id: p.id },
    data: { status: 'READY', readyAt: ahora, acceptedAt: p.acceptedAt ?? ahora, qrToken, qrExpiresAt },
  })
  await auditarPedido(tx, contextoDeAuditoria(ctx), companyId, 'ORDER_READY', p.id, { code: p.code, por: ctx.actor })
  return { pedidoId: p.id, status: 'READY' as const, qrToken, qrExpiresAt, repetido: false }
}

/** Emite un QR nuevo para un pedido LISTO (se perdió o venció). El anterior deja de valer. */
export async function renovarQrEnTx(
  tx: Tx,
  companyId: string,
  pedidoId: string,
  e: { customerId?: string },
  ctx: ContextoPedido,
  ahora = new Date()
) {
  const p = await pedidoBloqueado(tx, companyId, pedidoId)
  exigirDelCliente(p, ctx, e.customerId)
  exigirEstado(p, ['READY'], 'Solo un pedido listo tiene QR')
  const qrToken = nuevoTokenQr()
  const qrExpiresAt = vencimientoQrPedido(ahora)
  await tx.membegoOrder.update({ where: { id: p.id }, data: { qrToken, qrExpiresAt } })
  return { pedidoId: p.id, qrToken, qrExpiresAt }
}

// ── Confirmación del cliente y pago registrado ───────────────────────────────

/** La constancia tal como la necesita el dominio para derivar el nivel (con quién la respalda). */
function pagoDe(p: { method: MembegoPaymentMethod; amount: Prisma.Decimal; reference: string | null; source: MembegoPaymentEvidenceSource } | null): PagoRegistrado | null {
  return p ? { method: p.method, amount: p.amount, reference: p.reference, source: p.source } : null
}

async function recalcularNivel(tx: Tx, companyId: string, pedidoId: string): Promise<MembegoVerificationLevel> {
  const p = await tx.membegoOrder.findFirstOrThrow({ where: { id: pedidoId, companyId }, include: { confirmation: true, payment: true } })
  const nivel = nivelDeVerificacion({ status: p.status, total: p.total, confirmacion: p.confirmation, pago: pagoDe(p.payment) })
  if (nivel !== p.verificationLevel) await tx.membegoOrder.update({ where: { id: p.id }, data: { verificationLevel: nivel } })
  return nivel
}

/**
 * El cliente confirma el monto. `montoVisto` es lo que tenía en pantalla: si la
 * empresa lo cambió entretanto, la confirmación se rechaza para que nadie
 * confirme una cifra que no vio.
 */
export async function confirmarMontoEnTx(
  tx: Tx,
  companyId: string,
  pedidoId: string,
  e: { customerId: string; montoVisto: number | string },
  ctx: ContextoPedido,
  ahora = new Date()
) {
  const p = await pedidoBloqueado(tx, companyId, pedidoId)
  exigirDelCliente(p, { ...ctx, actor: 'CLIENTE' }, e.customerId)
  exigirEstado(p, ESTADOS_CONFIRMABLES, 'El monto se confirma cuando la empresa ya aceptó el pedido')

  let visto: Prisma.Decimal
  try {
    visto = new Prisma.Decimal(e.montoVisto)
    if (!visto.isFinite()) throw new Error('no finito')
  } catch {
    fallo('MONTO_INVALIDO', 'El monto que confirmas no es válido.')
  }
  if (!visto.equals(p.total)) fallo('MONTO_CAMBIO', `El monto cambió a ${decimalATexto(p.total)}. Revísalo y vuelve a confirmar.`)

  if (confirmacionVigente(p.total, p.confirmation)) return { pedidoId: p.id, repetido: true }

  await tx.customerConfirmation.upsert({
    where: { orderId: p.id },
    create: { companyId, orderId: p.id, confirmedTotal: p.total, confirmedAt: ahora },
    update: { confirmedTotal: p.total, confirmedAt: ahora },
  })
  await tx.membegoOrder.update({ where: { id: p.id }, data: { customerConfirmedAt: ahora } })
  await recalcularNivel(tx, companyId, p.id)
  await auditarPedido(tx, contextoDeAuditoria({ ...ctx, actor: 'CLIENTE' }), companyId, 'ORDER_CONFIRMED', p.id, {
    code: p.code,
    por: 'CLIENTE',
    total: decimalATexto(p.total),
  })
  return { pedidoId: p.id, repetido: false }
}

/**
 * El cliente envía la foto de su transferencia. Uno por pedido, y solo mientras se espera ese dinero. NO registra ningún pago ni mueve el
 * estado ni el nivel de verificación: la empresa mira su banco y lo registra ella. `ruta` ya viene comprobada (es de este
 * pedido). El rastro es la propia fecha de envío, que no se puede cambiar.
 */
export async function recibirComprobanteEnTx(tx: Tx, companyId: string, pedidoId: string, e: { customerId: string; ruta: string }, ctx: ContextoPedido, ahora = new Date()) {
  const p = await pedidoBloqueado(tx, companyId, pedidoId)
  exigirDelCliente(p, { ...ctx, actor: 'CLIENTE' }, e.customerId)
  if (p.receiptPath) fallo('ESTADO_INVALIDO', 'Ya enviaste el comprobante de este pedido. La tienda lo está revisando.')
  if (p.paymentMethod !== 'TRANSFER' || p.payment) fallo('ESTADO_INVALIDO', 'Este pedido no espera una transferencia.')
  exigirEstado(p, ESTADOS_CON_TRANSFERENCIA_PENDIENTE, 'El comprobante se envía mientras el pedido está abierto')
  await tx.membegoOrder.update({ where: { id: p.id }, data: { receiptPath: e.ruta, receiptSentAt: ahora } })
  return { pedidoId: p.id }
}

/**
 * La empresa deja constancia de un pago hecho fuera de la plataforma. No mueve
 * dinero. Con un método verificable (tarjeta, transferencia), una referencia y el
 * monto del pedido, sube el nivel de verificación.
 */
export async function registrarPagoEnTx(
  tx: Tx,
  companyId: string,
  pedidoId: string,
  e: { method: MembegoPaymentMethod; amount: number | string; reference?: string | null; notes?: string | null },
  ctx: ContextoPedido,
  ahora = new Date()
) {
  const p = await pedidoBloqueado(tx, companyId, pedidoId)
  exigirEstado(p, ESTADOS_CON_PAGO_REGISTRABLE, 'El pago se registra cuando el pedido está listo o completado')
  const error = validarPago(e)
  if (error) fallo('PAGO_INVALIDO', error)
  // Una constancia que ya respaldó una fuente externa no se pisa con la palabra de la empresa.
  if (p.payment && p.payment.source !== 'MERCHANT_REPORTED') {
    fallo('PAGO_YA_VERIFICADO', `El pago del pedido ${p.code} ya está verificado por ${ETIQUETA_FUENTE[p.payment.source]}; no se registra encima.`)
  }
  const referencia = typeof e.reference === 'string' && e.reference.trim() !== '' ? e.reference.trim() : null
  const notas = typeof e.notes === 'string' && e.notes.trim() !== '' ? e.notes.trim().slice(0, 300) : null
  const monto = new Prisma.Decimal(e.amount)

  // Lo que registra la empresa es SIEMPRE «reportado por el negocio»: la verificación llega de fuera.
  await tx.paymentEvidence.upsert({
    where: { orderId: p.id },
    create: { companyId, orderId: p.id, method: e.method, amount: monto, reference: referencia, notes: notas, source: 'MERCHANT_REPORTED', recordedByUserId: ctx.actorId, recordedAt: ahora },
    update: { method: e.method, amount: monto, reference: referencia, notes: notas, source: 'MERCHANT_REPORTED', verifiedAt: null, verificationRef: null, verifiedByUserId: null, recordedByUserId: ctx.actorId, recordedAt: ahora },
  })
  await tx.membegoOrder.update({ where: { id: p.id }, data: { paymentMethod: e.method } })
  await recalcularNivel(tx, companyId, p.id)
  await auditarPedido(tx, contextoDeAuditoria(ctx), companyId, 'ORDER_PAYMENT_RECORDED', p.id, {
    code: p.code,
    por: ctx.actor,
    metodo: e.method,
    monto: decimalATexto(monto),
    conReferencia: referencia !== null,
    fuente: 'MERCHANT_REPORTED',
  })
  return { pedidoId: p.id }
}

const ETIQUETA_FUENTE: Record<MembegoPaymentEvidenceSource, string> = {
  MERCHANT_REPORTED: 'el negocio',
  GATEWAY_VERIFIED: 'la pasarela de pago',
  BANK_RECONCILED: 'la conciliación bancaria',
  PROVIDER_VERIFIED: 'el proveedor',
}

export interface VerificacionExterna {
  /** Quién respalda el pago: pasarela firmada, extracto bancario conciliado o proveedor. Nunca la empresa. */
  source: MembegoPaymentEvidenceSource
  /** El identificador del hecho externo (id de transacción, referencia del extracto…). Clave de idempotencia. */
  verificationRef: string
  method: MembegoPaymentMethod
  amount: number | string
  /** La referencia que el negocio verá (número de autorización, de transferencia). Si falta, se usa la del hecho externo. */
  reference?: string | null
  verifiedAt?: Date
}

export type ResultadoVerificacion = {
  pedidoId: string
  nivel: MembegoVerificationLevel
  /** true si esta misma referencia externa ya había verificado el pedido. */
  repetido: boolean
  /** Qué hizo Merchant Billing con la comisión ya cobrada (null si el pedido no está cerrado o no comisiona). */
  comision: string | null
}

/**
 * Una FUENTE EXTERNA confirma el pago de un pedido: la pasarela (callback firmado), la
 * conciliación bancaria (el superadmin con el extracto) o el proveedor. Es lo único que lleva un
 * pedido a `PAYMENT_VERIFIED`; una referencia tecleada por un empleado se queda en
 * `EXTERNAL_PAYMENT_REPORTED` (`registrarPagoEnTx`).
 *
 * Solo el SISTEMA (webhooks, puentes) o el superadmin (`actorId` obligatorio) la escriben; la
 * empresa, nunca. Idempotente por la referencia externa: el mismo hecho no verifica dos veces,
 * y otro hecho distinto sobre un pedido ya verificado se rechaza (una constancia por pedido).
 *
 * Si el pedido ya está COMPLETED y su comisión se cobró como CPA (modelo HYBRID), Merchant
 * Billing asienta la diferencia hasta el porcentaje en la MISMA transacción
 * (`ajustarComisionPorVerificacionEnTx`): el libro no se edita, se le añade un asiento.
 */
export async function verificarPagoExternamenteEnTx(
  tx: Tx,
  companyId: string,
  pedidoId: string,
  v: VerificacionExterna,
  ctx: ContextoPedido & { superadmin?: boolean },
  ahora = new Date()
): Promise<ResultadoVerificacion> {
  if (ctx.actor !== 'SISTEMA' && !(ctx.actor === 'EMPRESA' && ctx.superadmin === true && ctx.actorId)) {
    fallo('SOLO_SISTEMA', 'Un pago lo verifica una fuente externa a través del sistema o del superadmin; la empresa solo lo reporta.')
  }
  const error = validarVerificacionExterna(v)
  if (error) fallo('VERIFICACION_INVALIDA', error)
  const p = await pedidoBloqueado(tx, companyId, pedidoId)
  exigirEstado(p, ESTADOS_CON_PAGO_REGISTRABLE, 'El pago se verifica cuando el pedido está listo o completado')
  const ref = v.verificationRef.trim()
  if (p.payment && p.payment.source !== 'MERCHANT_REPORTED') {
    if (p.payment.verificationRef === ref) {
      return { pedidoId: p.id, nivel: p.verificationLevel, repetido: true, comision: null }
    }
    fallo('PAGO_YA_VERIFICADO', `El pago del pedido ${p.code} ya está verificado por ${ETIQUETA_FUENTE[p.payment.source]} con otra referencia.`)
  }
  const monto = new Prisma.Decimal(v.amount)
  const referencia = typeof v.reference === 'string' && v.reference.trim() !== '' ? v.reference.trim() : ref
  const cuando = v.verifiedAt ?? ahora
  await tx.paymentEvidence.upsert({
    where: { orderId: p.id },
    create: { companyId, orderId: p.id, method: v.method, amount: monto, reference: referencia, source: v.source, verifiedAt: cuando, verificationRef: ref, verifiedByUserId: ctx.actorId, recordedByUserId: ctx.actorId, recordedAt: ahora },
    update: { method: v.method, amount: monto, reference: referencia, source: v.source, verifiedAt: cuando, verificationRef: ref, verifiedByUserId: ctx.actorId, recordedAt: ahora },
  })
  await tx.membegoOrder.update({ where: { id: p.id }, data: { paymentMethod: v.method } })
  const nivel = await recalcularNivel(tx, companyId, p.id)
  // Con el pedido cerrado y el pago ahora verificado, la comisión CPA ya cobrada sube al porcentaje (append-only).
  let comision: string | null = null
  if (p.status === 'COMPLETED' && nivel === 'PAYMENT_VERIFIED') {
    const a = await ajustarComisionPorVerificacionEnTx(tx, companyId, p.id, { verificationRef: ref, fuente: v.source }, undefined, ahora)
    comision = a.resultado
  }
  await auditarPedido(tx, contextoDeAuditoria(ctx), companyId, 'ORDER_PAYMENT_VERIFIED', p.id, {
    code: p.code,
    por: ctx.actor,
    fuente: v.source,
    referenciaExterna: ref,
    metodo: v.method,
    monto: decimalATexto(monto),
    nivel,
    comision,
  })
  return { pedidoId: p.id, nivel, repetido: false, comision }
}

// ── Comisión de Merchant Billing ─────────────────────────────────────────────

/**
 * Lo que un pedido con ofertas le paga a Membego: la suma de las cuotas de sus ofertas y, si el carrito llevaba algo más
 * (otros productos, o más unidades del mismo a precio normal), esa parte como base de la comisión de siempre. El cupón de
 * «Obtener oferta» es una sola unidad: paga su cuota y nada más, aunque la empresa le haya ajustado el monto.
 */
function cuotaDeLasOfertas(p: Pick<PedidoCompleto, 'lines' | 'commissionableBase' | 'attribution'>, reclamos: readonly ReclamoLiquidado[]): CuotaDeOferta | undefined {
  if (reclamos.length === 0) return undefined
  // La comisión cuelga de la oferta de la atribución del pedido (la base lo exige).
  const principal = reclamos.find((r) => r.dealId === p.attribution?.promotionId) ?? reclamos[0]
  const amount = reclamos.reduce((t, r) => t.plus(r.fee), new Prisma.Decimal(0))
  const porVariante = new Map(reclamos.map((r) => [r.varianteId, r]))
  if (p.lines.every((l) => l.quantity === 1 && porVariante.has(l.catalogVariantId))) return { dealId: principal.dealId, amount }
  const enOferta = p.lines.reduce((t, l) => {
    const r = porVariante.get(l.catalogVariantId)
    return r ? t.plus(l.unitPrice).minus(r.savings) : t
  }, new Prisma.Decimal(0))
  return { dealId: principal.dealId, amount, baseDelResto: Prisma.Decimal.max(0, p.commissionableBase.minus(enOferta)) }
}

/**
 * Cobra la comisión del pedido recién completado, en la MISMA transacción: un pedido
 * completado de una empresa tiene su comisión o el cierre no ocurre. Merchant Billing
 * decide si el pedido comisiona (los de Supply, no) y cuánto; aquí solo se le pasa lo
 * que necesita. Devuelve el monto cobrado (texto) o null.
 */
async function cobrarComisionDelPedido(
  tx: Tx,
  companyId: string,
  p: Pick<PedidoCompleto, 'id' | 'code' | 'origin' | 'sourceType' | 'commissionableBase' | 'currency' | 'attribution'>,
  nivel: MembegoVerificationLevel,
  ahora: Date,
  cuotaDeOferta?: CuotaDeOferta
): Promise<string | null> {
  try {
    const r = await registrarComisionDePedidoEnTx(
      tx,
      companyId,
      { id: p.id, code: p.code, origin: p.origin, sourceType: p.sourceType, attributionChannel: p.attribution?.channel ?? null, commissionableBase: p.commissionableBase, verificationLevel: nivel, currency: p.currency },
      undefined,
      ahora,
      cuotaDeOferta
    )
    return r.resultado === 'CREADA' || r.resultado === 'YA_EXISTE' ? r.amount : null
  } catch (e) {
    // La persona que escanea no puede arreglar la cuenta de Membego de la empresa: se le dice qué pasó y a quién avisar. El pedido sigue LISTO (la transacción se deshace).
    if (e instanceof FacturacionError && e.codigo === 'MONEDA_DISTINTA') {
      fallo('MONEDA_DISTINTA', `No se puede cerrar el pedido ${p.code}: está en ${p.currency} y la cuenta Membego de la empresa cobra en otra moneda. Avisa a Membego.`)
    }
    throw e
  }
}

// ── Completar por QR ─────────────────────────────────────────────────────────

/** Vende lo apartado de una línea; si la reserva ya no sirve, vende de lo disponible. */
async function venderLinea(
  tx: Tx,
  companyId: string,
  pedido: { id: string; locationId: string },
  linea: { id: string; catalogVariantId: string; quantity: number; inventoryReservationId: string | null },
  ahora: Date,
  ctx: ContextoPedido
): Promise<void> {
  if (!linea.inventoryReservationId) return
  const referencia = { tipo: REF_PEDIDO, id: pedido.id }
  try {
    await consumirReservaEnTx(tx, companyId, linea.inventoryReservationId, { referencia, ahora }, contextoDeInventario(ctx))
    return
  } catch (err) {
    // La reserva venció o se liberó: el stock pudo haberse vendido a otra
    // persona. Se intenta vender de lo disponible; si no alcanza, falla el cierre.
    if (!(err instanceof InventarioError) || (err.codigo !== 'RESERVA_VENCIDA' && err.codigo !== 'RESERVA_LIBERADA')) throw err
  }
  try {
    await venderEnTx(
      tx,
      companyId,
      { varianteId: linea.catalogVariantId, sucursalId: pedido.locationId, cantidad: linea.quantity, referencia, idempotencyKey: `pedido:${pedido.id}:${linea.id}:venta`, ahora },
      contextoDeInventario(ctx)
    )
  } catch (err) {
    if (err instanceof InventarioError && err.codigo === 'STOCK_INSUFICIENTE') {
      fallo('STOCK_YA_NO_ALCANZA', 'La reserva de este pedido venció y ya no hay existencias suficientes. Repón el stock o cancela el pedido.')
    }
    throw err
  }
}

/** INV-5d · Vende lo apartado por los kits del pedido (sus componentes); un pedido sin kits no hace nada. */
async function venderKits(tx: Tx, companyId: string, pedido: { id: string; locationId: string }, ahora: Date, ctx: ContextoPedido): Promise<void> {
  await consumirKitsDeReferenciaEnTx(tx, companyId, { referencia: { tipo: REF_PEDIDO, id: pedido.id }, sucursalId: pedido.locationId, claveBase: `pedido:${pedido.id}`, ahora }, contextoDeInventario(ctx))
}

export interface ResultadoCierre {
  pedidoId: string
  code: string
  status: MembegoOrderStatus
  nivel: string
  repetido: boolean
}

/**
 * Cierra el pedido al escanear su QR. ATÓMICO: el candado de la fila hace que dos
 * escaneos simultáneos se serialicen; el segundo ve COMPLETED y recibe
 * `YA_COMPLETADO`. Vende el inventario apartado y fija el nivel de verificación
 * (REDEEMED, o más si el cliente ya confirmó el monto y hay un pago verificable).
 */
export async function completarPorQrEnTx(tx: Tx, companyId: string, token: string, ctx: ContextoPedido, ahora = new Date()): Promise<ResultadoCierre> {
  if (typeof token !== 'string' || token.trim() === '' || token.length > 200) fallo('QR_INVALIDO', 'El código QR no es válido.')
  const candidato = await tx.membegoOrder.findFirst({ where: { companyId, qrToken: token.trim() }, select: { id: true } })
  if (!candidato) fallo('QR_INVALIDO', 'Ese código QR no corresponde a ningún pedido de esta empresa.')

  const p = await pedidoBloqueado(tx, companyId, candidato.id)
  // Releído ya bajo candado: el token pudo cambiar (QR renovado) mientras esperaba.
  if (p.qrToken !== token.trim()) fallo('QR_INVALIDO', 'Ese código QR ya no es el vigente de este pedido. Pide uno nuevo.')
  if (p.status === 'COMPLETED' || p.status === 'REFUNDED') {
    const cuando = p.completedAt ? ` el ${formatearFechaHora(p.completedAt)}` : ''
    fallo('YA_COMPLETADO', `El pedido ${p.code} ya se canjeó${cuando}.`)
  }
  if (p.status === 'CANCELLED') fallo('PEDIDO_CANCELADO', `El pedido ${p.code} fue cancelado.`)
  exigirEstado(p, ['READY'], 'El pedido todavía no está listo para canjear')
  if (qrDePedidoVencido(p.qrExpiresAt, ahora)) fallo('QR_VENCIDO', 'Este código QR venció. El cliente puede generar uno nuevo desde su pedido.')

  const nivel = nivelDeVerificacion({ status: 'COMPLETED', total: p.total, confirmacion: p.confirmation, pago: pagoDe(p.payment) })
  await tx.membegoOrder.update({
    where: { id: p.id },
    data: { status: 'COMPLETED', completedAt: ahora, completedByUserId: ctx.actorId, verificationLevel: nivel },
  })
  // Un pedido con OFERTAS (el cupón de una, o un carrito con varias): lo reservado pasa a gastado y cada reclamo a
  // REDEEMED (la base exige que el pedido ya esté COMPLETED). Va ANTES del inventario: el orden de
  // candados es pedido → oferta → inventario → cuenta de billing (el reclamo toma la oferta antes
  // de reservar el stock), y así nunca se interbloquean.
  const reclamos = await liquidarReclamoEnTx(tx, contextoDeAuditoria(ctx), companyId, p.id, ahora)
  for (const l of p.lines) await venderLinea(tx, companyId, p, l, ahora, ctx)
  await venderKits(tx, companyId, p, ahora, ctx)
  const comision = await cobrarComisionDelPedido(tx, companyId, p, nivel, ahora, cuotaDeLasOfertas(p, reclamos))
  await auditarPedido(tx, contextoDeAuditoria(ctx), companyId, 'ORDER_COMPLETED', p.id, {
    code: p.code,
    por: ctx.actor,
    nivel,
    total: decimalATexto(p.total),
    comision,
  })
  return { pedidoId: p.id, code: p.code, status: 'COMPLETED', nivel, repetido: false }
}

// ── Cierre de un pedido que envuelve un hecho ya consumado ───────────────────

/**
 * Cierra un pedido que el SISTEMA creó para envolver algo que ya ocurrió en otro
 * sistema (una compra de Supply ya pagada). No hay QR que escanear: pasa por los
 * mismos estados (AWAITING_MERCHANT → READY → COMPLETED) en una sola transacción,
 * con un QR que nunca se muestra y que se borra al cerrar.
 *
 * La evidencia sale de lo que el otro sistema ya verificó: el cliente aceptó el
 * precio al comprar (`confirmadoPorCliente`) y, si la plata la verificó una
 * persona de Membego, el pago (`pago`). El nivel se deriva como siempre.
 *
 * Solo el sistema, y solo para pedidos que no son del marketplace: un pedido que
 * un cliente hizo desde la vitrina se cierra únicamente con su QR.
 */
export async function cerrarPedidoExternoEnTx(
  tx: Tx,
  companyId: string,
  pedidoId: string,
  e: {
    completedAt: Date
    confirmadoPorCliente: boolean
    /**
     * El pago, con la fuente que lo respalda: `MERCHANT_REPORTED` (la caja lo cobró: palabra de la empresa) o una
     * fuente externa (el otro sistema lo verificó), que exige la referencia del hecho (`verificationRef`).
     */
    pago?: { method: MembegoPaymentMethod; amount: number | string; reference: string | null; source: MembegoPaymentEvidenceSource; verificationRef?: string | null } | null
  },
  ctx: ContextoPedido
): Promise<ResultadoCierre> {
  if (ctx.actor !== 'SISTEMA') fallo('SOLO_SISTEMA', 'Un pedido solo se cierra sin QR cuando lo hace el sistema.')
  const p = await pedidoBloqueado(tx, companyId, pedidoId)
  if (p.origin === 'MARKETPLACE') fallo('SOLO_CON_QR', 'Un pedido hecho desde la vitrina se cierra únicamente con su QR.')
  if (p.status === 'COMPLETED') return { pedidoId: p.id, code: p.code, status: p.status, nivel: p.verificationLevel, repetido: true }
  exigirEstado(p, ['AWAITING_MERCHANT'], 'Solo se cierra un pedido que espera a la empresa')

  const ahora = e.completedAt
  // El QR existe solo para pasar por LISTO (la base lo exige): nunca sale de aquí y se borra al cerrar.
  await tx.membegoOrder.update({
    where: { id: p.id },
    data: { status: 'READY', acceptedAt: ahora, readyAt: ahora, qrToken: nuevoTokenQr(), qrExpiresAt: ahora },
  })
  if (e.confirmadoPorCliente) {
    await tx.customerConfirmation.upsert({
      where: { orderId: p.id },
      create: { companyId, orderId: p.id, confirmedTotal: p.total, confirmedAt: ahora },
      update: { confirmedTotal: p.total, confirmedAt: ahora },
    })
  }
  if (e.pago) {
    const externo = e.pago.source !== 'MERCHANT_REPORTED'
    // Con fuente externa hace falta la referencia del hecho; el método NO se restringe aquí: un pago en efectivo
    // que el otro sistema comprobó deja constancia (y no verifica: la cadena de niveles lo decide).
    const ref = typeof e.pago.verificationRef === 'string' ? e.pago.verificationRef.trim() : ''
    const error = validarPago(e.pago) ?? (externo && ref === '' ? 'La verificación necesita la referencia del hecho externo.' : null)
    if (error) fallo('PAGO_INVALIDO', error)
    const datos = {
      method: e.pago.method,
      amount: new Prisma.Decimal(e.pago.amount),
      reference: e.pago.reference,
      source: e.pago.source,
      verifiedAt: externo ? ahora : null,
      verificationRef: externo ? ref : null,
      recordedAt: ahora,
    }
    await tx.paymentEvidence.upsert({ where: { orderId: p.id }, create: { companyId, orderId: p.id, ...datos }, update: datos })
  }
  const nivel = nivelDeVerificacion({
    status: 'COMPLETED',
    total: p.total,
    confirmacion: e.confirmadoPorCliente ? { confirmedTotal: p.total } : null,
    pago: e.pago ? { method: e.pago.method, amount: e.pago.amount, reference: e.pago.reference, source: e.pago.source } : null,
  })
  await tx.membegoOrder.update({
    where: { id: p.id },
    data: {
      status: 'COMPLETED',
      completedAt: ahora,
      completedByUserId: ctx.actorId,
      qrToken: null,
      qrExpiresAt: null,
      verificationLevel: nivel,
      customerConfirmedAt: e.confirmadoPorCliente ? ahora : null,
      ...(e.pago ? { paymentMethod: e.pago.method } : {}),
    },
  })
  // Un pedido de caja aparta existencias al crearse: cerrarlo las vende (para el envoltorio de Supply, sin reserva, no hace nada).
  for (const l of p.lines) await venderLinea(tx, companyId, p, l, ahora, ctx)
  await venderKits(tx, companyId, p, ahora, ctx)
  const comision = await cobrarComisionDelPedido(tx, companyId, p, nivel, ahora)
  await auditarPedido(tx, contextoDeAuditoria(ctx), companyId, 'ORDER_COMPLETED', p.id, { code: p.code, por: ctx.actor, cierre: 'EXTERNO', nivel, total: decimalATexto(p.total), comision })
  return { pedidoId: p.id, code: p.code, status: 'COMPLETED', nivel, repetido: false }
}

// ── Cancelar y reembolsar ────────────────────────────────────────────────────

/**
 * Cancela un pedido y libera lo apartado. El cliente solo puede cancelar antes
 * de que la empresa lo acepte; la empresa, hasta que se cierre. Cancelar un
 * pedido ya cancelado es inofensivo.
 */
export async function cancelarPedidoEnTx(
  tx: Tx,
  companyId: string,
  pedidoId: string,
  e: { motivo: string; customerId?: string },
  ctx: ContextoPedido,
  ahora = new Date()
) {
  const p = await pedidoBloqueado(tx, companyId, pedidoId)
  exigirDelCliente(p, ctx, e.customerId)
  if (p.status === 'CANCELLED') return { pedidoId: p.id, status: p.status, repetido: true }
  const motivo = normalizarMotivoPedido(e.motivo)
  if (!motivo.ok) fallo('MOTIVO_INVALIDO', motivo.error)
  if (ctx.actor === 'CLIENTE') {
    if (!ESTADOS_CANCELABLES_POR_CLIENTE.includes(p.status)) {
      fallo('ESTADO_INVALIDO', `Ya no puedes cancelar este pedido porque la empresa lo está atendiendo (${p.code}). Comunícate con ella.`)
    }
  } else {
    exigirEstado(p, ESTADOS_CANCELABLES, 'Un pedido cerrado no se cancela; se reembolsa')
  }

  await tx.membegoOrder.update({
    where: { id: p.id },
    // El QR deja de valer con el pedido.
    data: { status: 'CANCELLED', cancelledAt: ahora, cancelReason: motivo.valor, qrToken: null, qrExpiresAt: null },
  })
  // Un pedido con OFERTAS libera sus cupos y lo reservado (EXPIRED si lo cierra el sistema por vencimiento; si lo cierra
  // porque el NEGOCIO no respondió, no es la persona quien dejó vencer nada: CANCELLED). Antes del inventario: pedido → oferta → inventario.
  await cerrarReclamoSinCanjeEnTx(tx, contextoDeAuditoria(ctx), companyId, p.id, ctx.actor === 'SISTEMA' && motivo.valor !== MOTIVO_SIN_RESPUESTA ? 'EXPIRED' : 'CANCELLED', ahora)
  for (const l of p.lines) {
    if (!l.inventoryReservationId) continue
    await liberarReservaEnTx(tx, companyId, l.inventoryReservationId, { motivo: `Pedido ${p.code} cancelado`, ahora }, contextoDeInventario(ctx))
  }
  await liberarKitsDeReferenciaEnTx(tx, companyId, { referencia: { tipo: REF_PEDIDO, id: p.id }, motivo: `Pedido ${p.code} cancelado`, ahora }, contextoDeInventario(ctx))
  await auditarPedido(tx, contextoDeAuditoria(ctx), companyId, 'ORDER_CANCELLED', p.id, { code: p.code, por: ctx.actor, motivo: motivo.valor, desde: p.status })
  return { pedidoId: p.id, status: 'CANCELLED' as const, repetido: false }
}

/**
 * Reembolsa un pedido ya completado. No mueve dinero (el pago fue externo):
 * deja constancia. Con `devolverAlInventario`, lo vendido vuelve a lo disponible.
 */
export async function reembolsarPedidoEnTx(
  tx: Tx,
  companyId: string,
  pedidoId: string,
  e: { motivo: string; devolverAlInventario?: boolean },
  ctx: ContextoPedido,
  ahora = new Date()
) {
  const p = await pedidoBloqueado(tx, companyId, pedidoId)
  if (p.status === 'REFUNDED') return { pedidoId: p.id, status: p.status, repetido: true }
  exigirEstado(p, ['COMPLETED'], 'Solo se reembolsa un pedido completado')
  const motivo = normalizarMotivoPedido(e.motivo)
  if (!motivo.ok) fallo('MOTIVO_INVALIDO', motivo.error)

  await tx.membegoOrder.update({ where: { id: p.id }, data: { status: 'REFUNDED', refundedAt: ahora, refundReason: motivo.valor } })
  // El cupón de una OFERTA devuelve lo gastado al presupuesto (pedido → oferta → inventario → cuenta).
  await revertirReclamoEnTx(tx, contextoDeAuditoria(ctx), companyId, p.id, ahora)
  if (e.devolverAlInventario) {
    for (const l of p.lines) {
      if (!l.inventoryReservationId) continue // la variante no controla inventario
      await devolverEnTx(
        tx,
        companyId,
        {
          varianteId: l.catalogVariantId,
          sucursalId: p.locationId,
          cantidad: l.quantity,
          motivo: `Reembolso del pedido ${p.code}`,
          referencia: { tipo: REF_PEDIDO, id: p.id },
          idempotencyKey: `pedido:${p.id}:${l.id}:reembolso`,
          ahora,
        },
        contextoDeInventario(ctx)
      )
    }
    await devolverKitsDeReferenciaEnTx(
      tx,
      companyId,
      { referencia: { tipo: REF_PEDIDO, id: p.id }, sucursalId: p.locationId, claveBase: `pedido:${p.id}`, motivo: `Reembolso del pedido ${p.code}`, ahora },
      contextoDeInventario(ctx)
    )
  }
  // La venta no se sostuvo: la comisión que se cobró por ella se revierte con un asiento contrario.
  const reverso = await revertirComisionDePedidoEnTx(tx, companyId, p.id, undefined, ahora)
  await auditarPedido(tx, contextoDeAuditoria(ctx), companyId, 'ORDER_REFUNDED', p.id, {
    code: p.code,
    por: ctx.actor,
    motivo: motivo.valor,
    devolvioStock: e.devolverAlInventario === true,
    comisionRevertida: reverso.resultado === 'REVERTIDA' ? reverso.amount : null,
  })
  return { pedidoId: p.id, status: 'REFUNDED' as const, repetido: false }
}

/** Identificador de reintento para quien crea pedidos desde un formulario. */
export function nuevaClaveDePedido(): string {
  return randomUUID()
}
