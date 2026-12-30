/**
 * EL CUSTOMERID GUARDADO LLEVA ETIQUETA DE CUENTA — Y CARDNET NO LA CONOCE.
 *
 * `Cliente.cardnetCustomerId` se guarda como `<huella>:<id>` para descartarlo
 * al cambiar de juego de llaves (ver `obtenerCustomerId`). Las rutas que lo
 * leían para CONSULTAR a CardNET lo mandaban tal cual: el proveedor recibía
 * `GET /Customer/<huella>%3A<id>`, no encontraba nada, y el cliente veía
 * «No se pudo verificar la cuenta de la tarjeta» al guardar su tarjeta, o
 * nunca veía el aviso de que su tarjeta esperaba el código de activación.
 *
 * Las pruebas que existían usaban ids sin etiqueta, así que no lo veían.
 * Estas usan el valor exactamente como queda en la base.
 */
import assert from 'node:assert/strict'
import { after, beforeEach, test } from 'node:test'
import { registerHooks } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { marcarCustomerIdConCuenta } from '../src/lib/payments/cardnet-tokens-core'

const serverOnly = pathToFileURL(path.resolve('tests/support/server-only-stub.mjs')).href
const doble = pathToFileURL(path.resolve('tests/support/cardnet-web-tarjeta-stub.mjs')).href
const doblados = new Set([
  '@/lib/auth',
  '@/lib/rate-limit',
  '@/lib/tenant',
  '@/lib/prisma-errors',
  '@/lib/payments/cardnet-tokens',
  '@/modules/pagos/cardnetTokenGuardado',
  '@/modules/pagos/cardnetToken',
])

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'server-only') return { url: serverOnly, shortCircuit: true }
    if (doblados.has(specifier)) return { url: doble, shortCircuit: true }
    return nextResolve(specifier, context)
  },
})

const PUBLICA = 'qa-publica-tarjeta-guardada'
const PRIVADA = 'qa-privada-tarjeta-guardada'
const ID_EN_CARDNET = '112027'

type Escenario = {
  usuario: unknown
  cliente: { email: string; cardnetCustomerId: string | null }
  customerIdEnCardnet: string
  perfiles: unknown[]
  consultas: string[]
  guardadas: Array<Record<string, unknown>>
  guardadasEnBd?: Array<{ paymentProfileId: string | null }>
  activaciones?: Array<Record<string, unknown>>
  onActivar?: (input: Record<string, unknown>) => unknown
  errores: unknown[]
}

const previas = {
  publica: process.env.CARDNET_TOKENS_PUBLIC_KEY,
  privada: process.env.CARDNET_TOKENS_PRIVATE_KEY,
}

function escenario(cardnetCustomerId: string | null): Escenario {
  const s: Escenario = {
    usuario: {
      supabaseId: 'qa-supabase',
      email: 'qa@example.test',
      metadata: { role: 'CLIENTE', clienteId: 'qa-cliente', companyId: 'qa-empresa' },
    },
    cliente: { email: 'qa@example.test', cardnetCustomerId },
    customerIdEnCardnet: ID_EN_CARDNET,
    perfiles: [
      {
        paymentProfileId: '9001',
        token: 'token-perfil-qa',
        habilitado: true,
        marca: 'VISA',
        ultimos4: '4242',
        vencMes: 12,
        vencAnio: new Date().getFullYear() + 2,
      },
    ],
    consultas: [],
    guardadas: [],
    errores: [],
  }
  ;(globalThis as unknown as { __cardnetWebTarjeta: Escenario }).__cardnetWebTarjeta = s
  return s
}

beforeEach(() => {
  process.env.CARDNET_TOKENS_PUBLIC_KEY = PUBLICA
  process.env.CARDNET_TOKENS_PRIVATE_KEY = PRIVADA
})

after(() => {
  if (previas.publica === undefined) delete process.env.CARDNET_TOKENS_PUBLIC_KEY
  else process.env.CARDNET_TOKENS_PUBLIC_KEY = previas.publica
  if (previas.privada === undefined) delete process.env.CARDNET_TOKENS_PRIVATE_KEY
  else process.env.CARDNET_TOKENS_PRIVATE_KEY = previas.privada
})

