import assert from 'node:assert/strict'
import { test } from 'node:test'
import { registerHooks } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import type { SessionUser } from '../src/types'

const support = pathToFileURL(path.resolve('tests/support/cardnet-service-stub.mjs')).href
const serverOnly = pathToFileURL(path.resolve('tests/support/server-only-stub.mjs')).href
const serviceDependencies = new Set([
  'next/cache', '@/lib/tenant', '@/lib/auth', '@/lib/server-utils', '@/lib/rate-limit',
  '@/modules/storage/comprobantes', '@/modules/notificaciones/service', '@/lib/payments',
  '@/modules/pagos/activacionCompra', '@/modules/promociones/compra', '@/modules/cliente/afiliacion',
  '@/modules/pagos/cardnetClienteSesionStore', '@/modules/elegibilidad',
])

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'server-only') return { url: serverOnly, shortCircuit: true }
    if (specifier === '@/modules/empresas/suspension') return { url: pathToFileURL(path.resolve('tests/support/suspension-stub.mjs')).href, shortCircuit: true }
    if (serviceDependencies.has(specifier)) return { url: support, shortCircuit: true }
    return nextResolve(specifier, context)
  },
})

test('duplicate promotion acquisition returns the existing purchase id', async () => {
  const purchase = { id: 'existing-purchase', estado: 'PENDIENTE_PAGO' }
  const client = { id: 'qa-client', supabaseId: 'qa-user', companyId: 'qa-company', email: 'qa@example.test' }
  const promotion = {
    id: 'promo-1', companyId: 'qa-company', visibilidad: 'publica', precio: 1250,
    limitePorCliente: null, usosPorCompra: 1,
  }
  Reflect.set(globalThis, '__cardnetServiceScenario', {
    tx: {
      cliente: { findUnique: async () => client },
      promocion: { findUnique: async () => promotion },
      productoCompra: { findFirst: async () => purchase },
    },
  })
  const user: SessionUser = {
    supabaseId: 'qa-user', email: 'qa@example.test',
    metadata: { role: 'CLIENTE', dbUserId: 'qa-db-user', clienteId: 'qa-client', companyId: 'qa-company' },
  }

  const { adquirirPromocion } = await import('../src/modules/promociones/compraService')
  const result = await adquirirPromocion(user, 'promo-1')

  assert.deepEqual(result, {
    error: 'Ya tienes una compra de esta promoción en proceso.',
    compraId: 'existing-purchase',
  })
})

test('promotion action preserves the existing purchase id from the service', async () => {
  const purchase = { id: 'existing-purchase', estado: 'PENDIENTE_PAGO' }
  const client = { id: 'qa-client', supabaseId: 'qa-user', companyId: 'qa-company', email: 'qa@example.test' }
  const promotion = {
    id: 'promo-1', companyId: 'qa-company', visibilidad: 'publica', precio: 1250,
    limitePorCliente: null, usosPorCompra: 1,
  }
  const user: SessionUser = {
    supabaseId: 'qa-user', email: 'qa@example.test',
    metadata: { role: 'CLIENTE', dbUserId: 'qa-db-user', clienteId: 'qa-client', companyId: 'qa-company' },
  }
  Reflect.set(globalThis, '__cardnetServiceScenario', {
    authUser: user,
    tx: {
      cliente: { findUnique: async () => client },
      promocion: { findUnique: async () => promotion },
      productoCompra: { findFirst: async () => purchase },
    },
  })
  const form = new FormData()
  form.set('promocionId', 'promo-1')

  const { solicitarCompraPromocion } = await import('../src/modules/promociones/compraActions')
  const result = await solicitarCompraPromocion({}, form)

  assert.deepEqual(result, {
    error: 'Ya tienes una compra de esta promoción en proceso.',
    compraId: 'existing-purchase',
  })
})

