import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  COBRO_WEB_EN_VUELO_MS,
  MENSAJE_EN_VERIFICACION,
  cobroWebQuedoEnDuda,
  situacionDeIntentoPrevio,
} from '../src/modules/pagos/cobroWebPolitica'

/**
 * COBRO WEB · cuándo un cobro «queda en duda» (reglas puras) y que la pantalla
 * de pago no ofrece pagar mientras dura.
 *
 * El recorrido completo —corte, bloqueo del segundo cobro, conciliación, entrega
 * única, panel— está fijado contra PostgreSQL en
 * `tests/postgres/pagos-cobro-web-en-duda.db.test.ts`.
 */

const base = { aprobada: false, requiereActivacion: false, codigo: '', httpStatus: 200, crudo: {} }

test('sin respuesta, 5xx o una respuesta que no dice nada: el cobro queda en duda', () => {
  // La llamada no volvió.
  assert.equal(cobroWebQuedoEnDuda({ ...base, httpStatus: 0, crudo: { _http: 0 } }), true)
  assert.equal(cobroWebQuedoEnDuda({ ...base, httpStatus: null }), true)
  assert.equal(cobroWebQuedoEnDuda({ ...base, httpStatus: undefined }), true)
  // El servidor de la pasarela falló a medias.
  assert.equal(cobroWebQuedoEnDuda({ ...base, httpStatus: 500 }), true)
  assert.equal(cobroWebQuedoEnDuda({ ...base, httpStatus: 504, codigo: '51' }), true, 'con un 5xx ni el código es de fiar')
  // Un 200 sin código ni errores: nadie dijo que no.
  assert.equal(cobroWebQuedoEnDuda({ ...base, crudo: { Response: {}, Errors: [] } }), true)
  // «Este pago ya se procesó».
  assert.equal(cobroWebQuedoEnDuda({ ...base, codigo: '94' }), true)
  // Pendiente / preautorizada: el dinero puede terminar saliendo.
  assert.equal(cobroWebQuedoEnDuda({ ...base, crudo: { Response: { Transaction: { TransactionStatusId: 2 } }, Errors: [] } }), true)
  assert.equal(cobroWebQuedoEnDuda({ ...base, codigo: '00', crudo: { Response: { Transaction: { TransactionStatusId: 3 } } } }), true)
  // Un tiempo agotado o un conflicto tampoco prueban que se descartó.
  assert.equal(cobroWebQuedoEnDuda({ ...base, httpStatus: 408 }), true)
  assert.equal(cobroWebQuedoEnDuda({ ...base, httpStatus: 409 }), true)
})

test('lo que la pasarela o el banco contestaron con claridad NO es duda: el cliente no queda bloqueado', () => {
  assert.equal(cobroWebQuedoEnDuda({ ...base, aprobada: true, codigo: '00' }), false)
  // El banco rechazó con su código.
  assert.equal(cobroWebQuedoEnDuda({ ...base, codigo: '51' }), false)
  assert.equal(cobroWebQuedoEnDuda({ ...base, codigo: '05', crudo: { Response: { Transaction: { TransactionStatusId: 4 } } } }), false)
  // Transacción rechazada aunque no traiga código.
  assert.equal(cobroWebQuedoEnDuda({ ...base, crudo: { Response: { Transaction: { TransactionStatusId: 4 } }, Errors: [] } }), false)
  // CardNET explicó el fallo (token inválido, petición mal formada).
  assert.equal(cobroWebQuedoEnDuda({ ...base, httpStatus: 400, crudo: { Errors: [{ ErrorCode: 'CS001', Message: 'INVALID_TOKEN' }] } }), false)
  assert.equal(cobroWebQuedoEnDuda({ ...base, crudo: { Response: {}, Errors: [{ ErrorCode: 'X1', Message: 'algo' }] } }), false)
  // La pasarela rechazó la petición sin procesarla.
  for (const status of [400, 401, 403, 404, 422]) {
    assert.equal(cobroWebQuedoEnDuda({ ...base, httpStatus: status }), false, `HTTP ${status}`)
  }
  // La tarjeta necesita activarse (CS012): respuesta explícita, sin cobro. Sigue yendo a la pantalla de activación.
  assert.equal(cobroWebQuedoEnDuda({ ...base, requiereActivacion: true, httpStatus: 400 }), false)
  assert.equal(cobroWebQuedoEnDuda({ ...base, requiereActivacion: true, httpStatus: 500 }), false)
})