function pedirGuardar(): Request {
  return new Request('http://localhost/api/pagos/cardnet-token/guardar', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ paymentProfileId: '9001', consentimiento: true }),
  })
}

test('guardar tarjeta: el CustomerId etiquetado se consulta y se guarda SIN la etiqueta', async () => {
  const s = escenario(marcarCustomerIdConCuenta(ID_EN_CARDNET, PUBLICA, PRIVADA))
  const { POST } = await import('../src/app/api/pagos/cardnet-token/guardar/route')

  const respuesta = await POST(pedirGuardar() as never)
  const cuerpo = (await respuesta.json()) as { ok: boolean; error?: string }

  assert.deepEqual(s.consultas, [ID_EN_CARDNET], 'a CardNET va el id pelado, nunca `<huella>:<id>`')
  assert.equal(respuesta.status, 200, cuerpo.error ?? 'guardar no respondió 200')
  assert.equal(cuerpo.ok, true)
  assert.equal(s.guardadas.length, 1)
  // La tarjeta guardada lleva el id pelado: con él cobran las renovaciones y
  // contra él compara la app al pagar con tarjeta guardada.
  assert.equal(s.guardadas[0]?.customerId, ID_EN_CARDNET)
})

test('guardar tarjeta: un CustomerId de OTRA cuenta de CardNET no se usa', async () => {
  const s = escenario(marcarCustomerIdConCuenta(ID_EN_CARDNET, 'otra-publica', 'otra-privada'))
  const { POST } = await import('../src/app/api/pagos/cardnet-token/guardar/route')

  const respuesta = await POST(pedirGuardar() as never)

  assert.equal(respuesta.status, 404)
  assert.deepEqual(s.consultas, [], 'ni siquiera se consulta al proveedor')
  assert.equal(s.guardadas.length, 0)
})

test('guardar tarjeta: un CustomerId anterior a la etiqueta sigue sirviendo', async () => {
  // Clientes que guardaron su Customer antes de que existiera la etiqueta y no
  // han vuelto a abrir la ventana de captura: su valor sigue pelado en la base.
  const s = escenario(ID_EN_CARDNET)
  const { POST } = await import('../src/app/api/pagos/cardnet-token/guardar/route')

  const respuesta = await POST(pedirGuardar() as never)

  assert.equal(respuesta.status, 200)
  assert.deepEqual(s.consultas, [ID_EN_CARDNET])
  assert.equal(s.guardadas[0]?.customerId, ID_EN_CARDNET)
})

test('aviso de tarjeta pendiente: encuentra el perfil aunque el CustomerId esté etiquetado', async () => {
  const s = escenario(marcarCustomerIdConCuenta(ID_EN_CARDNET, PUBLICA, PRIVADA))
  s.perfiles = [
    { paymentProfileId: '9002', token: 'token-pendiente', habilitado: false, marca: 'MASTERCARD', ultimos4: '5100' },
  ]
  const { GET } = await import('../src/app/api/pagos/cardnet-token/pendiente/route')

  const respuesta = await GET(new Request('http://localhost/api/pagos/cardnet-token/pendiente') as never)
  const cuerpo = (await respuesta.json()) as { pendiente: boolean; ultimos4?: string | null }

  assert.deepEqual(s.consultas, [ID_EN_CARDNET])
  assert.equal(cuerpo.pendiente, true)
  assert.equal(cuerpo.ultimos4, '5100')
})

test('guardar tarjeta por token: encuentra y guarda sin recibir paymentProfileId', async () => {
  const s = escenario(marcarCustomerIdConCuenta(ID_EN_CARDNET, PUBLICA, PRIVADA))
  const { POST } = await import('../src/app/api/pagos/cardnet-token/guardar/route')

  const respuesta = await POST(
    new Request('http://localhost/api/pagos/cardnet-token/guardar', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token: 'token-perfil-qa', consentimiento: true }),
    }) as never
  )
  const cuerpo = (await respuesta.json()) as { ok: boolean }

  assert.equal(respuesta.status, 200)
  assert.equal(cuerpo.ok, true)
  assert.equal(s.guardadas.length, 1)
  assert.equal(s.guardadas[0]?.paymentProfileId, '9001')
  assert.equal(s.guardadas[0]?.customerId, ID_EN_CARDNET)
})

