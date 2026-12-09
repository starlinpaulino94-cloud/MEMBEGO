/**
 * Reglas de desbloqueo entre promociones — parte pura. Ejecutar: npm test
 *
 * Lo que se protege:
 *  1. La validación: una regla mal formada no llega a la base de datos.
 *  2. QUÉ canje dispara QUÉ regla (primero, N-ésimo, último). Si esto se
 *     equivoca, el cliente recibe el beneficio dos veces o nunca.
 *  3. Los ciclos (A→B, B→A), que casi siempre son un error de configuración.
 *  4. La frase en lenguaje llano que ve el admin.
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  cierraCiclo,
  desbloqueoVigente,
  describirRegla,
  esVencidaSinUsar,
  eventoCoincide,
  normalizarRegla,
  precioConDesbloqueo,
  programarPara,
  vencimientoDesbloqueo,
  type EntradaRegla,
} from '../src/modules/desbloqueos/reglas'

const base: EntradaRegla = {
  nombre: 'Primer lavado → segundo al 50%',
  origenPromocionId: 'A',
  destinoPromocionId: 'B',
  evento: 'PRIMER_CANJE',
  accion: 'ENTREGAR',
}

function ok(e: EntradaRegla) {
  const r = normalizarRegla(e)
  assert.equal(r.ok, true, r.ok ? '' : r.error)
  return r.ok ? r.regla : (null as never)
}
function error(e: EntradaRegla): string {
  const r = normalizarRegla(e)
  assert.equal(r.ok, false)
  return r.ok ? '' : r.error
}

test('una regla mínima válida toma los valores por defecto', () => {
  const r = ok(base)
  assert.equal(r.retrasoDias, 0)
  assert.equal(r.plazoDias, null)
  assert.equal(r.cupoMaximo, null)
  assert.equal(r.eventoN, 1)
})

test('rechaza lo mal formado', () => {
  assert.match(error({ ...base, nombre: 'ab' }), /nombre/i)
  assert.match(error({ ...base, origenPromocionId: '' }), /origen/i)
  assert.match(error({ ...base, destinoPromocionId: '' }), /desbloquea/i)
  assert.match(error({ ...base, destinoPromocionId: 'A' }), /misma/i)
  assert.match(error({ ...base, evento: 'INVENTADO' }), /dispara/i)
  assert.match(error({ ...base, accion: 'INVENTADA' }), /qué hace/i)
  assert.match(error({ ...base, retrasoDias: -1 }), /espera/i)
  assert.match(error({ ...base, retrasoDias: 4000 }), /espera/i)
  assert.match(error({ ...base, plazoDias: 0 }), /plazo/i)
  assert.match(error({ ...base, cupoMaximo: 0 }), /tope/i)
})

test('VENCE_SIN_USAR ya es un disparador válido', () => {
  assert.equal(ok({ ...base, evento: 'VENCE_SIN_USAR' }).evento, 'VENCE_SIN_USAR')
})

test('«venció sin usar» se decide por la fecha y exige cero canjes', () => {
  const ahora = new Date('2026-12-10T12:00:00.000Z')
  const pasada = new Date('2026-12-01T00:00:00.000Z')
  const futura = new Date('2026-12-20T00:00:00.000Z')
  const c = { estado: 'ACTIVA', fechaVencimiento: pasada, usosIncluidos: 3, usosRestantes: 3 }
  // La compra que nadie volvió a tocar sigue ACTIVA con la fecha pasada: cuenta.
  assert.equal(esVencidaSinUsar(c, ahora), true)
  assert.equal(esVencidaSinUsar({ ...c, estado: 'EXPIRADA' }, ahora), true)
  // Usó aunque sea una vez: ya no es «sin usar».
  assert.equal(esVencidaSinUsar({ ...c, usosRestantes: 2 }, ahora), false)
  // Todavía vigente, o sin fecha de vencimiento: no venció.
  assert.equal(esVencidaSinUsar({ ...c, fechaVencimiento: futura }, ahora), false)
  assert.equal(esVencidaSinUsar({ ...c, fechaVencimiento: null }, ahora), false)
  // Otros estados no cuentan (consumida, cancelada, en pago…).
  assert.equal(esVencidaSinUsar({ ...c, estado: 'CONSUMIDA' }, ahora), false)
  assert.equal(esVencidaSinUsar({ ...c, estado: 'CANCELADA' }, ahora), false)
})

test('HABILITAR conserva el precio especial; ENTREGAR lo descarta', () => {
  const h = ok({ ...base, accion: 'HABILITAR', precioEspecial: 150.456, plazoDias: 7 })
  assert.equal(h.precioEspecial, 150.46)
  assert.equal(h.plazoDias, 7)
  assert.equal(ok({ ...base, accion: 'HABILITAR' }).precioEspecial, null)
  assert.match(error({ ...base, accion: 'HABILITAR', precioEspecial: -1 }), /precio/i)
})

test('un desbloqueo habilitado vence por fecha; sin fecha no vence', () => {
  const ahora = new Date('2026-12-10T12:00:00.000Z')
  assert.equal(desbloqueoVigente(null, ahora), true)
  assert.equal(desbloqueoVigente(new Date('2026-12-10T12:00:01.000Z'), ahora), true)
  assert.equal(desbloqueoVigente(new Date('2026-12-10T12:00:00.000Z'), ahora), false)
  assert.equal(desbloqueoVigente(new Date('2026-12-01T00:00:00.000Z'), ahora), false)
})

test('quien desbloqueó paga el precio especial, y si no hay, el normal', () => {
  assert.equal(precioConDesbloqueo(300, 150), 150)
  assert.equal(precioConDesbloqueo(300, null), 300)
  assert.equal(precioConDesbloqueo(300, 0), 0) // gratis es un precio especial válido
  assert.equal(precioConDesbloqueo(null, null), 0)
})

test('N_CANJES exige un umbral de 2 o más; en los demás eventos se ignora', () => {
  assert.match(error({ ...base, evento: 'N_CANJES', eventoN: 1 }), /canjes/i)
  assert.equal(ok({ ...base, evento: 'N_CANJES', eventoN: 3 }).eventoN, 3)
  assert.equal(ok({ ...base, evento: 'PRIMER_CANJE', eventoN: 7 }).eventoN, 1)
})

test('el precio especial no aplica a ENTREGAR', () => {
  assert.equal(ok({ ...base, precioEspecial: 50 }).precioEspecial, null)
})

test('quién dispara qué: primer canje, N-ésimo y agotar usos', () => {
  const primero = { evento: 'PRIMER_CANJE', eventoN: 1 }
  const tercero = { evento: 'N_CANJES', eventoN: 3 }
  const ultimo = { evento: 'AGOTA_USOS', eventoN: 1 }

  // Promoción de 3 usos: tras cada canje.
  const tras1 = { usados: 1, restantes: 2 }
  const tras2 = { usados: 2, restantes: 1 }
  const tras3 = { usados: 3, restantes: 0 }

  assert.equal(eventoCoincide(primero, tras1), true)
  assert.equal(eventoCoincide(primero, tras2), false)
  assert.equal(eventoCoincide(tercero, tras2), false)
  assert.equal(eventoCoincide(tercero, tras3), true)
  assert.equal(eventoCoincide(ultimo, tras2), false)
  assert.equal(eventoCoincide(ultimo, tras3), true)

  // Promoción de un solo uso: el primero Y el último canje son el mismo.
  const unico = { usados: 1, restantes: 0 }
  assert.equal(eventoCoincide(primero, unico), true)
  assert.equal(eventoCoincide(ultimo, unico), true)

  // ADQUIERE no lo decide el canje.
  assert.equal(eventoCoincide({ evento: 'ADQUIERE', eventoN: 1 }, unico), false)
})

test('programar y vencer con días', () => {
  const t = new Date('2026-12-01T10:00:00.000Z')
  assert.equal(programarPara(t, 0).getTime(), t.getTime())
  assert.equal(programarPara(t, 2).toISOString(), '2026-12-03T10:00:00.000Z')
  assert.equal(vencimientoDesbloqueo(t, null), null)
  assert.equal(vencimientoDesbloqueo(t, 15)?.toISOString(), '2026-12-16T10:00:00.000Z')
})

test('detecta los ciclos, directos e indirectos', () => {
  const existentes = [
    { origen: 'A', destino: 'B' },
    { origen: 'B', destino: 'C' },
  ]
  assert.equal(cierraCiclo(existentes, { origen: 'B', destino: 'A' }), true)
  assert.equal(cierraCiclo(existentes, { origen: 'C', destino: 'A' }), true)
  // Una rama nueva o una continuación no cierran nada.
  assert.equal(cierraCiclo(existentes, { origen: 'A', destino: 'C' }), false)
  assert.equal(cierraCiclo(existentes, { origen: 'C', destino: 'D' }), false)
  assert.equal(cierraCiclo([], { origen: 'A', destino: 'B' }), false)
})

test('la frase resume la regla en lenguaje llano', () => {
  const f = describirRegla({
    origenTitulo: 'Primer lavado a RD$100',
    destinoTitulo: 'Segundo lavado al 50%',
    evento: 'PRIMER_CANJE',
    eventoN: 1,
    accion: 'ENTREGAR',
    retrasoDias: 0,
    plazoDias: 15,
  })
  assert.match(f, /canjea por primera vez «Primer lavado a RD\$100»/)
  assert.match(f, /de inmediato/)
  assert.match(f, /«Segundo lavado al 50%»/)
  assert.match(f, /15 días para usarla/)

  const g = describirRegla({
    origenTitulo: 'X',
    destinoTitulo: 'Y',
    evento: 'N_CANJES',
    eventoN: 5,
    accion: 'ENTREGAR',
    retrasoDias: 1,
    plazoDias: null,
  })
  assert.match(g, /canjea 5 veces/)
  assert.match(g, /1 día después/)
  assert.doesNotMatch(g, /para usarla/)
})

test('la frase de HABILITAR habla de adquirir y menciona el precio especial', () => {
  const f = describirRegla({
    origenTitulo: 'Primer lavado',
    destinoTitulo: 'Segundo lavado',
    evento: 'PRIMER_CANJE',
    eventoN: 1,
    accion: 'HABILITAR',
    retrasoDias: 0,
    plazoDias: 15,
    precioEspecial: 250,
  })
  assert.match(f, /le habilita para que pueda adquirir «Segundo lavado» a RD\$250/)
  assert.match(f, /15 días para adquirirla/)
})
