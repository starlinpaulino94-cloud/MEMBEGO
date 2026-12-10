import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mensajeDeStorage } from '../src/lib/storage-errores'

test('un rechazo de RLS al subir avisa de la sesión, no del texto técnico', () => {
  const msg = mensajeDeStorage({ message: 'new row violates row-level security policy' }, { maxMb: 5 })
  assert.match(msg, /sesión/)
  assert.doesNotMatch(msg, /row-level/)
})

test('el bucket inexistente y el tamaño siguen con su frase', () => {
  assert.match(mensajeDeStorage({ message: 'Bucket not found' }, { maxMb: 5 }), /bucket/)
  assert.match(mensajeDeStorage({ message: 'Payload too large' }, { maxMb: 5 }), /5 MB/)
})
