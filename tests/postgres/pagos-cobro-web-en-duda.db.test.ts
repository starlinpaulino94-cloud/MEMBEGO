/**
 * COBRO WEB CON TARJETA · un cobro que se queda SIN RESPUESTA de la pasarela, fijado contra PostgreSQL real.
 *
 * El defecto que cierra: el cobro web guardaba como «rechazado» cualquier final que no fuera una aprobación, también el
 * de «CardNET no contestó», y la pantalla invitaba a intentar de nuevo. Si el banco sí había cobrado, el cliente pagaba dos
 * veces. Cada prueba falla si ese camino vuelve:
 *
 *   1 · el corte deja el cobro EN DUDA (no rechazado), con la referencia con la que CardNET lo puede encontrar;
 *   2 · mientras siga en duda no se vuelve a cobrar ese producto — ni se crea otro intento;
 *   3 · cuando CardNET confirma que se cobró, el producto se entrega UNA sola vez, sin recobrar;
 *   4 · cuando CardNET confirma que se rechazó, el cobro se cierra y el cliente puede pagar (un solo cargo real);
 *   5 · un rechazo de verdad sigue siendo un rechazo: no bloquea al cliente;
 *   6 · un proceso que murió esperando a la pasarela bloquea igual que un cobro marcado en duda;
 *   7 · un cobro ya aprobado y sin entregar tampoco deja cobrar otra vez;
 *   8 · el caso sale en la Conciliación, y «No se cobró» exige nota y deja su asiento en la bitácora.
 *
 * La pasarela se simula con `fetch`, como en el resto de las pruebas de pagos.
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { prisma } from '../../src/lib/prisma'
import { cobrarObjetivoConToken, estadoDeCobroWebPrevio } from '../../src/modules/pagos/cardnetToken'
import { conciliarCobrosWebEnDuda } from '../../src/modules/pagos/cobroWebDudoso'
import { consultarCobroEnDuda, liberarCobroEnDuda } from '../../src/modules/observabilidad/conciliacion-cobro-en-duda'
import { conciliar } from '../../src/modules/observabilidad/conciliacion'
import { marcarCustomerIdConCuenta, referenciaCobro } from '../../src/lib/payments/cardnet-tokens-core'

const sufijo = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
const PRECIO = 800
const MIN = 60_000
const CLAVE = 'prueba-prueba-prueba'

// ── La pasarela simulada ────────────────────────────────────────────────────

type Cobro = 'aprobar' | 'rechazar' | 'sin-respuesta' | 'http500' | 'http400'
const pasarela = {
  cobro: 'aprobar' as Cobro,
  consulta: { status: 200, filas: [] as unknown[] },
  cobros: [] as Record<string, unknown>[],
  consultas: [] as string[],
}
const reiniciar = () =>
  Object.assign(pasarela, { cobro: 'aprobar', consulta: { status: 200, filas: [] }, cobros: [], consultas: [] })

let fetchOriginal: typeof fetch
const anterior = {
  pub: process.env.CARDNET_TOKENS_PUBLIC_KEY,
  priv: process.env.CARDNET_TOKENS_PRIVATE_KEY,
  base: process.env.CARDNET_TOKENS_API_BASE,
}
before(() => {
  fetchOriginal = globalThis.fetch
  // Claves de PRUEBA (sintéticas). No salen a la red.
  process.env.CARDNET_TOKENS_PUBLIC_KEY = CLAVE
  process.env.CARDNET_TOKENS_PRIVATE_KEY = CLAVE
  process.env.CARDNET_TOKENS_API_BASE = 'https://cardnet.prueba.test/api'
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    const json = (estado: number, cuerpo: unknown) =>
      new Response(JSON.stringify(cuerpo), { status: estado, headers: { 'content-type': 'application/json' } })
    if ((init?.method ?? 'GET') === 'GET') {
      const { pathname } = new URL(String(url))
      if (pathname.startsWith('/api/Customer/')) {
        return json(200, { Response: { PaymentProfiles: [] }, Errors: [] })
      }
      assert.equal(pathname, '/api/Purchase', 'GET inesperado a CardNET')
      pasarela.consultas.push(String(url))
      return json(pasarela.consulta.status, { Response: { Purchases: pasarela.consulta.filas }, Errors: [] })
    }
    pasarela.cobros.push(JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>)
    if (pasarela.cobro === 'sin-respuesta') throw new TypeError('fetch failed')
    if (pasarela.cobro === 'http500') return json(500, { Message: 'Internal Server Error' })
    if (pasarela.cobro === 'http400') return json(400, { Response: null, Errors: [{ ErrorCode: 'CS001', Message: 'INVALID_TOKEN' }] })
    if (pasarela.cobro === 'rechazar') {
      return json(200, { Response: { Transaction: { TransactionStatusId: 4, ResponseCode: '51', ResponseMessage: 'DECLINED' } }, Errors: [] })
    }
    return json(200, {
      Response: { Transaction: { TransactionStatusId: 1, ResponseCode: '00', AuthorizationCode: `AUTH-${pasarela.cobros.length}` } },
      Errors: [],
    })
  }) as typeof fetch
})
after(async () => {
  globalThis.fetch = fetchOriginal
  for (const [clave, valor] of [
    ['CARDNET_TOKENS_PUBLIC_KEY', anterior.pub],
    ['CARDNET_TOKENS_PRIVATE_KEY', anterior.priv],
    ['CARDNET_TOKENS_API_BASE', anterior.base],
  ] as const) {
    if (valor === undefined) delete process.env[clave]
    else process.env[clave] = valor
  }
  await prisma.$disconnect()
})

// ── Fixtures ────────────────────────────────────────────────────────────────

async function empresa(etiqueta: string) {
  const c = await prisma.company.create({
    data: {
      name: `Cobro web ${etiqueta} ${sufijo}`,
      slug: `cobro-web-${etiqueta}-${sufijo}`,
      type: 'carwash',
      ciudad: 'Santo Domingo',
      capacidades: { overrides: { PAGO_CARDNET: true } },
    },
    select: { id: true },
  })
  const plan = await prisma.plan.create({
    data: { companyId: c.id, nombre: `Plan ${etiqueta}`, precio: PRECIO, vigenciaDias: 30, lavadosIncluidos: 4 },
    select: { id: true },
  })
  return { companyId: c.id, planId: plan.id }
}
type Empresa = Awaited<ReturnType<typeof empresa>>

let n = 0
/** Un cliente con una membresía PENDIENTE de pago, y su CustomerId guardado como lo guarda producción (con la etiqueta de cuenta). */
async function comprador(e: Empresa, nombre: string) {
  const k = n++
  const customerId = `cust-cw-${sufijo}-${k}`
  const cliente = await prisma.cliente.create({
    data: {
      companyId: e.companyId,
      supabaseId: `sb-cw-${sufijo}-${k}`,
      nombre,
      email: `cw-${sufijo}-${k}@prueba.test`,
      cardnetCustomerId: marcarCustomerIdConCuenta(customerId, CLAVE, CLAVE),
    },
    select: { id: true, supabaseId: true },
  })
  await prisma.user.create({
    data: { supabaseId: cliente.supabaseId, email: `u-cw-${sufijo}-${k}@prueba.test`, name: nombre, companyId: e.companyId },
  })
  const m = await prisma.membership.create({
    data: { companyId: e.companyId, clienteId: cliente.id, planId: e.planId, estado: 'PENDIENTE' },
    select: { id: true },
  })
  return { companyId: e.companyId, clienteId: cliente.id, membershipId: m.id, customerId }
}
type Comprador = Awaited<ReturnType<typeof comprador>>

