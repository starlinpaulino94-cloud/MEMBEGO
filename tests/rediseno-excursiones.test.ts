import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  cuentaDeExcursion,
  diaDeSalida,
  diasDeSalida,
  duracionDicha,
  enFrases,
  ESTA_SEMANA,
  estadoDelBoleto,
  filtrarExcursiones,
  fraseDeSalidas,
  horaDeSalida,
  personasDichas,
  precioDeSalida,
  renglones,
  saleEstaSemana,
  salidasDelDia,
  TODAS,
  type ExcursionDeLista,
  type Salida,
} from '../src/modules/excursiones/pantalla-nueva'
import { calcularCambio, estadoTrasElCambio, type ReservaParaCambiar } from '../src/modules/excursiones/reservas/cambio-pasajeros'
import { ESTADO_RESERVA_LABEL, POLITICAS_REEMBOLSO_DEFAULT } from '../src/modules/excursiones/reservas/nucleo'

/** REDISEÑO · Excursiones, reservar, boletos y cambiar pasajeros (fase 5, entrega 5.4). */

const leer = (ruta: string) => readFileSync(join(process.cwd(), ruta), 'utf8')
const codigo = (ruta: string) => leer(ruta).replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '')
const CLIENTE = 'src/app/(cliente)/cliente'

const HOY = '2027-01-04' // lunes
const salida = (fecha: string, cupoDisponible = 20, horaSalida = '09:00', mas: Partial<Salida> = {}): Salida => ({ fecha, horaSalida, cupoDisponible, agotada: false, fechaPasada: false, ...mas })

test('la frase de cada excursión sale de sus salidas de verdad', () => {
  assert.equal(fraseDeSalidas([salida('2027-01-09', 5)], HOY), 'Quedan 5 cupos para el sábado')
  assert.equal(fraseDeSalidas([salida('2027-01-05', 1)], HOY), 'Queda 1 cupo para mañana')
  assert.equal(fraseDeSalidas([salida('2027-01-05', 3), salida('2027-01-05', 4, '13:00')], HOY), 'Quedan 7 cupos para mañana', 'suma las horas del mismo día')
  const diario = ['05', '06', '07', '08', '09', '10', '11'].map((d) => salida(`2027-01-${d}`))
  assert.equal(fraseDeSalidas(diario, HOY), 'Sale todos los días')
  assert.equal(fraseDeSalidas(diario.slice(1), HOY), 'Próxima salida el miércoles')
  assert.equal(fraseDeSalidas([salida('2027-02-20')], HOY), 'Próxima salida el 20 de febrero')
  assert.equal(fraseDeSalidas([salida('2027-01-05', 0), salida('2027-01-06', 9, '09:00', { agotada: true }), salida('2027-01-03', 9, '09:00', { fechaPasada: true })], HOY), 'Sin cupo por ahora')
})

test('«Esta semana» son las salidas con cupo de los próximos siete días', () => {
  assert.equal(saleEstaSemana([salida('2027-01-10')], HOY), true)
  assert.equal(saleEstaSemana([salida('2027-01-11')], HOY), false)
  assert.equal(saleEstaSemana([salida('2027-01-05', 0)], HOY), false)
})

test('la lista se filtra por texto sin acentos, por categoría y por esta semana', () => {
  const e = (id: string, mas: Partial<ExcursionDeLista>): ExcursionDeLista => ({ id, nombre: id, href: '', foto: null, categoria: null, frase: '', estaSemana: false, palabras: '', ...mas })
  const lista = [e('a', { nombre: 'Catamarán al atardecer', categoria: 'Mar', estaSemana: true }), e('b', { nombre: 'Buggies', categoria: 'Aventura', palabras: 'Caribe Aventura Macao' })]
  const ids = (q: string, f = TODAS) => filtrarExcursiones(lista, q, f).map((x) => x.id)
  assert.deepEqual([ids(''), ids('catamaran'), ids('MACAO'), ids('', 'Mar'), ids('', ESTA_SEMANA), ids('buggies', 'Mar')], [['a', 'b'], ['a'], ['b'], ['a'], ['a'], []])
})

