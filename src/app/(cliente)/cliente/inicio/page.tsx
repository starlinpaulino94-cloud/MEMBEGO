import { redirect } from 'next/navigation'
import { requireRole } from '@/lib/auth/guards'
import { hayCelebracionPendiente } from '@/modules/bienvenida-registro/servicio'
import { cargarPanelPersonal } from '@/modules/cliente/panelPersonal'
import { getInicioVista } from '@/modules/home/lectura'
import { getCatalogoPublicoGlobal } from '@/modules/marketplace/cached'
import { ofertasPublicas } from '@/modules/deals/publico'
import { conEmpresa } from '@/lib/tenant'
import { categoriaDeEmpresa } from '@/modules/elegibilidad'
import { flujoRequiereVehiculo } from '@/modules/onboarding/flujos'
import { InicioRetail } from '@/components/cliente/inicio/InicioRetail'

export const dynamic = 'force-dynamic'
export const metadata = {
  title: 'Inicio',
  description: 'Descubre beneficios cerca de ti y consulta tus membresías',
}

export default async function InicioCliente({
  searchParams,
}: {
  searchParams?: Promise<{ categoria?: string; category?: string; sinCelebracion?: string }>
}) {
  const user = await requireRole('CLIENTE')
  const params = await searchParams
  // El alta aterriza en la celebración, pero hay caminos que no pasan por ella
  // (correo por verificar, Google, otro dispositivo): si el beneficio de
  // registro sigue sin festejarse, el inicio lleva a él, una sola vez (la
  // pantalla lo consume).
  // `sinCelebracion` corta el vaivén si la celebración no pudo consumirse.
  if (!params?.sinCelebracion && (await hayCelebracionPendiente(user.supabaseId))) {
    redirect('/cliente/celebracion')
  }
  const categoria =
    typeof params?.categoria === 'string'
      ? params.categoria
      : typeof params?.category === 'string'
        ? params.category
        : undefined

  // Las dos mitades se piden a la vez. La comercial SIEMPRE existe: sin
  // composición publicada se arma con los datos del marketplace, así que el
  // diseño no depende de ningún acto administrativo para verse.
  const [comercial, personal, ofertas, novedades] = await Promise.all([
    getInicioVista(user, categoria, 'app'),
    cargarPanelPersonal(user),
    // Commerce Core: ofertas vivas sobre el catálogo y lo último publicado, con la
    // misma categoría activa que el resto del inicio. Best-effort: sin ellas el
    // inicio sigue entero.
    ofertasPublicas({ limite: 8, categoriaNegocio: categoria }).catch(() => []),
    getCatalogoPublicoGlobal({ limite: 8, origen: 'EMPRESAS', categoriaNegocio: categoria }).catch(() => ({ items: [], hayMas: false })),
  ])
  // «Agregar vehículo» solo donde el negocio trabaja con vehículos. Si la
  // consulta falla, el atajo simplemente no aparece: nunca tumba el Inicio.
  const companyId = user.metadata.companyId
  const pideVehiculo = companyId
    ? await conEmpresa(companyId, (tx) => categoriaDeEmpresa(tx, companyId))
        .then((c) => flujoRequiereVehiculo(c))
        .catch(() => false)
    : false
  return <InicioRetail comercial={comercial} personal={personal} comercio={{ ofertas, productos: novedades.items }} pideVehiculo={pideVehiculo} />
}