const objetivo = (c: Comprador) => ({ companyId: c.companyId, clienteId: c.clienteId, membershipId: c.membershipId })
/** El cobro como lo hace la web tras la captura: con el token del perfil y el CustomerId ya verificado. */
const cobrar = (c: Comprador) =>
  cobrarObjetivoConToken({ objetivo: objetivo(c), trxToken: 'CT__token-sintetico', clienteIp: '127.0.0.1', customerId: c.customerId })
const intentosDe = (c: Comprador) =>
  prisma.pagoIntento.findMany({ where: { membershipId: c.membershipId }, orderBy: { createdAt: 'asc' } })
const membresiaDe = (c: Comprador) => prisma.membership.findUniqueOrThrow({ where: { id: c.membershipId } })
const resp = (i: { respuesta: unknown }) => (i.respuesta ?? {}) as Record<string, unknown>

/** La fila que la consulta de compras de CardNET devolvería para ese intento. */
function fila(i: { id: string; cardnetUniqueId: string | null; createdAt: Date }, c: Comprador, transaccion: Record<string, unknown>) {
  return {
    Order: referenciaCobro(i.id),
    UniqueID: i.cardnetUniqueId,
    CustomerId: c.customerId,
    Created: new Date(i.createdAt.getTime() + 1000).toISOString(),
    Transaction: transaccion,
  }
}
const APROBADA = { TransactionStatusId: 1, ResponseCode: '00', AuthorizationCode: 'AUTH-CONCILIADA' }
const RECHAZADA = { TransactionStatusId: 4, ResponseCode: '05', ResponseMessage: 'DECLINED' }