test('los días y las horas que se ofrecen son solo los que tienen cupo', () => {
  const s = [salida('2027-01-06', 4, '13:00'), salida('2027-01-06', 4, '09:00'), salida('2027-01-05', 0), salida('2027-01-07')]
  assert.deepEqual(diasDeSalida(s), ['2027-01-06', '2027-01-07'])
  assert.deepEqual(salidasDelDia(s, '2027-01-06').map((x) => horaDeSalida(x.horaSalida)), ['9:00 a. m.', '1:00 p. m.'])
  assert.deepEqual([diaDeSalida(HOY, HOY), diaDeSalida('2027-01-05', HOY), diaDeSalida('2027-01-09', HOY)], ['Hoy', 'Mañana', '9 ene'])
  assert.deepEqual([horaDeSalida(null), horaDeSalida(''), horaDeSalida('07:30:00')], [null, null, '7:30 a. m.'])
})

test('el total lleva el precio de ese día y su impuesto; sin precio de niño, paga como adulto', () => {
  const normal = precioDeSalida({ precioAdulto: 1000, precioNino: null, preciosDinamicos: null }, { fecha: '2027-01-06', hora: '09:00' }, 18)
  assert.deepEqual(normal, { precioAdulto: 1000, precioNino: 1000, impuestoPct: 18 })
  assert.deepEqual(cuentaDeExcursion(normal, 2, 1), { subtotal: 3000, descuento: 0, impuestos: 540, total: 3540 })
  assert.equal(cuentaDeExcursion({ ...normal, impuestoPct: 0 }, 2, 0).total, 2000)
})

test('lo que se lee en la ficha se dice como se habla', () => {
  assert.deepEqual([150, 60, 90, 45, 121, 0, null].map(duracionDicha), ['2 horas y media', '1 hora', '1 hora y media', '45 minutos', '2 horas y 1 minuto', null, null])
  assert.deepEqual(renglones('• Equipo\n\n- Guía  \nAgua'), ['Equipo', 'Guía', 'Agua'])
  assert.equal(enFrases(['Transporte', 'Propinas.']), 'Transporte. Propinas.')
  assert.deepEqual([personasDichas(1), personasDichas(3)], ['1 persona', '3 personas'])
  for (const e of [...Object.keys(ESTADO_RESERVA_LABEL), 'ALGO_NUEVO']) assert.doesNotMatch(estadoDelBoleto(e).texto, /_|[A-Z]{3}/, e)
})

const politica = { ...POLITICAS_REEMBOLSO_DEFAULT, permitirReduccionPasajeros: true, anticipacionMinimaHoras: 24, tipoReembolso: 'COMPLETO' as const }
const reserva: ReservaParaCambiar = { adultos: 3, ninos: 1, precioAdulto: 1000, precioNino: 500, subtotal: 3500, descuento: 0, impuestos: 630, total: 4130, pagado: 0, politica, horasRestantes: 72 }

test('cambiar pasajeros: una reserva sin pagar también se puede reducir', () => {
  const c = calcularCambio(reserva, 2, 1)
  assert.ok(c.ok)
  assert.deepEqual([c.subtotal, c.impuestos, c.total, c.devuelve, c.noDevuelve], [2500, 450, 2950, 0, 0])
})

test('cambiar pasajeros: la cuenta parte de lo que se reservó, no del catálogo de hoy', () => {
  // Reservó con otro precio (700 y 350): la proporción es la misma y el monto lo fija su subtotal.
  const c = calcularCambio({ ...reserva, subtotal: 2450, impuestos: 441, total: 2891 }, 1, 1)
  assert.ok(c.ok)
  assert.deepEqual([c.subtotal, c.total], [1050, 1239])
})

test('cambiar pasajeros: devuelve lo pagado de más según la política del negocio', () => {
  const pagada = { ...reserva, pagado: 4130 }
  const completa = calcularCambio(pagada, 2, 1)
  assert.ok(completa.ok)
  assert.deepEqual([completa.devuelve, completa.comoCredito, completa.noDevuelve], [1180, false, 0])
  const credito = calcularCambio({ ...pagada, politica: { ...politica, tipoReembolso: 'CREDITO' } }, 2, 1)
  assert.ok(credito.ok && credito.comoCredito && credito.devuelve === 1180)
  const nada = calcularCambio({ ...pagada, politica: { ...politica, tipoReembolso: 'NINGUNO' } }, 2, 1)
  assert.ok(nada.ok)
  assert.deepEqual([nada.devuelve, nada.noDevuelve], [0, 1180])
})