test('mobile promotion BFF keeps duplicate errors on the safe error-only contract', async () => {
  const client = { id: 'qa-client', supabaseId: 'qa-user', companyId: 'qa-company', email: 'qa@example.test' }
  const promotion = {
    id: 'promo-1', companyId: 'qa-company', visibilidad: 'publica', precio: 1250,
    limitePorCliente: null, usosPorCompra: 1,
  }
  const user: SessionUser = {
    supabaseId: 'qa-user', email: 'qa@example.test',
    metadata: { role: 'CLIENTE', dbUserId: 'qa-db-user', clienteId: 'qa-client', companyId: 'qa-company' },
  }
  Reflect.set(globalThis, '__cardnetServiceScenario', {
    tx: {
      cliente: { findUnique: async () => client },
      promocion: { findUnique: async () => promotion },
      productoCompra: {
        findFirst: async () => ({ id: 'existing-purchase', estado: 'PENDIENTE_PAGO' }),
      },
    },
  })

  const { comprarPromocionCardnet } = await import('../src/modules/pagos/cardnetClientePromocion')
  const result = await comprarPromocionCardnet(user, 'promo-1')

  assert.deepEqual(result, {
    status: 409,
    body: { ok: false, error: 'Ya tienes una compra de esta promoción en proceso.' },
  })
})

const clienteVehiculo = { id: 'qa-client', supabaseId: 'qa-user', companyId: 'qa-company', email: 'qa@example.test' }
const promoVehiculo = {
  id: 'promo-1', companyId: 'qa-company', visibilidad: 'publica', precio: 0,
  limitePorCliente: null, usosPorCompra: 1,
}
const usuarioVehiculo: SessionUser = {
  supabaseId: 'qa-user', email: 'qa@example.test',
  metadata: { role: 'CLIENTE', dbUserId: 'qa-db-user', clienteId: 'qa-client', companyId: 'qa-company' },
}
const faltaVehiculo = {
  canProceed: false, missingRequirements: ['VEHICLE_REQUIRED'],
  nextAction: 'START_VEHICLE_ONBOARDING', requiereVehiculo: true,
}

test('negocio de vehículos: sin vehículo registrado no se puede adquirir la promoción', async () => {
  Reflect.set(globalThis, '__cardnetServiceScenario', {
    requisitosPromocion: faltaVehiculo,
    fichaEnEmpresaId: 'qa-client',
    tx: {
      cliente: { findUnique: async () => clienteVehiculo },
      promocion: { findUnique: async () => promoVehiculo },
      // Sin compra viva: se le pide el vehículo.
      productoCompra: { findFirst: async () => null },
    },
  })
  const { adquirirPromocion } = await import('../src/modules/promociones/compraService')
  const result = await adquirirPromocion(usuarioVehiculo, 'promo-1')
  assert.deepEqual(result, {
    error: 'Para adquirir esta promoción primero registra tu vehículo con su placa y categoría.',
    requiereVehiculo: true,
    empresaId: 'qa-company',
  })
})

test('negocio de vehículos: si ya tiene la promoción viva se le muestra, no se le pide el vehículo', async () => {
  Reflect.set(globalThis, '__cardnetServiceScenario', {
    requisitosPromocion: faltaVehiculo,
    fichaEnEmpresaId: 'qa-client',
    tx: {
      cliente: { findUnique: async () => clienteVehiculo },
      promocion: { findUnique: async () => promoVehiculo },
      productoCompra: { findFirst: async () => ({ id: 'regalo-1', estado: 'ACTIVA' }) },
    },
  })
  const { adquirirPromocion } = await import('../src/modules/promociones/compraService')
  const result = await adquirirPromocion(usuarioVehiculo, 'promo-1')
  assert.deepEqual(result, { error: 'Ya tienes esta promoción activa.', compraId: 'regalo-1' })
})

test('mobile promotion BFF avisa que falta el vehículo y de qué negocio', async () => {
  Reflect.set(globalThis, '__cardnetServiceScenario', {
    requisitosPromocion: faltaVehiculo,
    fichaEnEmpresaId: null,
    tx: {
      cliente: { findUnique: async () => clienteVehiculo },
      promocion: { findUnique: async () => promoVehiculo },
      productoCompra: { findFirst: async () => null },
    },
  })
  const { comprarPromocionCardnet } = await import('../src/modules/pagos/cardnetClientePromocion')
  const result = await comprarPromocionCardnet(usuarioVehiculo, 'promo-1')
  assert.equal(result.status, 409)
  assert.equal(result.body.ok, false)
  assert.equal(result.body.requiresVehicle, true)
  assert.equal(result.body.companyId, 'qa-company')
})