/** Un cobro web que se cayó sin respuesta y que la consulta inmediata tampoco encuentra. */
async function cobroEnDuda(c: Comprador, corte: Cobro = 'sin-respuesta') {
  pasarela.cobro = corte
  const r = await cobrar(c)
  assert.equal(r.estado, 'en_verificacion')
  pasarela.cobro = 'aprobar'
  const i = (await intentosDe(c)).at(-1)
  assert.ok(i)
  return i
}

// ── 1 · El corte ────────────────────────────────────────────────────────────

test('1 · un cobro web sin respuesta de la pasarela queda EN DUDA, no rechazado, y con la referencia para encontrarlo', async () => {
  reiniciar()
  const e = await empresa('corte')
  const c = await comprador(e, 'Ana Corte')

  pasarela.cobro = 'sin-respuesta'
  const r = await cobrar(c)

  assert.equal(r.estado, 'en_verificacion', 'ni «rechazado» ni «error»: no se sabe si cobró')
  assert.match('motivo' in r ? r.motivo : '', /No pagues de nuevo/)

  const [i] = await intentosDe(c)
  assert.ok(i)
  assert.equal(i.estado, 'ERROR', 'antes quedaba RECHAZADO')
  assert.equal(resp(i)._clasificacion, 'incierto')
  assert.equal(i.canal, 'WEB')
  assert.ok(i.cardnetUniqueId, 'el UniqueID se guarda ANTES de cobrar')

  assert.equal(pasarela.cobros.length, 1)
  const enviado = pasarela.cobros[0]!
  assert.equal(enviado.Order, referenciaCobro(i.id), 'la orden es la referencia del intento: por ella se busca después')
  assert.equal(enviado.UniqueID, i.cardnetUniqueId)
  assert.equal(enviado.CustomerId, c.customerId, 'la compra viaja a nombre del cliente')

  assert.equal(pasarela.consultas.length, 1, 'se le pregunta a CardNET en el momento')
  assert.match(pasarela.consultas[0]!, new RegExp(`OrderNumber=${referenciaCobro(i.id)}`))
  assert.match(pasarela.consultas[0]!, new RegExp(`CustomerId=${c.customerId}`), 'con el CustomerId pelado, no el etiquetado de la ficha')

  assert.equal((await membresiaDe(c)).estado, 'PENDIENTE', 'sin confirmación no se entrega nada')
})

test('1b · un 500 de la pasarela también deja el cobro en duda', async () => {
  reiniciar()
  const e = await empresa('quinientos')
  const c = await comprador(e, 'Beto Quinientos')
  const i = await cobroEnDuda(c, 'http500')
  assert.equal(i.estado, 'ERROR')
  assert.equal(resp(i)._clasificacion, 'incierto')
  assert.equal(resp(i)._http, 500, 'la evidencia de la respuesta se conserva')
})

