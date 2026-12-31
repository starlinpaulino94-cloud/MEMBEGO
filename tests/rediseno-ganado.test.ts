import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  contactoValido,
  cosaRegalada,
  cuentaElegida,
  diaDicho,
  estadoDelAmigo,
  estadoDelBeneficio,
  estadoDelRegalo,
  giroHasta,
  horaDicha,
  letraSobre,
  metaDeAmigos,
  montosDeUnToque,
  ordenDelBeneficio,
  pintaDelPremio,
  plazoDelRegalo,
  segmentosDeLaMeta,
  teQuedan,
  teQuedanDe,
} from '../src/modules/cliente/ganado-nucleo'

/** REDISEÑO · Lo que la persona ha ganado: beneficios, bonos, cupones, puntos, ruleta, regalos e invitar (fase 5, entrega 5.3). */

const leer = (ruta: string) => readFileSync(join(process.cwd(), ruta), 'utf8')
const codigo = (ruta: string) => leer(ruta).replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '')
const CLIENTE = 'src/app/(cliente)/cliente'
const PIEZAS = 'src/components/cliente/ganado'

test('un beneficio se dice con palabras de todos los días y el que se puede usar va primero', () => {
  const estados = ['CONSUMIDA', 'PENDIENTE_PAGO', 'ACTIVA', 'EXPIRADA', 'EN_VALIDACION']
  assert.deepEqual([...estados].sort((a, b) => ordenDelBeneficio(a) - ordenDelBeneficio(b)), ['ACTIVA', 'PENDIENTE_PAGO', 'EN_VALIDACION', 'CONSUMIDA', 'EXPIRADA'])
  assert.equal(ordenDelBeneficio('ACTIVA', 0), ordenDelBeneficio('CONSUMIDA'), 'activo pero sin usos no va delante')
  for (const e of [...estados, 'SOLICITADA', 'APROBADA', 'RECHAZADA', 'CANCELADA', 'ALGO_NUEVO']) assert.doesNotMatch(estadoDelBeneficio(e).texto, /_|[A-Z]{3}/, e)
  assert.deepEqual([teQuedan(0), teQuedan(1), teQuedan(3), teQuedanDe(2, 3), teQuedanDe(1, 1)], ['Sin usos', 'Te queda 1', 'Te quedan 3', 'Te quedan 2 de 3', 'Te queda 1'])
})

test('lo regalado se dice una sola vez, y su estado distingue quién tiene que hacer algo', () => {
  const de = (tipo: string, usos: number, beneficio: string) => cosaRegalada({ tipo, usos, beneficio })
  assert.equal(de('TRANSFERENCIA_USOS', 1, 'Lavado premium'), 'Lavado premium')
  assert.equal(de('TRANSFERENCIA_USOS', 2, 'Lavado premium'), '2 usos de Lavado premium')
  assert.equal(de('TRANSFERENCIA_USOS', 3, '3 lavados del plan'), '3 lavados del plan')
  assert.equal(de('REGALO_MEMBRESIA', 0, 'Membresía Oro'), 'Membresía Oro')
  assert.equal(estadoDelRegalo({ estado: 'PENDIENTE', espera: 'PAGO' }).texto, 'Falta el pago')
  assert.equal(estadoDelRegalo({ estado: 'PENDIENTE', espera: 'RESPUESTA' }).texto, 'Sin aceptar')
  assert.deepEqual([plazoDelRegalo(72), plazoDelRegalo(24), plazoDelRegalo(36), plazoDelRegalo(1)], ['3 días', '1 día', '36 horas', '1 hora'])
})

test('solo se ofrecen los montos que el negocio acepta', () => {
  assert.deepEqual(montosDeUnToque(200, 10_000), [500, 1000])
  assert.deepEqual(montosDeUnToque(600, 10_000), [1000])
  assert.deepEqual(montosDeUnToque(2000, 10_000), [])
})

test('sin cuenta solo sirve un teléfono o un correo completos', () => {
  for (const bien of ['809-555-0188', '+1 (809) 555 0188', 'rosa@correo.com']) assert.equal(contactoValido(bien), true, bien)
  for (const mal of ['Rosa', '@RJ2077', '809', 'rosa@correo', '']) assert.equal(contactoValido(mal), false, mal)
})

