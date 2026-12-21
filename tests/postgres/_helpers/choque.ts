/**
 * FUERZA que varias operaciones de «busca y, si no está, crea» choquen en la inserción, en vez de esperar a que la
 * casualidad las junte: un candado deja LEER la tabla pero no escribir en ella, así todas ven que la fila no existe y
 * se quedan esperando para insertarla. Cuando están las `cuantas` esperando, se suelta.
 */
import assert from 'node:assert/strict'
import { PrismaClient } from '@prisma/client'

export async function conEscriturasRetenidas<T>(tabla: string, cuantas: number, lanzar: () => Promise<T>[]): Promise<PromiseSettledResult<T>[]> {
  const candado = new PrismaClient()
  let operaciones: Promise<PromiseSettledResult<T>[]> | undefined
  try {
    await candado.$transaction(
      async (tx) => {
        await tx.$executeRawUnsafe(`LOCK TABLE "${tabla}" IN EXCLUSIVE MODE`)
        operaciones = Promise.allSettled(lanzar())
        const limite = Date.now() + 5_000
        for (let esperando = 0; esperando < cuantas; ) {
          assert.ok(Date.now() < limite, `no llegaron ${cuantas} operaciones a escribir en ${tabla}`)
          await new Promise((seguir) => setTimeout(seguir, 20))
          const filas = await tx.$queryRaw<{ n: number }[]>`select count(*)::int as n from pg_locks where relation = ${`"${tabla}"`}::regclass and not granted`
          esperando = filas[0].n
        }
      },
      { timeout: 10_000 }
    )
  } finally {
    await candado.$disconnect()
  }
  return operaciones!
}

/** Los valores de operaciones que TODAS tenían que terminar bien. */
export function exigirCumplidas<T>(resultados: PromiseSettledResult<T>[]): T[] {
  return resultados.map((r) => {
    if (r.status === 'rejected') throw r.reason
    return r.value
  })
}