// ── 2 · No se cobra dos veces ───────────────────────────────────────────────

test('2 · mientras el cobro siga en duda, un segundo intento NO cobra ni crea otro intento', async () => {
  reiniciar()
  const e = await empresa('bloqueo')
  const c = await comprador(e, 'Carla Bloqueo')
  await cobroEnDuda(c)
  assert.equal(pasarela.cobros.length, 1)

  // La pasarela ya responde bien: si se dejara cobrar, este sería el segundo cargo.
  const segundo = await cobrar(c)
  assert.equal(segundo.estado, 'en_verificacion')
  assert.equal(pasarela.cobros.length, 1, 'no salió ningún cobro nuevo')
  assert.equal((await intentosDe(c)).length, 1, 'ni se creó otro intento')

  // Sin CustomerId en la llamada (el cobro con el token suelto del iframe) se usa el de la ficha, y bloquea igual.
  const tercero = await cobrarObjetivoConToken({ objetivo: objetivo(c), trxToken: 'CT__otro-token', clienteIp: '127.0.0.1' })
  assert.equal(tercero.estado, 'en_verificacion')
  assert.equal(pasarela.cobros.length, 1)

  // El producto de OTRO cliente de la misma empresa no se ve afectado.
  const otro = await comprador(e, 'Dario Libre')
  const libre = await cobrar(otro)
  assert.equal(libre.estado, 'aprobado')
  assert.equal(pasarela.cobros.length, 2)
})

// ── 3 · CardNET confirma que SÍ se cobró ────────────────────────────────────

test('3 · cuando CardNET confirma el cobro, el producto se entrega una sola vez y no se cobra de nuevo', async () => {
  reiniciar()
  const e = await empresa('aprobado')
  const c = await comprador(e, 'Elena Aprobada')
  const i = await cobroEnDuda(c)

  pasarela.consulta = { status: 200, filas: [fila(i, c, APROBADA)] }
  // La pantalla del cliente pregunta al abrirse: esa pregunta es la que concilia.
  const estado = await estadoDeCobroWebPrevio(objetivo(c))
  assert.equal(estado.estado, 'aprobado')

  const cobrado = await prisma.pagoIntento.findUniqueOrThrow({ where: { id: i.id } })
  assert.equal(cobrado.estado, 'APROBADO')
  assert.equal(cobrado.autorizacion, 'AUTH-CONCILIADA')
  assert.equal(cobrado.fulfillmentEstado, 'COMPLETADA')
  assert.equal(resp(cobrado)._conciliado, 'automatico')
  const m = await membresiaDe(c)
  assert.equal(m.estado, 'ACTIVA', 'el cliente recibe lo que pagó')
  assert.equal(await prisma.transaction.count({ where: { pagoIntentoId: i.id } }), 1, 'con su venta en el libro')
  assert.equal(pasarela.cobros.length, 1, 'conciliar nunca cobra')

  // Volver a pasar (el cron, otra pestaña) no entrega otra vez ni duplica la venta.
  const vencimiento = m.fechaVencimiento
  const resumen = await conciliarCobrosWebEnDuda({ companyId: e.companyId })
  assert.equal(resumen.revisados, 0, 'ya no hay nada en duda')
  await estadoDeCobroWebPrevio(objetivo(c))
  assert.deepEqual((await membresiaDe(c)).fechaVencimiento, vencimiento, 'la vigencia no se extiende dos veces')
  assert.equal(await prisma.transaction.count({ where: { pagoIntentoId: i.id } }), 1)
  assert.equal(pasarela.cobros.length, 1)
})

// ── 4 · CardNET confirma que NO se cobró ────────────────────────────────────

