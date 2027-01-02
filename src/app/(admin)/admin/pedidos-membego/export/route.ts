import { NextResponse, type NextRequest } from 'next/server'
import { conEmpresa } from '@/lib/tenant'
import { armarCsv, fechaCsv, respuestaCsv, textoCsv, TOPE_EXPORTACION } from '@/lib/csv'
import { requireSection } from '@/lib/auth/guards'
import { resolveCompanyId } from '@/lib/auth/company-context'
import { leerFiltrosDePedidos } from '@/modules/orders/filtros-empresa'
import { ETIQUETA_ESTADO, ETIQUETA_METODO, ETIQUETA_ORIGEN } from '@/modules/orders/formato'
import { wherePedidos } from '@/modules/orders/lista-empresa'

export const dynamic = 'force-dynamic'

/** Los pedidos que se están viendo (o todos), en un archivo que abre Excel. El mismo permiso que la pantalla. */
export async function GET(req: NextRequest) {
  const user = await requireSection('pedidos-membego')
  const companyId = user ? await resolveCompanyId(user) : null
  if (!companyId) return NextResponse.json({ error: 'No autorizado.' }, { status: 403 })

  const sp = Object.fromEntries(req.nextUrl.searchParams)
  const f = leerFiltrosDePedidos(sp.incluye === 'todo' ? { desde: sp.desde, hasta: sp.hasta } : sp)
  const { zona, filas } = await conEmpresa(companyId, async (tx) => {
    const empresa = await tx.company.findUnique({ where: { id: companyId }, select: { zonaHoraria: true } })
    const zona = empresa?.zonaHoraria || 'America/Santo_Domingo'
    const filas = await tx.membegoOrder.findMany({
      where: wherePedidos(companyId, f, zona),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: TOPE_EXPORTACION + 1,
      select: {
        code: true,
        createdAt: true,
        status: true,
        origin: true,
        subtotal: true,
        discount: true,
        adjustment: true,
        tax: true,
        total: true,
        currency: true,
        customer: { select: { nombre: true, telefono: true, email: true } },
        location: { select: { nombre: true } },
        lines: { select: { description: true, quantity: true }, orderBy: { createdAt: 'asc' } },
        payment: { select: { method: true, amount: true, reference: true } },
      },
    })
    return { zona, filas }
  })

  const cuerpo: unknown[][] = filas.slice(0, TOPE_EXPORTACION).map((p) => [
    p.code,
    fechaCsv(p.createdAt, zona, true),
    textoCsv(p.customer.nombre),
    textoCsv(p.customer.telefono),
    textoCsv(p.customer.email),
    p.lines.map((l) => `${l.quantity} x ${l.description}`).join(', '),
    p.location.nombre,
    ETIQUETA_ORIGEN[p.origin],
    ETIQUETA_ESTADO[p.status],
    p.subtotal.toFixed(2),
    p.discount.toFixed(2),
    p.adjustment.toFixed(2),
    p.tax.toFixed(2),
    p.total.toFixed(2),
    p.currency,
    p.payment ? ETIQUETA_METODO[p.payment.method] : '',
    p.payment?.amount.toFixed(2),
    textoCsv(p.payment?.reference),
  ])
  if (filas.length > TOPE_EXPORTACION) cuerpo.push([`Solo caben ${TOPE_EXPORTACION.toLocaleString('en-US')} pedidos por archivo: elige un tramo de fechas más corto.`])
  return respuestaCsv(
    armarCsv(['Pedido', 'Fecha', 'Cliente', 'Teléfono', 'Correo', 'Qué lleva', 'Sucursal', 'Origen', 'Estado', 'Subtotal', 'Descuento', 'Ajuste', 'Impuestos', 'Total', 'Moneda', 'Pagó con', 'Pago registrado', 'Referencia'], cuerpo),
    'pedidos'
  )
}
