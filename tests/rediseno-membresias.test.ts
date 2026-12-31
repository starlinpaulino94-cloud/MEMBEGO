import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { cadaCuanto, cuentaDeUsos, fechaCorta, grupoDeMembresia, notaDePago, precioDePlan, queTrae } from '../src/modules/membresia/pantalla-nueva'

/** REDISEÑO · Mi QR, membresías, planes y tarjetas (fase 5, entrega 5.2). */

const leer = (ruta: string) => readFileSync(join(process.cwd(), ruta), 'utf8')
const codigo = (ruta: string) => leer(ruta).replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '')
const CLIENTE = 'src/app/(cliente)'
const PIEZAS = 'src/components/cliente/membresias'

test('los usos se dicen como son: nunca «10 de 8», y sin límite no hay barra', () => {
  const de = (incluidos: number, restantes: number, ilimitada = false) => cuentaDeUsos({ ilimitada, incluidos, restantes, unidad: 'lavado' })
  assert.deepEqual([de(4, 3).cantidad, de(4, 3).resto, de(4, 3).avance], ['3 de 4', 'lavados disponibles', 75])
  assert.deepEqual([de(8, 10).cantidad, de(8, 10).avance], ['10', 100])
  assert.equal(de(4, 1).frase, 'Te queda 1 lavado')
  assert.deepEqual([de(4, 0).agotada, de(4, 0).frase], [true, 'Sin lavados disponibles'])
  assert.equal(de(4, -2).cantidad, '0 de 4', 'un saldo negativo no se enseña')
  assert.deepEqual([de(0, 0, true).agotada, de(0, 0, true).avance], [false, null])
  assert.equal(de(0, 0).agotada, false, 'un plan que no declara usos no está agotado')
})

test('la membresía que pasó su fecha ya no se usa aunque la base todavía la diga activa', () => {
  const ahora = new Date('2026-12-31T12:00:00Z')
  const ayer = new Date('2026-12-30T12:00:00Z')
  const manana = new Date('2027-01-01T12:00:00Z')
  assert.equal(grupoDeMembresia({ estado: 'ACTIVA', vence: manana }, ahora), 'activa')
  assert.equal(grupoDeMembresia({ estado: 'ACTIVA', vence: null }, ahora), 'activa')
  assert.equal(grupoDeMembresia({ estado: 'ACTIVA', vence: ayer }, ahora), 'vencida')
  for (const estado of ['PENDIENTE', 'PENDIENTE_PAGO', 'RECHAZADA']) assert.equal(grupoDeMembresia({ estado, vence: null }, ahora), 'pendiente')
  assert.equal(grupoDeMembresia({ estado: 'CANCELADA', vence: ayer }, ahora), 'fuera')
})

test('solo quien ya mandó el comprobante lee que lo estamos revisando', () => {
  assert.equal(notaDePago('PENDIENTE_PAGO'), 'Estamos revisando tu pago')
  assert.equal(notaDePago('PENDIENTE'), 'Falta completar el pago')
  assert.equal(notaDePago('RECHAZADA'), 'Tu comprobante fue rechazado')
})

test('precio, plazo, fecha y lo que trae el plan', () => {
  assert.equal(precioDePlan(1600, null), 'RD$1,600')
  assert.equal(precioDePlan(853.33, 'DOP'), 'RD$853.33')
  assert.deepEqual([null, 30, 7, 365, 15].map((d) => cadaCuanto(d)), ['al mes', 'al mes', 'por semana', 'al año', 'por 15 días'])
  const ahora = new Date('2026-12-31T12:00:00Z')
  assert.equal(fechaCorta(new Date('2027-01-17T02:00:00Z'), ahora), '16 ene', 'en hora dominicana')
  assert.match(fechaCorta(new Date('2027-12-20T12:00:00Z'), ahora), /2027/)
  assert.deepEqual(queTrae({ beneficios: ['4 lavados al mes.', ' '], incluidos: 4, unidad: 'lavado' }), ['4 lavados al mes'], 'los usos no se dicen dos veces')
  assert.deepEqual(queTrae({ beneficios: ['Cera'], incluidos: 4, unidad: 'lavado' }), ['4 lavados', 'Cera'])
})

