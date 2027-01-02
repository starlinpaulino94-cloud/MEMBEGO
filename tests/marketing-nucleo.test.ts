/** «Marketing» en el panel nuevo (fase 6, entrega 4): las reglas puras y las guardias que no deben perderse. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as m from '../src/modules/admin/marketing/nucleo'
import { rutaPublicacion, tienePrefijoDeEmpresa } from '../src/lib/storage-rutas'

const leer = (ruta: string) => readFileSync(new URL(`../${ruta}`, import.meta.url), 'utf8')

test('una tasa sin de qué sacarla es una raya, no cero', () => {
  assert.equal(m.tasa(11, 23), '48 %')
  assert.equal(m.tasa(0, 5), '0 %')
  assert.equal(m.tasa(0, 0), '—')
})

test('la meta y las reglas se dicen en una frase, en singular y en plural', () => {
  assert.equal(m.metaDeInvitacion(3, 'Lavado gratis'), 'Meta de 3 amigos, gana lavado gratis')
  assert.equal(m.metaDeInvitacion(1, '  '), 'Meta de 1 amigo')
  const r = { trigger: 'REGISTRO', valorCondicion: 1, beneficiario: 'REFERIDO', recompensaTipo: 'PUNTOS', recompensaValor: 50 }
  assert.match(m.reglaDicha(r), /: 50 puntos para el invitado$/)
  assert.equal(m.reglaDicha({ ...r, trigger: 'N_REFERIDOS', valorCondicion: 3, beneficiario: 'AMBOS', recompensaTipo: 'DESCUENTO_PORCENTAJE', recompensaValor: 20 }), 'Trae 3 referidos: 20 % de descuento para ambos')
  assert.match(m.reglaDicha({ ...r, recompensaTipo: 'BENEFICIO', recompensaPromocion: 'Lavado premium' }), /: Lavado premium para/)
  assert.equal(m.premioPorCantidadDicho({ valorCondicion: 5, tipoRecompensa: 'LAVADOS_GRATIS', valorRecompensa: 1 }), 'Cada 5 referidos: 1 uso gratis')
})

test('los treinta días salen seguidos, con sus ceros, y terminan hoy con la hora del país', () => {
  // Las 2 de la mañana del 1 de enero en UTC todavía son el 31 de diciembre aquí.
  const dias = m.treintaDias([{ dia: '30-dic', registros: 4 }], new Date('2027-01-01T02:00:00Z'))
  assert.equal(dias.length, 30)
  assert.equal(dias[29]!.texto, '31 dic')
  assert.deepEqual(dias.filter((d) => d.n).map((d) => [d.texto, d.n]), [['30 dic', 4]])
  assert.equal(dias.filter((d) => d.pie).length, 6)
})

test('la ruleta dice cuánto sale cada premio entre los que están encendidos', () => {
  assert.equal(m.cuantoSale(7, true, 100), 'Sale 7 de cada 100 veces')
  assert.equal(m.cuantoSale(1, true, 3), 'Sale 33 de cada 100 veces')
  assert.equal(m.cuantoSale(1, true, 500), 'Sale menos de 1 de cada 100 veces')
  assert.equal(m.cuantoSale(9, false, 20), 'No sale: está apagado')
})

test('un regalo sin cobrar dice «Por cobrar»: es trabajo del negocio, no espera de la otra persona', () => {
  assert.equal(m.selloDeRegalo('PENDIENTE', 'PAGO').texto, 'Por cobrar')
  assert.equal(m.selloDeRegalo('PENDIENTE', 'RESPUESTA').texto, 'Pendiente')
  assert.equal(m.selloDeRegalo('ACEPTADO', 'PAGO').texto, 'Aceptado')
  assert.equal(m.queSeRegalo({ tipo: 'TRANSFERENCIA_USOS', usos: 1, beneficio: 'Oro' }), 'Transfirió 1 uso de Oro')
})

test('campañas: qué agrupan, por dónde salen y qué se les puede hacer', () => {
  assert.equal(m.loQueAgrupa(0, 0), 'Todavía no agrupa nada')
  assert.equal(m.loQueAgrupa(3, 1), 'Agrupa 3 promociones y 1 publicación')
  assert.equal(m.canalesEnFrase(['EMAIL', 'IN_APP']), 'en la app y por correo')
  assert.equal(m.pasoPrincipal('ACTIVA'), 'pausar')
  assert.equal(m.pasoPrincipal('FINALIZADA'), null)
  for (const e of Object.keys(m.SELLO_DE_CAMPANA) as m.EstadoDeCampana[]) {
    const p = m.pasoPrincipal(e)
    assert.ok(!p || m.PASOS_DE_CAMPANA[e].includes(p), `${e}: su botón principal tiene que estar entre sus pasos`)
  }
})

test('automatizaciones: lo que se envió se cuenta, y sin nada que enviar se dice', () => {
  assert.equal(m.resultadoDeEjecutar({ cumpleanos: 0, porVencer: 0, inactivos: 0, vigilancia: 0 }), 'Todo al día: no había avisos nuevos que enviar.')
  assert.equal(m.resultadoDeEjecutar({ cumpleanos: 1, porVencer: 0, inactivos: 0, vigilancia: 0 }), 'Se envió 1 aviso: 1 de cumpleaños.')
  assert.ok(m.esDelEstado('DRAFT', 'PAUSED'))
  assert.ok(!m.esDelEstado('PUBLISHED', 'PAUSED'))
})

test('el mes empieza a medianoche del negocio', () => {
  assert.equal(m.inicioDelMes(new Date('2027-01-01T02:00:00Z'), 'America/Santo_Domingo').toISOString(), '2026-12-01T04:00:00.000Z')
  assert.equal(m.inicioDelMes(new Date('2027-01-01T04:00:00Z'), 'America/Santo_Domingo').toISOString(), '2027-01-01T04:00:00.000Z')
})

test('la foto de una publicación va en la carpeta de su empresa', () => {
  const ruta = rutaPublicacion('emp1', null, 'a.webp')
  assert.equal(ruta, 'emp1/publicaciones/nueva/a.webp')
  assert.ok(tienePrefijoDeEmpresa(ruta, 'emp1'))
  assert.throws(() => rutaPublicacion('emp1', '../otra', 'a.webp'))
})

test('una campaña de invitación solo la ve y la toca la empresa que la creó', () => {
  const acciones = leer('src/modules/invitaciones/adminActions.ts')
  for (const nombre of ['actualizarCampanaInvitacion', 'cambiarEstadoCampana', 'eliminarCampana']) {
    const desde = acciones.indexOf(`export async function ${nombre}`)
    assert.ok(desde > 0, nombre)
    const cuerpo = acciones.slice(desde, acciones.indexOf('\nexport ', desde + 10) >>> 0)
    assert.match(cuerpo, /empresaDeMiCampana\(user, id\)/, `${nombre} no comprueba la empresa`)
  }
  assert.match(leer('src/modules/invitaciones/queries.ts'), /getCampanaDashboard\(campanaId: string, companyId: string\)/)
})

test('ninguna pantalla nueva de Marketing pone tamaños de letra a mano ni usa el dinero sin la moneda del negocio', () => {
  for (const f of ['Campanas', 'CampanasQueAgrupan', 'FichaDeCampana', 'ListaDeCampanas', 'FormularioDeCampana', 'Publicaciones', 'FormularioDePublicacion', 'Notificaciones', 'Automatizaciones', 'Plantillas', 'Invitaciones', 'FormularioDeInvitacion', 'Rendimiento', 'Reglas', 'CamposDeRegla', 'PremioPorCantidad', 'Ruleta', 'PremiosDeRuleta', 'FormularioDePremio', 'CamposDePremio', 'Regalos']) {
    const src = leer(`src/components/admin/marketing/${f}.tsx`)
    assert.doesNotMatch(src, /\btext-(xs|sm|base|lg|xl|\dxl|small|h\d)\b/, f)
    assert.doesNotMatch(src, /formatMoney\(/, f)
  }
})

test('cambiar, pausar o eliminar una campaña de invitación comprueba antes que sea de la empresa', () => {
  const t = readFileSync('src/modules/invitaciones/adminActions.ts', 'utf8')
  for (const f of ['actualizarCampanaInvitacion', 'cambiarEstadoCampana', 'eliminarCampana']) {
    const desde = t.indexOf(`export async function ${f}`)
    assert.ok(desde > 0, f)
    const resto = t.slice(desde + 10)
    const fin = resto.indexOf('\nexport ')
    const cuerpo = fin < 0 ? resto : resto.slice(0, fin)
    const revisa = cuerpo.indexOf('empresaDeMiCampana(user, id)')
    assert.ok(revisa > 0 && revisa < cuerpo.search(/campanaInvitacion\.(update|delete)/), f)
  }
})
