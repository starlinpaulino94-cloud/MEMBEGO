import { NextResponse, type NextRequest } from 'next/server'
import { getUser } from '@/lib/auth'
import { sinEmpresa } from '@/lib/tenant'
import { listarTarjetasCliente } from '@/modules/pagos/cardnetTokenGuardado'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const user = await getUser()
  if (!user || user.metadata.role !== 'CLIENTE' || !user.metadata.clienteId || !user.metadata.companyId) {
    return NextResponse.json({ ok: false, error: 'No autorizado.' }, { status: 401 })
  }

  const membershipId = request.nextUrl.searchParams.get('membershipId')?.trim() || null
  const compraId = request.nextUrl.searchParams.get('compraId')?.trim() || null

  let clienteId = user.metadata.clienteId
  let companyId = user.metadata.companyId

  if (membershipId || compraId) {
    const objetivo = await sinEmpresa(
      'CardNET: resolver empresa y ficha dueña del objetivo para listar tarjetas guardadas',
      async (tx) => {
        if (membershipId) {
          const m = await tx.membership.findUnique({
            where: { id: membershipId },
            select: {
              companyId: true,
              clienteId: true,
              cliente: { select: { supabaseId: true, companyId: true, esLocal: true } },
            },
          })
          if (
            !m ||
            m.cliente.supabaseId !== user.supabaseId ||
            m.cliente.esLocal ||
            m.companyId !== m.cliente.companyId
          ) {
            return null
          }
          return { companyId: m.companyId, clienteId: m.clienteId }
        }
        if (compraId) {
          const c = await tx.productoCompra.findUnique({
            where: { id: compraId },
            select: {
              companyId: true,
              clienteId: true,
              cliente: { select: { supabaseId: true, companyId: true, esLocal: true } },
            },
          })
          if (
            !c ||
            c.cliente.supabaseId !== user.supabaseId ||
            c.cliente.esLocal ||
            c.companyId !== c.cliente.companyId
          ) {
            return null
          }
          return { companyId: c.companyId, clienteId: c.clienteId }
        }
        return null
      }
    ).catch(() => null)

    if (!objetivo) {
      return NextResponse.json({ ok: true, tarjetas: [] })
    }
    clienteId = objetivo.clienteId
    companyId = objetivo.companyId
  }

  const tarjetas = await listarTarjetasCliente(clienteId, companyId)
  return NextResponse.json({ ok: true, tarjetas })
}
