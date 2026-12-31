import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Check, ChevronRight } from 'lucide-react'
import { SigueMirando } from '@/components/cliente/carrito/pagar/SigueMirando'
import { FotoProducto } from '@/components/cliente/inicio-nuevo/FotoProducto'
import { requireRole } from '@/lib/auth/guards'
import { SITE_NAME } from '@/lib/site'
import { MAX_NEGOCIOS_EN_CARRITO } from '@/modules/checkout/domain'
import { misClienteIds } from '@/modules/cliente/afiliacion'
import { precioCorto } from '@/modules/home/inicio-nuevo'
import { pedidosRecienHechos } from '@/modules/orders/cliente-queries'
import { cuandoCorto, ESTADO_PARA_EL_CLIENTE } from '@/modules/orders/formato'
import { redisenoEncendido } from '@/modules/rediseno/interruptor'

export const metadata: Metadata = {
  title: `Pedido enviado · ${SITE_NAME}`,
  robots: { index: false, follow: false },
}

export const dynamic = 'force-dynamic'

/**
 * /cliente/carrito/enviado?p=<id>,<id> — «Pedido enviado» de la demo, con un renglón por tienda. Los ids vienen en la dirección, pero solo
 * salen los pedidos de quien la abre; sin ninguno, lleva a sus pedidos.
 */
export default async function PedidoEnviadoPage({ searchParams }: { searchParams: Promise<{ p?: string | string[] }> }) {
  const user = await requireRole('CLIENTE')
  const { p } = await searchParams
  const ids = typeof p === 'string' ? p.split(',').filter((id) => /^[A-Za-z0-9_-]{1,64}$/.test(id)).slice(0, MAX_NEGOCIOS_EN_CARRITO) : []
  const pedidos = ids.length > 0 && (await redisenoEncendido(user.email)) ? await pedidosRecienHechos(await misClienteIds(user.supabaseId), ids) : []
  if (pedidos.length === 0) redirect('/cliente/pedidos')
  const ahora = new Date()
  return (
    <div className="ini des env" data-sin-encabezado="enviado" data-oculta-barra>
      <div className="env-cabeza">
        <span aria-hidden>
          <Check />
        </span>
        <h1>Pedido enviado</h1>
        <p>La tienda ya lo recibió. Te avisamos cuando lo acepte.</p>
      </div>
      <div className="des-pad">
        {pedidos.map((x) => {
          const estado = ESTADO_PARA_EL_CLIENTE[x.status]
          return (
            <Link key={x.id} href={`/cliente/pedidos/${x.id}`} className="des-c des-plan" data-testid="pedido-enviado">
              <FotoProducto src={x.imagen} nombre="" sizes="3.0625rem" className="des-mini" />
              <span className="des-x">
                <b>{x.empresaNombre}</b>
                <span className="ini-mut">
                  {cuandoCorto(x.createdAt, ahora)}, {precioCorto(x.total, x.currency)}
                </span>
                <span className="ped-estado" data-tono={estado.tono}>
                  {estado.texto}
                </span>
              </span>
              <ChevronRight className="des-flecha" aria-hidden />
            </Link>
          )
        })}
        <Link href="/cliente/inicio" className="des-cta env-seguir">
          Seguir comprando
        </Link>
      </div>
      <SigueMirando quien={user.supabaseId} comprados={[...new Set(pedidos.flatMap((x) => x.itemIds))]} />
    </div>
  )
}
