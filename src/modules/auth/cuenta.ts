import 'server-only'
import { sinEmpresa } from '@/lib/tenant'

/**
 * Lo que la persona ve de SU propia cuenta: nombre, correo y rol, leídos por su id. Es lo único que lee `/cuenta`, y el nombre
 * es lo único que el menú de la cabecera enseña de ella (el correo no sale de aquí hacia la barra).
 */
export interface DatosDeCuenta {
  nombre: string | null
  email: string
}

export async function datosDeMiCuenta(dbUserId: string): Promise<DatosDeCuenta | null> {
  return sinEmpresa('cuenta: la persona lee su propio nombre y correo por su id', (tx) =>
    tx.user.findUnique({ where: { id: dbUserId }, select: { name: true, email: true } })
  )
    .then((u) => (u ? { nombre: u.name?.trim() || null, email: u.email } : null))
    .catch(() => null)
}

/** Solo el nombre, para la cabecera. Un fallo no rompe la pantalla: sin nombre, el menú dice solo el rol. */
export async function nombreDeMiCuenta(dbUserId: string): Promise<string | null> {
  return (await datosDeMiCuenta(dbUserId))?.nombre ?? null
}
