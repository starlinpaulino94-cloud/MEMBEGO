import { redirect } from 'next/navigation'
import { PauseCircle } from 'lucide-react'
import { getSesion, getUser } from '@/lib/auth'
import { sinEmpresa } from '@/lib/tenant'
import { FULL_ADMIN_ROLES, ROLE_HOME } from '@/types'
import { Button } from '@/components/ui/button'
import { OtrasEmpresas } from './otras-empresas'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Empresa suspendida', robots: { index: false } }

/** Lo que ve el personal de una empresa suspendida en lugar de su panel. */
export default async function EmpresaSuspendidaPage() {
  const sesion = await getSesion()
  if (!sesion) redirect('/login')
  // No está suspendida (o ya se reactivó): a su sitio.
  if (await getUser()) redirect(ROLE_HOME[sesion.metadata.role])

  // Quien administra varias empresas puede seguir con las que sí están activas.
  const otras = FULL_ADMIN_ROLES.includes(sesion.metadata.role)
    ? await sinEmpresa('suspensión: otras empresas activas de esta persona', (tx) =>
        tx.userCompanyAccess.findMany({
          where: { userId: sesion.metadata.dbUserId, companyId: { not: sesion.metadata.companyId ?? '' }, company: { isActive: true } },
          select: { company: { select: { id: true, name: true } } },
        })
      ).catch(() => [])
    : []

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-4 px-4 text-center">
      <PauseCircle className="h-12 w-12 text-warning" aria-hidden />
      <h1 className="text-h2 text-foreground">Esta empresa está suspendida</h1>
      <p className="text-muted-foreground">
        Mientras tanto no se puede usar el panel ni el escáner, ni se pueden hacer ventas o reservas nuevas. Tus clientes
        conservan lo que ya pagaron. Para reactivarla, escribe al equipo de MembeGo.
      </p>
      {otras.length > 0 && <OtrasEmpresas empresas={otras.map((o) => o.company)} destino={ROLE_HOME[sesion.metadata.role]} />}
      <form action="/auth/salir" method="post">
        <Button type="submit" variant="outline">
          Cerrar sesión
        </Button>
      </form>
    </main>
  )
}