test('cada pantalla entra al diseño nuevo solo con el interruptor', () => {
  for (const ruta of ['cliente/qr', 'mis-membresias', 'membresia/[membresiaId]', 'cliente/planes', 'cliente/planes/[planId]']) {
    assert.match(leer(`${CLIENTE}/${ruta}/page.tsx`), /await redisenoEncendido\(user\.email\)/, ruta)
  }
})

test('el precio de la membresía sale de su vehículo, y el que se paga es el que cobra el servidor', () => {
  const detalle = codigo(`${CLIENTE}/membresia/[membresiaId]/page.tsx`)
  assert.match(detalle, /conPrecioDeSuVehiculo\(/)
  assert.match(detalle, /total: dinero\(montoAPagar\)/)
  assert.match(codigo('src/modules/membresia/mis-membresias-nuevo.ts') + codigo('src/modules/membresia/planes-nuevo.ts'), /conPrecioDeSuVehiculo|precioDelPlan|planesElegibles/)
})

test('se conserva todo lo que hacía la membresía: cambio de plan, renovación, cancelar, comprobante, placa y pago en el local', () => {
  const todo = ['AccionesDeMembresia', 'AccionesDePlan', 'PagoDelPlan'].map((f) => codigo(`${PIEZAS}/${f}.tsx`)).join('\n')
  for (const accion of ['activarRenovacionAction', 'desactivarRenovacionAction', 'cancelarMiMembresia', 'solicitarCambioPlan', 'enviarComprobante', 'avisarPagoPresencial', 'cancelarPago', 'ponerPlacaEnMembresia', 'compartirQrToken', 'continuarPagoEnSuEmpresa', 'PagoTokenCardnet'])
    assert.ok(todo.includes(accion), `${accion} se queda sin entrada`)
  // Con el comprobante enviado se puede mandar otro: hoy también.
  assert.match(leer(`${PIEZAS}/MembresiaNueva.tsx`), /pagar=otro/)
  // Pasar al negocio del plan vuelve al pago, no al detalle: en un cambio de plan son pantallas distintas.
  assert.match(codigo(`${PIEZAS}/PagoDelPlan.tsx`), /name="pagar" value=\{pagar\}/)
})

test('encender la renovación sigue siendo una autorización: el texto registrado, su enlace y una casilla sin marcar', () => {
  const src = codigo(`${PIEZAS}/AccionesDeMembresia.tsx`)
  const encender = src.slice(src.indexOf('function Encender('), src.indexOf('function Apagar('))
  assert.match(encender, /useState\(false\)/)
  assert.match(encender, /renderizarTexto\(TEXTO_VERSION_RENOVACION/)
  assert.match(encender, /textoVersion: TEXTO_VERSION_RENOVACION/)
  assert.match(encender, /RUTA_POLITICA_RENOVACION/)
  assert.match(encender, /disabled=\{!acepto/)
})

test('una tarjeta solo la toca su dueño: la persona sale de la sesión y nunca se enseña el número entero', () => {
  const acciones = codigo('src/modules/pagos/mis-tarjetas-actions.ts')
  assert.match(acciones, /getUser\(\)/)
  assert.match(acciones, /role !== 'CLIENTE'/)
  assert.ok(!/clienteId: string|supabaseId: string/.test(acciones), 'la persona no viaja desde el navegador')
  assert.equal(acciones.match(/await mia\(tarjetaId\)/g)?.length, 2, 'las dos acciones comprueban la dueña')
  const lectura = codigo('src/modules/pagos/mis-tarjetas.ts')
  assert.match(lectura, /clienteId: \{ in: fichas\.map/)
  assert.doesNotMatch(lectura, /tokenCifrado|token: true|paymentProfileId|customerId/)
})

test('lo que la demo dibuja y la app no hace no sale: no se agrega una tarjeta fuera de un pago', () => {
  const pantalla = codigo(`${PIEZAS}/TarjetasNuevas.tsx`) + codigo(`${PIEZAS}/TarjetaGuardada.tsx`)
  assert.doesNotMatch(pantalla, /Agregar tarjeta|Agregar otra/)
})