test('los puntos de negocios distintos no se suman: se abre una cuenta a la vez', () => {
  const cuentas = [{ id: 'a', puntos: 0 }, { id: 'b', puntos: 15 }, { id: 'c' }]
  assert.equal(cuentaElegida(cuentas, 'c')?.id, 'c')
  assert.equal(cuentaElegida(cuentas, undefined)?.id, 'b', 'la primera que tiene algo')
  assert.equal(cuentaElegida(cuentas, 'de-otra-persona')?.id, 'b')
  assert.equal(cuentaElegida([{ id: 'a', puntos: 0 }, { id: 'c' }], undefined)?.id, 'c')
  assert.equal(cuentaElegida([], 'a'), null)
  for (const ruta of [`${PIEZAS}/PuntosNuevos.tsx`, 'src/modules/cliente/ganado.ts']) assert.doesNotMatch(codigo(ruta), /\.reduce\(/, ruta)
})

test('la rueda se para en el premio que dijo el servidor, siempre girando hacia delante', () => {
  for (const n of [2, 5, 6, 8]) {
    let desde = 0
    for (let i = 0; i < n; i++) {
      const hasta = giroHasta(desde, i, n, 5)
      assert.ok(hasta >= desde + 5 * 360, `${i} de ${n}`)
      const bajoLaFlecha = (((360 - (hasta % 360)) % 360) + 360) % 360
      assert.equal(Math.floor(bajoLaFlecha / (360 / n)), i, `${i} de ${n}`)
      desde = hasta
    }
  }
  const ruleta = codigo(`${PIEZAS}/RuletaNueva.tsx`)
  assert.doesNotMatch(ruleta, /Math\.random/, 'el premio no se sortea en el teléfono')
  assert.doesNotMatch(ruleta, /tirada gratis/i, 'hoy no hay tirada gratis')
})

test('el nombre del premio se lee sobre cualquier color', () => {
  assert.match(letraSobre('#FFC828'), /oscura/)
  assert.match(letraSobre('#2B2438'), /clara/)
  assert.equal(pintaDelPremio('#123456', 0).fondo, '#123456')
  assert.deepEqual(pintaDelPremio('rojo', 0), pintaDelPremio(null, 0), 'un color mal escrito no rompe la rueda')
  assert.deepEqual(pintaDelPremio(null, 6), pintaDelPremio(null, 0))
  // Los de la demo viven en la hoja de estilos: cada uno está allí y su letra se lee encima.
  const hoja = leer('src/components/rediseno/rediseno.css')
  for (let i = 0; i < 6; i++) {
    const { fondo, letra } = pintaDelPremio(null, i)
    const valor = hoja.match(new RegExp(`${fondo.slice(4, -1)}: ([^;]+);`))?.[1]
    assert.ok(valor, fondo)
    assert.equal(letra, letraSobre(valor.startsWith('#') ? valor : '#FFC828'), fondo)
  }
})

test('invitar: cuentan los que se registran, y así se dice', () => {
  assert.deepEqual(segmentosDeLaMeta(1, 3), [true, false, false])
  assert.deepEqual(segmentosDeLaMeta(9, 3), [true, true, true])
  assert.equal(segmentosDeLaMeta(10, 50).length, 10)
  assert.equal(segmentosDeLaMeta(10, 50).filter(Boolean).length, 2)
  assert.equal(metaDeAmigos(3, 'un lavado'), 'Con 3 amigos registrados ganas un lavado')
  assert.equal(metaDeAmigos(1, null), 'Con 1 amigo registrado ganas tu premio')
  assert.deepEqual([estadoDelAmigo({ estado: 'PENDIENTE', premiado: false }).texto, estadoDelAmigo({ estado: 'COMPLETADO', premiado: true }).texto], ['Se registró', 'Ganaste'])
})

test('la agenda habla de hoy y mañana, y la hora como se dice', () => {
  assert.deepEqual(['2026-12-31', '2027-01-01', '2027-01-02'].map((d) => diaDicho(d, '2026-12-31', 'sáb., 2 ene.')), ['Hoy', 'Mañana', 'sáb, 2 ene'])
  assert.deepEqual(['00:00', '09:30', '12:00', '17:05'].map(horaDicha), ['12:00 a. m.', '9:30 a. m.', '12:00 p. m.', '5:05 p. m.'])
})

test('cada pantalla entra al diseño nuevo solo con el interruptor', () => {
  for (const ruta of [
    'mis-promociones', 'mis-promociones/[id]', 'mis-promociones/[id]/agendar', 'mis-promociones/regalo/[invitadoId]', 'celebracion',
    'regalos', 'regalos/regalar', 'regalos/enviar', 'regalos/giftcard', 'bonos', 'cupones', 'fidelizacion', 'ruleta', 'invita-y-gana',
  ]) {
    assert.match(leer(`${CLIENTE}/${ruta}/page.tsx`), /await redisenoEncendido\(user\.email\)/, ruta)
  }
})

test('nada promete lo que hoy no ocurre', () => {
  const todo = ['BonosNuevos', 'CuponesNuevos', 'AccionesDelBeneficio', 'BeneficioNuevo', 'InvitaNueva', 'RegalarNuevo', 'PuntosNuevos'].map((x) => codigo(`${PIEZAS}/${x}.tsx`)).join('\n')
  assert.doesNotMatch(todo, /se descuentan solos/i, 'el bono se usa al comprar, no se descuenta solo')
  assert.doesNotMatch(todo, /vale por \d+ minutos/i, 'el QR de un beneficio no caduca en minutos')
  assert.doesNotMatch(todo, /MB-20777|marta|Pablo Luna/i, 'ni un dato de ejemplo de la demo')
})
