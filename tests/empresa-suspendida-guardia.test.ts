/**
 * Suspender una empresa (tarjeta 5.3) solo vale si CADA puerta de venta pregunta. Esta lista fija las que hay: quien
 * añada otra forma de comprar, reservar o cobrar la suma aquí.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const src = (ruta: string) => readFileSync(join(process.cwd(), 'src', ruta), 'utf8')

const PUERTAS: Record<string, string[]> = {
  'modules/membresia/cliente-service.ts': ['solicitarMembresiaCliente', 'solicitarCambioPlanCliente'],
  'modules/membresia/compra-directa-actions.ts': ['obtenerPlan'],
  'modules/promociones/compraService.ts': ['adquirirPromocion'],
  'modules/regalos/actions.ts': ['regalarPromocion', 'regalarMembresia'],
  'modules/regalos/giftcard-actions.ts': ['comprarGiftCard'],
  'app/api/v1/cliente/regalos/regalar/route.ts': ['POST'],
  'modules/excursiones/reservas/cliente-actions.ts': ['reservarExcursion', 'reservarCarritoAction'],
  'modules/citas/actions.ts': ['reservarCita'],
  'app/api/v1/cliente/citas/route.ts': ['POST'],
  'modules/ofertas/actions.ts': ['reclamarOferta'],
  'modules/gamificacion/ruletaActions.ts': ['girarRuleta'],
  'app/api/v1/cliente/ruleta/route.ts': ['POST'],
  'modules/registro/actions.ts': ['registrarCliente'],
  'modules/cliente/afiliacion.ts': ['asegurarClienteEnEmpresa'],
  'modules/pagos/cardnetToken.ts': ['puedeCobrarToken'],
  'modules/pagos/cardnetClienteCaptura.ts': ['chargeWithProfile'],
  'modules/supply-v2/commerce/checkout.ts': ['abrirOrdenClienteEnTx'],
  'modules/supply-v2/loyalty/memberships.ts': ['contratarMembresiaEnTx'],
  'modules/supply-v2/loyalty/rewards.ts': ['reclamarRecompensaEnTx'],
  'modules/plataforma/api.ts': ['autorizarEmpresa'],
}

/** El cuerpo de la función: desde su declaración hasta el siguiente nivel cero. */
function cuerpo(codigo: string, nombre: string): string {
  const inicio = codigo.search(new RegExp(`^(export )?(async )?function ${nombre}\\b`, 'm'))
  assert.ok(inicio >= 0, `no encuentro ${nombre}`)
  const resto = codigo.slice(inicio + 1)
  const fin = resto.search(/^(export |async function |function |const |\/\*\*)/m)
  return codigo.slice(inicio, fin < 0 ? undefined : inicio + 1 + fin)
}

test('cada puerta de venta pregunta si la empresa está suspendida', () => {
  for (const [ruta, funciones] of Object.entries(PUERTAS)) {
    const codigo = src(ruta)
    for (const f of funciones) {
      assert.match(cuerpo(codigo, f), /empresaSuspendida\(|suspendida\(ctx/, `${ruta} · ${f}`)
    }
  }
})

test('el personal se frena en la puerta común, no pantalla por pantalla', () => {
  assert.match(src('lib/auth/index.ts'), /personalSuspendido\(user\)\) \? null : user/)
  assert.match(src('lib/auth/api-guard.ts'), /personalSuspendido\(sessionUser\)\) \? null : sessionUser/)
})
