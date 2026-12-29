'use server'

import { revalidatePath } from 'next/cache'
import { getUser } from '@/lib/auth'
import { sinEmpresa } from '@/lib/tenant'
import { CLAVE_REDISENO, MAX_CUENTAS_REDISENO, MODOS_REDISENO, leerCuentas, type ModoRediseno } from './config'
import { redisenoPermitidoAqui } from './interruptor'

/** Guarda el interruptor del diseño nuevo. Solo SUPERADMIN y solo donde el servidor lo permite. */
export async function guardarRediseno(entrada: { modo: ModoRediseno; cuentas: string }): Promise<{ ok?: true; error?: string }> {
  const user = await getUser()
  if (!user || user.metadata.role !== 'SUPERADMIN') return { error: 'Solo el superadministrador puede cambiar el diseño.' }
  if (!redisenoPermitidoAqui()) return { error: 'El diseño nuevo no está permitido en este servidor.' }

  const modo = MODOS_REDISENO.find((m) => m === entrada?.modo)
  if (!modo) return { error: 'Elige quién ve el diseño nuevo.' }
  const { cuentas, malas } = leerCuentas(typeof entrada.cuentas === 'string' ? entrada.cuentas : '')
  if (malas.length > 0) return { error: `Esto no parece un correo: ${malas.slice(0, 3).join(', ')}` }
  if (cuentas.length > MAX_CUENTAS_REDISENO) return { error: `Son demasiadas cuentas. El máximo es ${MAX_CUENTAS_REDISENO}.` }
  if (modo === 'cuentas' && cuentas.length === 0) return { error: 'Escribe al menos un correo.' }

  try {
    const valor = { modo, cuentas }
    const updatedBy = user.metadata.dbUserId ?? null
    await sinEmpresa('superadmin: interruptor del diseño nuevo', (tx) =>
      tx.configPlataforma.upsert({
        where: { clave: CLAVE_REDISENO },
        create: { clave: CLAVE_REDISENO, valor, updatedBy },
        update: { valor, updatedBy },
      })
    )
    revalidatePath('/', 'layout')
    return { ok: true }
  } catch (e) {
    console.error('[rediseño] guardar el interruptor:', e)
    return { error: 'No se pudo guardar. Inténtalo de nuevo.' }
  }
}
