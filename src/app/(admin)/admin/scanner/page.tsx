import { puedeSeccion, requireRole } from '@/lib/auth/guards'
import { ADMIN_ROLES } from '@/types'
import { PaginaDelEscaner } from '@/components/admin/diario/escaner/PaginaDelEscaner'
import { ScannerScreen } from '@/components/scanner/ScannerScreen'
import { redisenoEncendido } from '@/modules/rediseno/interruptor'

export const dynamic = 'force-dynamic'

export default async function AdminScannerPage() {
  const user = await requireRole(ADMIN_ROLES)
  const companyId = user.metadata.companyId ?? undefined

  if (companyId && (await redisenoEncendido(user.email))) {
    return <PaginaDelEscaner companyId={companyId} puedeConfigurar puedeVerClientes={await puedeSeccion('clientes')} />
  }

  // El admin ve las visitas de hoy de toda la empresa y puede fijar el modo
  // predeterminado de escaneo de la empresa (Fase E7).
  return <ScannerScreen companyId={companyId} puedeConfigurar />
}
