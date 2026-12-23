import { requireRole } from '@/lib/auth/guards'
import { conEmpresa, sinEmpresa } from '@/lib/tenant'
import { AgregarVehiculoWizard, type TipoVehiculoOpcion } from '@/components/cliente/AgregarVehiculoWizard'
import { EmptyState } from '@/components/system/EmptyState'
import { Car } from 'lucide-react'

export const dynamic = 'force-dynamic'
export const metadata = {
  title: 'Registra tu vehículo',
  description: 'Agrega tu vehículo para ver los planes y precios de tu categoría',
}

/**
 * Onboarding v2 · REGISTRO DE VEHÍCULO del cliente logueado (Fase 5).
 *
 * El destino de `START_VEHICLE_ONBOARDING`: aquí aterriza quien intentó una
 * acción que exige vehículo (p. ej. ver planes de car wash) sin tenerlo.
 * `?next=` devuelve al cliente exactamente a donde iba.
 */
export default async function NuevoVehiculoPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; empresa?: string }>
}) {
  const user = await requireRole('CLIENTE')
  const { next: nextRaw, empresa } = await searchParams
  // Solo rutas internas (evita open redirect), con destino por defecto útil.
  const next =
    nextRaw && nextRaw.startsWith('/') && !nextRaw.startsWith('//') ? nextRaw : '/cliente/planes'

  // `empresa`: el negocio de la promoción que mandó a registrar el vehículo. Sin
  // ella, el de la sesión. Debe ser una empresa activa (el id viene de la URL).
  const empresaPedida =
    empresa && empresa !== user.metadata.companyId
      ? await sinEmpresa('vehículo: validar la empresa pedida en la URL', (tx) =>
          tx.company.findFirst({ where: { id: empresa, isActive: true }, select: { id: true } })
        ).catch(() => null)
      : null
  // Sin negocio activo (cuenta general), el de su primera ficha en un negocio activo.
  const suPrimera =
    !empresaPedida && !user.metadata.companyId
      ? await sinEmpresa('vehículo: mi primer negocio, para quien no tiene ninguno activo', (tx) =>
          tx.cliente.findFirst({
            where: { supabaseId: user.supabaseId, company: { isActive: true } },
            orderBy: { createdAt: 'asc' },
            select: { companyId: true },
          })
        ).catch(() => null)
      : null
  const companyId = empresaPedida?.id ?? user.metadata.companyId ?? suPrimera?.companyId
  if (!companyId) {
    return (
      <main className="container max-w-lg py-8">
        <p className="text-muted-foreground">Tu cuenta no está vinculada a una empresa.</p>
      </main>
    )
  }

  const tiposVehiculo: TipoVehiculoOpcion[] = await conEmpresa(companyId, (tx) =>
    tx.tipoVehiculo.findMany({
      where: { companyId, activo: true },
      select: { id: true, nombre: true, descripcion: true, iconoUrl: true },
      orderBy: { orden: 'asc' },
    })
  ).catch(() => [])

  if (tiposVehiculo.length === 0) {
    return (
      <main className="container max-w-lg py-8">
        <EmptyState
          icon={Car}
          title="Sin categorías de vehículo"
          description="El negocio aún no configuró sus categorías. Inténtalo más tarde."
        />
      </main>
    )
  }

  return (
    <main className="container max-w-lg py-8">
      <AgregarVehiculoWizard tiposVehiculo={tiposVehiculo} next={next} empresaId={empresaPedida?.id ?? suPrimera?.companyId} />
    </main>
  )
}