test('cambiar pasajeros: lo que no se puede se dice', () => {
  const no = (a: number, n: number, mas: Partial<ReservaParaCambiar> = {}) => calcularCambio({ ...reserva, ...mas }, a, n).ok
  assert.deepEqual([no(4, 1), no(3, 2), no(2, 2), no(3, 1), no(0, 1), no(1.5, 0), no(-1, 0)], Array(7).fill(false))
  assert.equal(no(2, 1, { horasRestantes: 5 }), false, 'fuera de plazo')
  assert.equal(no(2, 1, { politica: { ...politica, permitirReduccionPasajeros: false } }), false)
  const c = { total: 2950, devuelve: 0 }
  assert.deepEqual([estadoTrasElCambio('CONFIRMADA', 0, c), estadoTrasElCambio('PENDIENTE', 0, c), estadoTrasElCambio('PAGADA', 4130, { total: 2950, devuelve: 1180 }), estadoTrasElCambio('PARCIALMENTE_PAGADA', 1000, c)], ['CONFIRMADA', 'PENDIENTE', 'PAGADA', 'PARCIALMENTE_PAGADA'])
})

test('nada se reserva por un total distinto del que se vio, y el diseño de siempre no cambia', () => {
  const accion = codigo('src/modules/excursiones/reservas/cliente-actions.ts')
  assert.match(accion, /const problema = await problemaDeLoVisto\(items\)\s+if \(problema\) return \{ error: problema \}/)
  assert.match(codigo('src/modules/excursiones/reservas/precio-real.ts'), /if \(i\.totalVisto === undefined\) continue/)
  assert.match(codigo('src/components/cliente/excursiones/ReservarNuevo.tsx'), /totalVisto: cuenta\?\.total/)
  assert.doesNotMatch(codigo('src/components/excursiones/ReservaExcursionForm.tsx'), /totalVisto/)
})

test('las pantallas nuevas entran solo con el interruptor, y la acción de cambiar pasajeros también', () => {
  for (const [ruta, pieza] of [
    ['excursiones/page.tsx', 'ExcursionesNuevo'],
    ['empresas/[companySlug]/excursiones/page.tsx', 'ExcursionesNuevo'],
    ['empresas/[companySlug]/excursiones/[excursionSlug]/page.tsx', 'ExcursionNueva'],
    ['mis-excursiones/page.tsx', 'BoletosNuevo'],
    ['mis-excursiones/[reservaId]/page.tsx', 'BoletoNuevo'],
  ]) {
    const c = codigo(`${CLIENTE}/${ruta}`)
    assert.ok(c.indexOf('redisenoEncendido(user.email)') > 0 && c.indexOf('redisenoEncendido(user.email)') < c.indexOf(`<${pieza}`), ruta)
  }
  const accion = codigo('src/modules/excursiones/reservas/nuevo-actions.ts')
  assert.match(accion, /!user \|\| !\(await redisenoEncendido\(user\.email\)\)/)
  assert.match(accion, /boletoParaCambiar\(user\.supabaseId/, 'la reserva se busca con la identidad de la persona')
})

test('lo que la app no tiene no se dibuja', () => {
  const piezas = ['ExcursionesNuevo', 'ExcursionNueva', 'ElegirSalida', 'BoletosNuevo', 'BoletoNuevo', 'CambiarPasajeros', 'ReservarNuevo'].map((p) => codigo(`src/components/cliente/excursiones/${p}.tsx`)).join('\n')
  assert.doesNotMatch(piezas, /Ahora, con tarjeta|Cancelar reserva|Pagas además|opiniones|Total pagado/)
})

test('una pantalla que se dibuja en el servidor no llama a una función de navegador', () => {
  const c = leer('src/components/cliente/excursiones/BoletoNuevo.tsx')
  assert.doesNotMatch(c, /^'use client'/)
  assert.doesNotMatch(c, /import \{[^}]*dinero[^}]*\} from '@\/components\/cliente\/carrito\/piezas'/, 'así el boleto no abría')
})

test('al reservar no se dice que está confirmada: nace por confirmar', () => {
  assert.match(leer('src/modules/excursiones/reservas/cliente-actions.ts'), /estado: 'PENDIENTE'/)
  assert.doesNotMatch(codigo('src/components/cliente/excursiones/ReservarNuevo.tsx'), /[Rr]eservas? confirmadas?/)
})
