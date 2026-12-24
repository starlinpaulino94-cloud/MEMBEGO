/**
 * LOS ENTRANTES DE MENSAJERÍA Y SU PROSPECTO contra PostgreSQL real: repetidos y simultáneos.
 *
 * El defecto que cierran estas pruebas: un choque de unicidad ABORTA la transacción en PostgreSQL, así que capturarlo
 * y seguir consultando dentro de ella falla con «current transaction is aborted». Solo se ve contra una base real.
 *
 *   1 · el mismo evento procesado dos veces termina en error en vez de «duplicado»;
 *   2 · dos entrantes a la vez de un contacto nuevo: uno se pierde o no llega al CRM ni a las automatizaciones.
 */
import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import { prisma } from '../../src/lib/prisma'
import { AUTOMATION_EVENTS } from '../../src/lib/automation'
import type { EventoMetaFila } from '../../src/modules/connect/meta/webhookDispatcher'
import { resolverContacto } from '../../src/modules/mensajeria/contactos'
import { registrarEntranteWhatsapp } from '../../src/modules/mensajeria/entrantes'
import { registrarEntranteMensajeria } from '../../src/modules/mensajeria/messenger'
import { registrarProspectoDesdeEntrante } from '../../src/modules/crm/prospectos'
import { conEscriturasRetenidas, exigirCumplidas } from './_helpers/choque'

const sufijo = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
let companyId: string
let conexionId: string
let numeroId: string
let paginaId: string
let n = 0
const unico = (etiqueta: string) => `${etiqueta}-${sufijo}-${n++}`

before(async () => {
  const empresa = await prisma.company.create({
    data: { name: `Mensajería ${sufijo}`, slug: `mensajeria-${sufijo}`, type: 'retail' },
    select: { id: true },
  })
  companyId = empresa.id
  const conector = await prisma.conector.create({
    data: { slug: `meta-${sufijo}`, nombre: 'Meta de pruebas', categoria: 'COMUNICACION', authTipo: 'OAUTH2' },
    select: { id: true },
  })
  const conexion = await prisma.conexionEmpresa.create({ data: { companyId, conectorId: conector.id, estado: 'CONNECTED' }, select: { id: true } })
  conexionId = conexion.id
  const activo = (tipo: string) =>
    prisma.activoMeta.create({ data: { companyId, conexionId, tipo, idExterno: unico(tipo) }, select: { id: true } })
  numeroId = (await activo('PHONE_NUMBER')).id
  paginaId = (await activo('PAGE')).id
})

const fila = (objeto: string, activoId: string, payload: unknown): EventoMetaFila => ({
  id: unico('ev'),
  objeto,
  entryId: 'entrada',
  campo: 'messages',
  companyId,
  activoId,
  conexionId,
  payload,
  timestampMeta: null,
})
const porWhatsapp = (de: string, texto = 'hola') =>
  fila('whatsapp_business_account', numeroId, { message: { id: unico('wamid'), from: de, type: 'text', text: { body: texto }, timestamp: String(Math.floor(Date.now() / 1000)) } })
const porMessenger = (de: string) =>
  fila('page', paginaId, { sender: { id: de }, timestamp: Date.now(), message: { mid: unico('mid'), text: 'hola' } })
const telefono = () => `1809${String(Date.now()).slice(-6)}${n++}`

const hiloDe = (idExterno: string) =>
  prisma.conversacion.findFirstOrThrow({
    where: { companyId, contacto: { idExterno } },
    include: { mensajes: true, contacto: { include: { prospecto: true } } },
  })
const avisosDeMensaje = async (conversacionId: string) =>
  (await prisma.domainEvent.findMany({ where: { companyId, type: AUTOMATION_EVENTS.MESSAGE_RECEIVED } })).filter((e) =>
    JSON.stringify(e.payload).includes(conversacionId)
  ).length

for (const canal of ['WhatsApp', 'Messenger'] as const) {
  test(`1 · ${canal}: EL MISMO EVENTO otra vez es «duplicado» y no toca la conversación`, async () => {
    const de = canal === 'WhatsApp' ? telefono() : unico('psid')
    const ev = canal === 'WhatsApp' ? porWhatsapp(de) : porMessenger(de)
    const registrar = canal === 'WhatsApp' ? registrarEntranteWhatsapp : registrarEntranteMensajeria

    assert.equal(await registrar(ev), 'entrante text')
    // El equipo ya la atendió: un reintento de la cola no debe reabrirla ni volver a contar el mensaje.
    await prisma.conversacion.updateMany({ where: { companyId, contacto: { idExterno: de } }, data: { estado: 'CERRADA', noLeidos: 0 } })
    assert.equal(await registrar(ev), 'duplicado')

    const hilo = await hiloDe(de)
    assert.deepEqual([hilo.estado, hilo.noLeidos, hilo.mensajes.length], ['CERRADA', 0, 1])
    assert.equal(await avisosDeMensaje(hilo.id), 1)
  })
}

test('2 · DOS A LA VEZ crean el mismo contacto: los dos lo reciben y solo uno lo da por nuevo', async () => {
  const idExterno = unico('psid')
  const pedir = () => resolverContacto({ companyId, canal: 'MESSENGER', idExterno })
  const r = exigirCumplidas(await conEscriturasRetenidas('contactos_mensajeria', 2, () => [pedir(), pedir()]))
  assert.equal(r[0].id, r[1].id)
  assert.deepEqual(r.map((c) => c.nuevo).sort(), [false, true])
})

test('3 · DOS A LA VEZ crean el prospecto del mismo contacto: los dos lo reciben y solo uno lo da por creado', async () => {
  const contacto = await resolverContacto({ companyId, canal: 'MESSENGER', idExterno: unico('psid') })
  const pedir = () =>
    registrarProspectoDesdeEntrante({ companyId, contacto, conversacionId: unico('conv'), canal: 'MESSENGER', nombre: null, telefono: null, timestamp: new Date() })
  const r = exigirCumplidas(await conEscriturasRetenidas('prospectos', 2, () => [pedir(), pedir()]))
  assert.equal(r[0]?.id, r[1]?.id)
  assert.deepEqual(r.map((p) => p?.creado).sort(), [false, true])
})

test('4 · DOS PRIMEROS MENSAJES a la vez: se guardan los dos, con un prospecto y un aviso a las automatizaciones por cada uno', async () => {
  const de = telefono()
  const [a, b] = [porWhatsapp(de, 'hola'), porWhatsapp(de, 'quiero información')]
  const r = exigirCumplidas(await conEscriturasRetenidas('contactos_mensajeria', 2, () => [registrarEntranteWhatsapp(a), registrarEntranteWhatsapp(b)]))
  assert.deepEqual(r, ['entrante text', 'entrante text'])

  const hilo = await hiloDe(de)
  assert.deepEqual([hilo.mensajes.length, hilo.noLeidos], [2, 2])
  assert.ok(hilo.contacto.prospecto)
  assert.equal(await avisosDeMensaje(hilo.id), 2)
})

test('5 · DOS MENSAJES que chocan al crear el PROSPECTO: ninguno se queda sin avisar a las automatizaciones', async () => {
  const de = telefono()
  await resolverContacto({ companyId, canal: 'WHATSAPP', idExterno: de })
  const [a, b] = [porWhatsapp(de, 'hola'), porWhatsapp(de, 'sigo aquí')]
  exigirCumplidas(await conEscriturasRetenidas('prospectos', 2, () => [registrarEntranteWhatsapp(a), registrarEntranteWhatsapp(b)]))

  const hilo = await hiloDe(de)
  assert.equal(await avisosDeMensaje(hilo.id), 2)
})
