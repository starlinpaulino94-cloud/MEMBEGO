import type { Metadata } from 'next'
import Link from 'next/link'
import { PagarFormulario } from '@/components/checkout/PagarFormulario'
import { PagarNuevo } from '@/components/cliente/carrito/pagar/PagarNuevo'
import { Vacio } from '@/components/cliente/descubrir/ExplorarNuevo'
import { Titulo } from '@/components/cliente/descubrir/Titulo'
import { opcionesDeCheckout } from '@/modules/checkout/publico'
import { RUTA_CARRITO } from '@/modules/comercio/rutas'
import { getUser } from '@/lib/auth'
import { SITE_NAME } from '@/lib/site'
import { redisenoEncendido } from '@/modules/rediseno/interruptor'

export const metadata: Metadata = {
  title: `Pagar · ${SITE_NAME}`,
  robots: { index: false, follow: false },
}

// Las sucursales y los métodos de pago cambian: no se guarda en caché.
export const dynamic = 'force-dynamic'

/**
 * /cliente/carrito/pagar/[negocio] — el pago de UN negocio, dentro de la app. «No existe» y «no recibe pedidos» se
 * ven igual. Antes estaba en `/carrito/pagar/[negocio]`, en la landing; esa ruta ahora redirige aquí.
 */
export default async function PagarCarritoPage({
  params,
  searchParams,
}: {
  params: Promise<{ companySlug: string }>
  searchParams: Promise<{ sucursal?: string | string[]; nota?: string | string[] }>
}) {
  const [{ companySlug }, { sucursal, nota }] = await Promise.all([params, searchParams])
  const [opciones, user] = await Promise.all([opcionesDeCheckout(companySlug), getUser()])
  const sucursalInicial = typeof sucursal === 'string' ? sucursal : undefined
  const notaInicial = typeof nota === 'string' ? nota.slice(0, 200) : undefined

  if (await redisenoEncendido(user?.email)) {
    return (
      <div className="ini des" data-sin-encabezado="pagar">
        {opciones ? (
          <PagarNuevo tienda={opciones.slug} sucursalInicial={sucursalInicial} notaInicial={notaInicial} />
        ) : (
          <>
            <Titulo texto="Pagar" volver={RUTA_CARRITO} />
            <Vacio texto="Este negocio no recibe pedidos por ahora" href={RUTA_CARRITO} accion="Ir al carrito" />
          </>
        )}
      </div>
    )
  }

  if (!opciones) {
    return (
      <div>
        <h1 className="text-h1 text-foreground">Pagar</h1>
        <p className="mt-4 rounded-lg border border-border p-6 text-muted-foreground">
          Este negocio no recibe pedidos por ahora. <Link href={RUTA_CARRITO} className="underline">Volver al carrito</Link>.
        </p>
      </div>
    )
  }

  return (
    <div className="max-w-2xl">
      <p className="text-caption text-muted-foreground">
        <Link href={RUTA_CARRITO} className="hover:underline">
          Mi carrito
        </Link>
      </p>
      <h1 className="mt-1 text-h1 text-foreground">Pagar · {opciones.nombre}</h1>
      <div className="mt-6">
        <PagarFormulario
          companySlug={opciones.slug}
          sucursales={opciones.sucursales}
          transferencia={opciones.transferencia}
          sucursalInicial={sucursalInicial}
          notaInicial={notaInicial}
        />
      </div>
    </div>
  )
}
