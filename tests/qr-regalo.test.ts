import { test } from 'node:test'
import assert from 'node:assert/strict'
import { asegurarQrRegalo, qrRegaloUtilizable } from '../src/modules/ofertas/qr-regalo'

/**
 * EL QR DEL REGALO VIP · siempre uno vivo.
 *
 * Un QR vence a los 90 días y un regalo VIP puede durar un año: la pantalla del
 * cliente enseñaba el token «activo» aunque ya estuviera vencido (el escáner lo
 * rechaza), y nadie emitía otro. Se prueba con un `tx` falso que registra lo que
 * se pide a la base.
 */

const AHORA = new Date('2026-12-10T12:00:00Z')
const AYER = new Date('2026-12-09T12:00:00Z')
const MAÑANA = new Date('2026-12-11T12:00:00Z')

function txFalso(activo: { id: string; token: string; expiraAt: Date | null } | null) {
  const llamadas = { findFirst: 0, updateMany: [] as unknown[], create: [] as { data: Record<string, unknown> }[] }
  const tx = {
    qrToken: {
      findFirst: async () => {
        llamadas.findFirst++
        return activo
      },
      updateMany: async (args: unknown) => {
        llamadas.updateMany.push(args)
        return { count: 1 }
      },
      create: async (args: { data: Record<string, unknown> }) => {
        llamadas.create.push(args)
        return { id: 'qr-nuevo', token: args.data.token as string, expiraAt: args.data.expiraAt as Date }
      },
    },
  }
  return { tx: tx as never, llamadas }
}

const INVITADO = { id: 'inv-1', clienteId: 'cli-1' }

test('qrRegaloUtilizable: sin QR no sirve; vencido no sirve; vigente o sin fecha sí', () => {
  assert.equal(qrRegaloUtilizable(null, AHORA), false)
  assert.equal(qrRegaloUtilizable({ expiraAt: AYER }, AHORA), false)
  assert.equal(qrRegaloUtilizable({ expiraAt: AHORA }, AHORA), false)
  assert.equal(qrRegaloUtilizable({ expiraAt: MAÑANA }, AHORA), true)
  // Emitidos antes de que existiera la caducidad: se tratan como vigentes (ver `qrVencido`).
  assert.equal(qrRegaloUtilizable({ expiraAt: null }, AHORA), true)
})

test('asegurarQrRegalo: un QR vigente se devuelve tal cual, sin escribir nada', async () => {
  const vigente = { id: 'qr-1', token: 'abc', expiraAt: MAÑANA }
  const { tx, llamadas } = txFalso(null)
  const r = await asegurarQrRegalo(tx, INVITADO, vigente, AHORA)
  assert.equal(r, vigente)
  assert.equal(llamadas.findFirst, 0)
  assert.equal(llamadas.updateMany.length, 0)
  assert.equal(llamadas.create.length, 0)
})

test('asegurarQrRegalo: el QR vencido se da de baja y se emite uno nuevo con caducidad', async () => {
  const vencido = { id: 'qr-viejo', token: 'viejo', expiraAt: AYER }
  const { tx, llamadas } = txFalso(null)
  const r = await asegurarQrRegalo(tx, INVITADO, vencido, AHORA)
  assert.equal(r.id, 'qr-nuevo')
  assert.notEqual(r.token, 'viejo')
  assert.equal(llamadas.updateMany.length, 1)
  assert.deepEqual(llamadas.updateMany[0], {
    where: { ofertaInvitadoId: 'inv-1', activo: true },
    data: { activo: false },
  })
  assert.equal(llamadas.create.length, 1)
  assert.equal(llamadas.create[0].data.clienteId, 'cli-1')
  assert.equal(llamadas.create[0].data.ofertaInvitadoId, 'inv-1')
  assert.ok(llamadas.create[0].data.expiraAt instanceof Date)
})

test('asegurarQrRegalo: sin QR emite el primero; sin `actual` lo busca en la base', async () => {
  const sin = txFalso(null)
  const r = await asegurarQrRegalo(sin.tx, INVITADO, undefined, AHORA)
  assert.equal(sin.llamadas.findFirst, 1)
  assert.equal(sin.llamadas.create.length, 1)
  assert.equal(r.id, 'qr-nuevo')

  const con = txFalso({ id: 'qr-2', token: 'vivo', expiraAt: MAÑANA })
  const r2 = await asegurarQrRegalo(con.tx, INVITADO, undefined, AHORA)
  assert.equal(con.llamadas.findFirst, 1)
  assert.equal(con.llamadas.create.length, 0)
  assert.equal(r2.token, 'vivo')
})
