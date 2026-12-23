import { NextResponse, type NextRequest } from 'next/server'
import { getUser } from '@/lib/auth'
import { paymentSessionLimiter, getClientIdentifier } from '@/lib/rate-limit'
import { logErrorBd } from '@/lib/prisma-errors'
import { estadoDeCobroWebPrevio } from '@/modules/pagos/cardnetToken'

export const dynamic = 'force-dynamic'

/** Puede encadenar una consulta a CardNET (20s de límite propio) y la entrega del producto. */
export const maxDuration = 60

/**
 * ¿ESTE PRODUCTO TIENE UN COBRO CON TARJETA SIN CERRAR?
 *
 * Cuando CardNET no contesta un cobro, el intento queda «en verificación» y no
 * se vuelve a cobrar hasta saber qué pasó (`modules/pagos/cobroWebDudoso.ts`).
 * Sin esta ruta, el cliente que recargaba la página veía el botón «Pagar» como
 * si nada: tenía que volver a teclear su tarjeta para enterarse de que su pago
 * anterior seguía comprobándose.
 *
 * La pantalla de pago la llama al abrirse y desde «Comprobar ahora». Cada
 * llamada vuelve a preguntarle a CardNET por el cobro en duda, así que también
 * es la forma de que el cliente vea su compra activa sin esperar al cron.
 *
 * NO MUEVE DINERO: nunca cobra. A lo sumo entrega un producto cuyo cobro CardNET
 * acaba de confirmar. El producto sale de la sesión (empresa y cliente) y del
 * id que manda el navegador; un id ajeno no encuentra nada. Usa el límite de las
 * lecturas (`paymentSessionLimiter`), no el de los cobros: la pide el navegador
 * solo al montar y no debe gastar el presupuesto de las rutas que cobran.
 */
export async function GET(req: NextRequest) {
  const id = getClientIdentifier(req)
  if (!(await paymentSessionLimiter(id))) {
    // Es un extra: si se limita, la pantalla sigue y la puerta del cobro decide.
    return NextResponse.json({ estado: 'libre', limitado: true })
  }

  const user = await getUser()
  if (!user || user.metadata.role !== 'CLIENTE' || !user.metadata.clienteId || !user.metadata.companyId) {
    return NextResponse.json({ estado: 'libre' }, { status: 401 })
  }

  const params = req.nextUrl.searchParams
  const limpio = (v: string | null) => (v && v.length <= 64 ? v : null)
  const membershipId = limpio(params.get('membershipId'))
  const compraId = limpio(params.get('compraId'))
  if (!membershipId && !compraId) return NextResponse.json({ estado: 'libre' }, { status: 400 })

  try {
    const res = await estadoDeCobroWebPrevio({
      companyId: user.metadata.companyId,
      clienteId: user.metadata.clienteId,
      membershipId,
      compraId: membershipId ? null : compraId,
    })
    return NextResponse.json(res)
  } catch (e) {
    logErrorBd('pagos:cardnet-token:verificacion', e, { clienteId: user.metadata.clienteId })
    return NextResponse.json({ estado: 'libre' })
  }
}