test('4 · cuando CardNET confirma el rechazo (cron), el cobro se cierra y el cliente paga una sola vez', async () => {
  reiniciar()
  const e = await empresa('rechazado')
  const c = await comprador(e, 'Fabio Rechazado')
  const i = await cobroEnDuda(c)

  pasarela.consulta = { status: 200, filas: [fila(i, c, RECHAZADA)] }
  const resumen = await conciliarCobrosWebEnDuda({ companyId: e.companyId })
  assert.deepEqual(
    { revisados: resumen.revisados, aprobados: resumen.aprobados, rechazados: resumen.rechazados, siguenEnDuda: resumen.siguenEnDuda },
    { revisados: 1, aprobados: 0, rechazados: 1, siguenEnDuda: 0 }
  )
  const cerrado = await prisma.pagoIntento.findUniqueOrThrow({ where: { id: i.id } })
  assert.equal(cerrado.estado, 'RECHAZADO')
  assert.equal((await membresiaDe(c)).estado, 'PENDIENTE')

  // Ya puede pagar: este es el ÚNICO cargo real.
  const pago = await cobrar(c)
  assert.equal(pago.estado, 'aprobado')
  assert.equal((await membresiaDe(c)).estado, 'ACTIVA')
  assert.equal(pasarela.cobros.length, 2, 'el corte y el pago: uno solo aprobado')
  assert.equal(await prisma.pagoIntento.count({ where: { membershipId: c.membershipId, estado: 'APROBADO' } }), 1)
})

test('4b · que CardNET no encuentre la compra NO prueba que no se cobró: sigue en duda', async () => {
  reiniciar()
  const e = await empresa('sin-rastro')
  const c = await comprador(e, 'Gina Sinrastro')
  const i = await cobroEnDuda(c)

  // Ni vacía, ni con una compra de otro cliente, ni si la consulta falla.
  for (const consulta of [
    { status: 200, filas: [] },
    { status: 200, filas: [{ ...fila(i, c, APROBADA), CustomerId: 'otro-cliente' }] },
    { status: 200, filas: [fila(i, c, APROBADA), fila(i, c, APROBADA)] },
    { status: 503, filas: [] },
  ]) {
    pasarela.consulta = consulta
    const resumen = await conciliarCobrosWebEnDuda({ companyId: e.companyId })
    assert.equal(resumen.siguenEnDuda, 1)
  }
  assert.equal((await prisma.pagoIntento.findUniqueOrThrow({ where: { id: i.id } })).estado, 'ERROR')
  assert.equal((await membresiaDe(c)).estado, 'PENDIENTE')
  assert.equal((await cobrar(c)).estado, 'en_verificacion')
  assert.equal(pasarela.cobros.length, 1)
})

// ── 5 · Un rechazo de verdad no bloquea ─────────────────────────────────────

test('5 · un rechazo del banco y un error explícito de la pasarela siguen siendo rechazos: no dejan al cliente bloqueado', async () => {
  reiniciar()
  const e = await empresa('rechazo-real')
  const c = await comprador(e, 'Hugo Rechazo')

  pasarela.cobro = 'rechazar'
  const r1 = await cobrar(c)
  assert.equal(r1.estado, 'rechazado')
  pasarela.cobro = 'http400'
  const r2 = await cobrar(c)
  assert.notEqual(r2.estado, 'en_verificacion', 'CardNET explicó el fallo: no hay duda')
  assert.equal(pasarela.consultas.length, 0, 'no hay nada que conciliar')
  assert.deepEqual((await intentosDe(c)).map((i) => i.estado), ['RECHAZADO', 'RECHAZADO'])

  pasarela.cobro = 'aprobar'
  const r3 = await cobrar(c)
  assert.equal(r3.estado, 'aprobado')
  assert.equal((await membresiaDe(c)).estado, 'ACTIVA')
})

// ── 6 · El proceso que murió a medias ───────────────────────────────────────

