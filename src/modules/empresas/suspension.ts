import { sinEmpresa } from '@/lib/tenant'
import type { Prisma } from '@prisma/client'
import type { SessionUser } from '@/types'

/**
 * EMPRESA SUSPENDIDA (`Company.isActive = false`, lo decide el superadmin).
 *
 * Qué significa, en un solo sitio:
 *  · su personal no entra al panel, al escáner ni al portal de vendedores, ni ejecuta acciones (`getUser` en `lib/auth`);
 *  · no se le puede comprar, reservar ni cobrar nada NUEVO (cada puerta de venta pregunta aquí);
 *  · sus clientes conservan lo ya pagado.
 */
export const MENSAJE_NEGOCIO_SUSPENDIDO = 'Este negocio está suspendido por ahora y no puede vender ni reservar. Lo que ya pagaste se conserva.'

/** Con `tx`, la lectura va dentro de la transacción de quien llama. */
export async function empresaSuspendida(companyId: string, tx?: Prisma.TransactionClient): Promise<boolean> {
  const leer = (t: Prisma.TransactionClient) => t.company.findUnique({ where: { id: companyId }, select: { isActive: true } })
  const empresa = await (tx ? leer(tx) : sinEmpresa('suspensión: ¿está activa la empresa?', leer))
  return empresa?.isActive === false
}

/** ¿Es personal de una empresa suspendida? El superadmin y los clientes nunca lo son. */
export async function personalSuspendido(user: SessionUser): Promise<boolean> {
  const { role, companyId } = user.metadata
  if (role === 'SUPERADMIN' || role === 'CLIENTE' || !companyId) return false
  try {
    return await empresaSuspendida(companyId)
  } catch (e) {
    // Sin respuesta de la base no se expulsa a nadie: lo que venga después tampoco va a poder leer ni escribir.
    console.error('[suspension]', e instanceof Error ? e.message : e)
    return false
  }
}