test('un intento abierto reciente es un cobro en curso; uno viejo es tan dudoso como uno marcado', () => {
  const ahora = new Date('2026-12-21T12:00:00Z')
  const hace = (ms: number) => new Date(ahora.getTime() - ms)
  assert.equal(situacionDeIntentoPrevio({ estado: 'CREADO', createdAt: hace(5_000) }, ahora), 'en_vuelo')
  assert.equal(situacionDeIntentoPrevio({ estado: 'CREADO', createdAt: hace(COBRO_WEB_EN_VUELO_MS - 1) }, ahora), 'en_vuelo')
  assert.equal(situacionDeIntentoPrevio({ estado: 'CREADO', createdAt: hace(COBRO_WEB_EN_VUELO_MS) }, ahora), 'en_duda')
  // Marcado en duda: aunque sea de hace un segundo, ya no está viajando.
  assert.equal(situacionDeIntentoPrevio({ estado: 'ERROR', createdAt: hace(1_000) }, ahora), 'en_duda')
})

test('el mensaje al cliente dice que se está confirmando y NO invita a pagar de nuevo', () => {
  assert.match(MENSAJE_EN_VERIFICACION, /confirmando tu pago/i)
  assert.match(MENSAJE_EN_VERIFICACION, /No pagues de nuevo/)
  assert.doesNotMatch(MENSAJE_EN_VERIFICACION, /intenta(lo)? de nuevo|reintenta/i)
})

test('el cobro web pasa por la puerta ANTES de calcular el monto y de crear el intento', () => {
  const src = readFileSync('src/modules/pagos/cardnetToken.ts', 'utf8')
  const cuerpo = src.slice(src.indexOf('export async function cobrarObjetivoConToken('))
  const puerta = cuerpo.indexOf('revisarCobroWebPrevio(')
  const monto = cuerpo.indexOf('montoDeObjetivo(')
  const intento = cuerpo.indexOf('crearIntento(')
  const cobro = cuerpo.indexOf('cobrarConToken(')
  assert.ok(puerta > 0 && puerta < monto && monto < intento && intento < cobro, 'puerta → monto → intento → cobro')
  // El final «sin respuesta» ya no se confirma como rechazo.
  assert.doesNotMatch(
    cuerpo.slice(cobro, cuerpo.indexOf('const res = await confirmarIntento(')),
    /confirmarIntento\(/,
    'entre el cobro y su confirmación no puede haber un «rechazado» puesto a ciegas'
  )
  assert.match(cuerpo, /cardnetUniqueId: purchaseUniqueId/, 'el intento guarda el UniqueID antes de cobrar')
})

test('la app y la tarjeta guardada pasan por la misma puerta antes de crear la sesión de cobro', () => {
  const src = readFileSync('src/modules/pagos/cardnetClienteInicio.ts', 'utf8')
  const puerta = src.indexOf('revisarCobroWebPrevio(')
  assert.ok(puerta > 0)
  assert.ok(puerta < src.indexOf('tx.cardnetCaptureSession.create('), 'antes de crear cualquier sesión')
})

test('la pantalla de pago en verificación no ofrece ninguna forma de pagar', () => {
  const comp = readFileSync('src/components/membresia/PagoTokenCardnet.tsx', 'utf8')
  // Los tres caminos que reciben la respuesta del servidor entienden el estado.
  assert.equal(comp.match(/data\.estado === 'en_verificacion'/g)?.length, 4, 'cobrar, confirmar, activar y la comprobación al abrir')
  // La tarjeta de verificación sale ANTES que el render normal (el que tiene el botón de pagar).
  const salida = comp.indexOf('if (enVerificacion) {')
  const normal = comp.indexOf('const ocupado =')
  assert.ok(salida > 0 && salida < normal, 'la verificación es una salida temprana')
  const tarjeta = comp.slice(salida, normal)
  assert.match(tarjeta, /Estamos confirmando tu pago/)
  assert.match(tarjeta, /Comprobar ahora/)
  assert.doesNotMatch(tarjeta, /abrirCaptura|PagoCardnetGuardada|Reintentar pago|Pagar \{montoTexto\}/, 'ni botón de pagar, ni tarjeta guardada, ni reintentar')
  // «Comprobar ahora» pregunta; no cobra.
  assert.match(comp, /\/api\/pagos\/cardnet-token\/verificacion\?/)
  const ruta = readFileSync('src/app/api/pagos/cardnet-token/verificacion/route.ts', 'utf8')
  assert.doesNotMatch(ruta, /cobrarObjetivoConToken|cobrarPendienteConPerfil|cobrarConToken/, 'la ruta de verificación nunca cobra')
  assert.match(ruta, /export async function GET/)
})

test('el cron de entregas concilia los cobros web en duda antes de su barrido', () => {
  const cron = readFileSync('src/app/api/cron/entregas-pago/route.ts', 'utf8')
  const conciliar = cron.indexOf('await conciliarCobrosWebEnDuda(')
  const barrido = cron.indexOf('await barridoEntregasDePago(')
  assert.ok(conciliar > 0 && conciliar < barrido)
})