test('6 · un intento que quedó abierto porque el proceso murió bloquea igual que uno marcado en duda', async () => {
  reiniciar()
  const e = await empresa('abierto')
  const c = await comprador(e, 'Iris Abierta')
  const colgado = async (haceMs: number, unico: string) =>
    prisma.pagoIntento.create({
      data: {
        companyId: e.companyId,
        clienteId: c.clienteId,
        membershipId: c.membershipId,
        proveedor: 'CARDNET',
        canal: 'WEB',
        estado: 'CREADO',
        monto: PRECIO,
        cardnetUniqueId: unico,
        createdAt: new Date(Date.now() - haceMs),
      },
    })

  // Recién creado: el cobro sigue viajando. No se cobra encima y todavía no se consulta.
  const reciente = await colgado(20_000, `9${Date.now()}`.slice(0, 12))
  assert.equal((await cobrar(c)).estado, 'en_verificacion')
  assert.equal(pasarela.consultas.length, 0)
  assert.equal(pasarela.cobros.length, 0)

  // Pasados unos minutos ya no puede estar en curso: se le pregunta a CardNET, y sin respuesta clara sigue bloqueando.
  await prisma.pagoIntento.update({ where: { id: reciente.id }, data: { createdAt: new Date(Date.now() - 5 * MIN) } })
  assert.equal((await cobrar(c)).estado, 'en_verificacion')
  assert.equal(pasarela.consultas.length, 1)
  assert.equal(pasarela.cobros.length, 0, 'en ningún caso se cobró')

  // Un intento web SIN UniqueID (anterior a este cambio, o del flujo 3DS) no bloquea a nadie.
  const otro = await comprador(e, 'Juan Antiguo')
  await prisma.pagoIntento.create({
    data: { companyId: e.companyId, clienteId: otro.clienteId, membershipId: otro.membershipId, proveedor: 'CARDNET', canal: 'WEB', estado: 'CREADO', monto: PRECIO, createdAt: new Date(Date.now() - 5 * MIN) },
  })
  assert.equal((await cobrar(otro)).estado, 'aprobado')
})

// ── 7 · Cobrado y sin entregar ──────────────────────────────────────────────

test('7 · un cobro ya aprobado cuyo producto no se entregó tampoco deja cobrar otra vez', async () => {
  reiniciar()
  const e = await empresa('sin-entregar')
  const c = await comprador(e, 'Karla Pagada')
  await prisma.pagoIntento.create({
    data: {
      companyId: e.companyId,
      clienteId: c.clienteId,
      membershipId: c.membershipId,
      proveedor: 'CARDNET',
      canal: 'APP',
      estado: 'APROBADO',
      monto: PRECIO,
      autorizacion: 'AUTH-PREVIA',
      activadoAt: new Date(Date.now() - 10 * MIN),
      fulfillmentEstado: 'FALLIDA',
    },
  })

  const r = await cobrar(c)
  assert.equal(r.estado, 'en_verificacion')
  assert.match('motivo' in r ? r.motivo : '', /Ya recibimos tu pago/)
  assert.equal(pasarela.cobros.length, 0, 'ya pagó: no se le cobra de nuevo')
})

// ── 8 · La Conciliación ─────────────────────────────────────────────────────

