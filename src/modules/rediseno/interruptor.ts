import 'server-only'
import { cache } from 'react'
import { sinEmpresa } from '@/lib/tenant'
import {
  CLAVE_REDISENO,
  REDISENO_APAGADO,
  leerConfigRediseno,
  servidorPermiteRediseno,
  veElRediseno,
  type ConfigRediseno,
} from './config'

/** Primer candado: la variable del servidor. Sin ella no se consulta la base, así que en producción esto no cuesta nada. */
export const redisenoPermitidoAqui = (): boolean => servidorPermiteRediseno(process.env.MEMBEGO_REDISENO)

/** Lo que eligió Administración. Si no se puede leer, apagado. Una sola lectura por petición. */
export const getConfigRediseno = cache(async (): Promise<ConfigRediseno> => {
  if (!redisenoPermitidoAqui()) return REDISENO_APAGADO
  try {
    const fila = await sinEmpresa('rediseño: leer el interruptor del diseño nuevo', (tx) =>
      tx.configPlataforma.findUnique({ where: { clave: CLAVE_REDISENO }, select: { valor: true } })
    )
    return leerConfigRediseno(fila?.valor)
  } catch (e) {
    console.error('[rediseño] no se pudo leer el interruptor; queda apagado:', e)
    return REDISENO_APAGADO
  }
})

/** ¿Se le pinta el diseño nuevo a quien tiene este correo? Es la única pregunta que debe hacer una pantalla. */
export async function redisenoEncendido(correo: string | null | undefined): Promise<boolean> {
  return veElRediseno({ variable: process.env.MEMBEGO_REDISENO, config: await getConfigRediseno(), correo })
}