test('guardar tarjeta por conteoAntes: guarda el perfil nuevo sin duplicar ya guardadas', async () => {
  const s = escenario(marcarCustomerIdConCuenta(ID_EN_CARDNET, PUBLICA, PRIVADA))
  const anio = new Date().getFullYear() + 2
  s.perfiles = [
    { paymentProfileId: '9001', token: 'token-viejo', habilitado: true, marca: 'VISA', ultimos4: '4242', vencMes: 12, vencAnio: anio },
    { paymentProfileId: '9002', token: 'token-nuevo', habilitado: true, marca: 'MASTERCARD', ultimos4: '5557', vencMes: 3, vencAnio: anio },
  ]
  s.guardadasEnBd = [{ paymentProfileId: '9001' }]
  const { POST } = await import('../src/app/api/pagos/cardnet-token/guardar/route')

  const respuesta = await POST(
    new Request('http://localhost/api/pagos/cardnet-token/guardar', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ conteoAntes: 1, consentimiento: true }),
    }) as never
  )
  const cuerpo = (await respuesta.json()) as { ok: boolean }

  assert.equal(respuesta.status, 200)
  assert.equal(cuerpo.ok, true)
  assert.equal(s.guardadas.length, 1)
  assert.equal(s.guardadas[0]?.paymentProfileId, '9002')
})

test('guardar tarjeta deshabilitada: devuelve 409 pendiente_activacion con marca y ultimos4', async () => {
  const s = escenario(marcarCustomerIdConCuenta(ID_EN_CARDNET, PUBLICA, PRIVADA))
  s.perfiles = [
    { paymentProfileId: '9003', token: 'token-pendiente', habilitado: false, marca: 'MASTERCARD', ultimos4: '5100', vencMes: 5, vencAnio: new Date().getFullYear() + 2 },
  ]
  const { POST } = await import('../src/app/api/pagos/cardnet-token/guardar/route')

  const respuesta = await POST(
    new Request('http://localhost/api/pagos/cardnet-token/guardar', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ paymentProfileId: '9003', consentimiento: true }),
    }) as never
  )
  const cuerpo = (await respuesta.json()) as { ok: boolean; estado?: string; marca?: string; ultimos4?: string }

  assert.equal(respuesta.status, 409)
  assert.equal(cuerpo.ok, false)
  assert.equal(cuerpo.estado, 'pendiente_activacion')
  assert.equal(cuerpo.marca, 'MASTERCARD')
  assert.equal(cuerpo.ultimos4, '5100')
  assert.equal(s.guardadas.length, 0)
})

test('guardar tarjeta con codigoActivacion: activa el perfil pendiente y lo guarda', async () => {
  const s = escenario(marcarCustomerIdConCuenta(ID_EN_CARDNET, PUBLICA, PRIVADA))
  s.perfiles = [
    { paymentProfileId: '9004', token: 'token-por-activar', habilitado: false, marca: 'VISA', ultimos4: '1111', vencMes: 8, vencAnio: new Date().getFullYear() + 2 },
  ]
  const { POST } = await import('../src/app/api/pagos/cardnet-token/guardar/route')

  const respuesta = await POST(
    new Request('http://localhost/api/pagos/cardnet-token/guardar', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ codigoActivacion: 'Cardnet:z2r78v', consentimiento: true }),
    }) as never
  )
  const cuerpo = (await respuesta.json()) as { ok: boolean }

  assert.equal(respuesta.status, 200)
  assert.equal(cuerpo.ok, true)
  assert.equal(s.activaciones?.length, 1)
  assert.equal(s.activaciones?.[0]?.codigo, 'Z2R78V')
  assert.equal(s.guardadas.length, 1)
  assert.equal(s.guardadas[0]?.paymentProfileId, '9004')
})