test('8 · el cobro en duda sale en la Conciliación; «Consultar» y «No se cobró» lo resuelven con rastro', async () => {
  reiniciar()
  const e = await empresa('panel')
  const admin = await prisma.user.create({
    data: { supabaseId: `sb-adm-cw-${sufijo}`, email: `adm-cw-${sufijo}@prueba.test`, name: 'Admin', companyId: e.companyId },
    select: { id: true },
  })
  const actor = { userId: admin.id, ipAddress: '127.0.0.1', userAgent: 'prueba' }
  const c = await comprador(e, 'Luis Panel')
  const i = await cobroEnDuda(c)

  const hallazgo = (await conciliar(e.companyId)).hallazgos.find((h) => h.clave === 'cobro-web-en-duda')
  assert.ok(hallazgo, 'el negocio lo ve')
  assert.equal(hallazgo.cantidad, 1)
  assert.deepEqual(hallazgo.casos.map((x) => [x.id, x.tipo, x.acciones]), [
    [i.id, 'COBRO_WEB_EN_DUDA', ['CONSULTAR_COBRO_EN_DUDA', 'LIBERAR_COBRO_EN_DUDA', 'ABRIR_FICHA']],
  ])
  assert.match(hallazgo.casos[0]!.detalle ?? '', new RegExp(referenciaCobro(i.id)), 'con la referencia para buscarlo en CardNET')

  // Consultar sin respuesta clara: no cambia nada.
  const consulta = await consultarCobroEnDuda(e.companyId, i.id, actor)
  assert.equal(consulta.ok, false)
  assert.equal((await prisma.pagoIntento.findUniqueOrThrow({ where: { id: i.id } })).estado, 'ERROR')

  // Liberar exige una nota, y un id de otra empresa no encuentra nada.
  assert.equal((await liberarCobroEnDuda(e.companyId, i.id, actor, 'ok')).ok, false)
  const ajena = await empresa('panel-ajena')
  assert.equal((await liberarCobroEnDuda(ajena.companyId, i.id, actor, 'Revisé CardNET y no hay cargo.')).ok, false)
  assert.equal((await prisma.pagoIntento.findUniqueOrThrow({ where: { id: i.id } })).estado, 'ERROR')

  const liberado = await liberarCobroEnDuda(e.companyId, i.id, actor, 'Revisé el panel de CardNET y no aparece ningún cargo.')
  assert.equal(liberado.ok, true)
  const cerrado = await prisma.pagoIntento.findUniqueOrThrow({ where: { id: i.id } })
  assert.equal(cerrado.estado, 'RECHAZADO')
  assert.equal(resp(cerrado)._conciliado, 'manual')
  const asientos = await prisma.auditLog.findMany({
    where: { companyId: e.companyId, accion: 'CONCILIACION_COBRO_EN_DUDA_LIBERADO' },
    select: { userId: true, entidadId: true, payload: true },
  })
  assert.equal(asientos.length, 1)
  assert.equal(asientos[0]!.userId, admin.id)
  assert.equal(asientos[0]!.entidadId, i.id)
  assert.equal((asientos[0]!.payload as Record<string, unknown>).nota, 'Revisé el panel de CardNET y no aparece ningún cargo.')

  // Repetirlo no asienta dos veces, y el caso ya no está en la lista.
  assert.equal((await liberarCobroEnDuda(e.companyId, i.id, actor, 'Revisé el panel de CardNET otra vez.')).ok, true)
  assert.equal(await prisma.auditLog.count({ where: { companyId: e.companyId, accion: 'CONCILIACION_COBRO_EN_DUDA_LIBERADO' } }), 1)
  assert.equal((await conciliar(e.companyId)).hallazgos.find((h) => h.clave === 'cobro-web-en-duda'), undefined)

  // Y el cliente ya puede pagar.
  assert.equal((await cobrar(c)).estado, 'aprobado')
  assert.equal((await membresiaDe(c)).estado, 'ACTIVA')
})

test('8b · «Consultar a CardNET» desde el panel entrega cuando la pasarela confirma el cobro', async () => {
  reiniciar()
  const e = await empresa('panel-consulta')
  const c = await comprador(e, 'Marta Consulta')
  const i = await cobroEnDuda(c)

  pasarela.consulta = { status: 200, filas: [fila(i, c, APROBADA)] }
  const r = await consultarCobroEnDuda(e.companyId, i.id, { userId: null })
  assert.equal(r.ok, true)
  assert.equal((await membresiaDe(c)).estado, 'ACTIVA')
  assert.equal(pasarela.cobros.length, 1)
  // Ya resuelto: liberarlo no hace nada (no puede convertir un cobro aprobado en «no cobrado»).
  await liberarCobroEnDuda(e.companyId, i.id, { userId: null }, 'Intento de liberar un cobro ya confirmado.')
  assert.equal((await prisma.pagoIntento.findUniqueOrThrow({ where: { id: i.id } })).estado, 'APROBADO')
})
