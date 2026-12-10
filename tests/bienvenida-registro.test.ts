import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  decidirCelebracion,
  entregarUnaVez,
  type BeneficioDelRegistro,
  type PuertoEntrega,
  type Reclamo,
} from '../src/modules/bienvenida-registro/nucleo'

/**
 * «El beneficio por registrarse se entrega solo la primera vez.» Estas pruebas
 * usan una «base» en memoria con la misma garantía que el UNIQUE de la tabla:
 * reclamar es atómico, el segundo que llega ve que ya existe.
 */

const LAVADO: BeneficioDelRegistro = { compraId: 'c1', promocionId: 'p1', titulo: 'Lavado gratis' }

function baseEnMemoria(opts: { sinTabla?: boolean; falla?: boolean } = {}) {
  const fichas = new Map<string, BeneficioDelRegistro | null>()
  let entregas = 0
  const puerto = (clienteId: string): PuertoEntrega => ({
    async reclamar(): Promise<Reclamo> {
      if (opts.sinTabla) return 'SIN_CANDADO'
      if (fichas.has(clienteId)) return 'YA_EXISTIA'
      fichas.set(clienteId, null)
      return 'RECLAMADO'
    },
    async entregar() {
      await Promise.resolve() // cede el turno: permite probar carreras reales
      if (opts.falla) throw new Error('boom')
      entregas++
      return LAVADO
    },
    async registrar(b) {
      fichas.set(clienteId, b)
    },
    async liberar() {
      fichas.delete(clienteId)
    },
  })
  return { fichas, puerto, entregas: () => entregas }
}

test('la primera vez entrega y deja el beneficio anotado para celebrarlo', async () => {
  const db = baseEnMemoria()
  const r = await entregarUnaVez(db.puerto('cli-1'))
  assert.deepEqual(r, { estado: 'ENTREGADA', beneficio: LAVADO })
  assert.deepEqual(db.fichas.get('cli-1'), LAVADO)
})

test('un segundo alta o reintento de la misma ficha no vuelve a entregar', async () => {
  const db = baseEnMemoria()
  await entregarUnaVez(db.puerto('cli-1'))
  const otra = await entregarUnaVez(db.puerto('cli-1'))
  assert.equal(otra.estado, 'YA_ENTREGADA')
  assert.equal(db.entregas(), 1)
})

test('dos altas SIMULTÁNEAS de la misma ficha entregan una sola vez', async () => {
  const db = baseEnMemoria()
  const [a, b] = await Promise.all([
    entregarUnaVez(db.puerto('cli-1')),
    entregarUnaVez(db.puerto('cli-1')),
  ])
  assert.deepEqual([a.estado, b.estado].sort(), ['ENTREGADA', 'YA_ENTREGADA'])
  assert.equal(db.entregas(), 1)
})

test('cada ficha (persona en otra empresa) tiene su propia primera vez', async () => {
  const db = baseEnMemoria()
  await entregarUnaVez(db.puerto('cli-empresa-A'))
  const enB = await entregarUnaVez(db.puerto('cli-empresa-B'))
  assert.equal(enB.estado, 'ENTREGADA')
  assert.equal(db.entregas(), 2)
})

test('si la entrega falla se suelta el candado y un reintento legítimo entrega', async () => {
  const falla = baseEnMemoria({ falla: true })
  assert.equal((await entregarUnaVez(falla.puerto('cli-1'))).estado, 'ERROR')
  assert.equal(falla.fichas.has('cli-1'), false)

  const ok: PuertoEntrega = { ...falla.puerto('cli-1'), entregar: async () => LAVADO }
  assert.equal((await entregarUnaVez(ok)).estado, 'ENTREGADA')
})

test('sin campaña activa el candado se queda: no se regala retroactivamente', async () => {
  const db = baseEnMemoria()
  const sinNada: PuertoEntrega = { ...db.puerto('cli-1'), entregar: async () => null }
  assert.equal((await entregarUnaVez(sinNada)).estado, 'SIN_BENEFICIO')
  // Meses después el negocio crea una campaña: la ficha ya no es «primera vez».
  assert.equal((await entregarUnaVez(db.puerto('cli-1'))).estado, 'YA_ENTREGADA')
})

test('sin la tabla (migración pendiente) se entrega como antes, sin candado', async () => {
  const db = baseEnMemoria({ sinTabla: true })
  const r = await entregarUnaVez(db.puerto('cli-1'))
  assert.equal(r.estado, 'ENTREGADA')
  assert.equal(db.fichas.size, 0)
})

test('celebración: solo si hay beneficio con título y aún no se vio', () => {
  const fila = { id: 'b1', compraId: 'c1', titulo: ' Lavado gratis ', vistaEn: null }
  assert.deepEqual(decidirCelebracion(fila), {
    mostrar: true,
    titulo: 'Lavado gratis',
    compraId: 'c1',
    href: '/cliente/mis-promociones/c1',
  })
  assert.equal(decidirCelebracion({ ...fila, vistaEn: new Date() }).mostrar, false)
  assert.equal(decidirCelebracion({ ...fila, titulo: '  ' }).mostrar, false)
  assert.equal(decidirCelebracion({ ...fila, titulo: null }).mostrar, false)
  assert.equal(decidirCelebracion(null).mostrar, false)
})

test('celebración sin compra con QR lleva a la wallet', () => {
  const d = decidirCelebracion({ id: 'b1', compraId: null, titulo: '10% de descuento', vistaEn: null })
  assert.equal(d.mostrar && d.href, '/cliente/mis-promociones')
})

test('celebración con vehículo pendiente: el botón pasa por registrar el vehículo y luego al beneficio', () => {
  const fila = { id: 'b1', compraId: 'c1', titulo: 'Lavado gratis', vistaEn: null }
  const d = decidirCelebracion(fila, { companyId: 'emp 1' })
  assert.equal(d.mostrar, true)
  if (!d.mostrar) return
  assert.equal(d.registrarVehiculo, true)
  assert.equal(
    d.href,
    '/cliente/vehiculos/nuevo?empresa=emp%201&next=%2Fcliente%2Fmis-promociones%2Fc1'
  )
  // Sin vehículo pendiente el destino es el de siempre y no trae la marca.
  const normal = decidirCelebracion(fila, null)
  assert.equal(normal.mostrar && normal.href, '/cliente/mis-promociones/c1')
  assert.equal(normal.mostrar && 'registrarVehiculo' in normal, false)
})
