import { redirect } from 'next/navigation'
import { requireRole } from '@/lib/auth/guards'
import { hayCelebracionPendiente } from '@/modules/bienvenida-registro/servicio'
import { cargarPanelPersonal } from '@/modules/cliente/panelPersonal'
import { getInicioVista } from '@/modules/home/lectura'
import { ofertasPublicas } from '@/modules/deals/publico'
import { InicioRetail } from '@/components/cliente/inicio/InicioRetail'
import { InicioNuevo } from '@/components/cliente/inicio-nuevo/InicioNuevo'
import { cargarMiBloque, fotosDeCategorias } from '@/modules/home/inicio-nuevo-datos'
import { redisenoEncendido } from '@/modules/rediseno/interruptor'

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

  const disenoNuevo = await redisenoEncendido(user.email)

  // Las dos mitades se piden a la vez. La comercial SIEMPRE existe: sin
  // composición publicada se arma con los datos del marketplace, así que el
  // diseño no depende de ningún acto administrativo para verse.
  const [comercial, personal, ofertas, miBloque] = await Promise.all([
    getInicioVista(user, categoria, 'app'),
    cargarPanelPersonal(user),
    // Commerce Core: las ofertas vivas sobre el catálogo, con la misma categoría
    // activa que el resto del inicio. Best-effort: sin ellas el inicio sigue entero.
    // El diseño nuevo pide más: Relámpago busca entre todas las que están por vencer.
    ofertasPublicas({ limite: disenoNuevo ? 60 : 8, categoriaNegocio: categoria }).catch(() => []),
    disenoNuevo && !categoria ? cargarMiBloque(user) : Promise.resolve(null),
  ])
  if (!disenoNuevo) return <InicioRetail comercial={comercial} personal={personal} ofertas={ofertas} />

  const fotos = await fotosDeCategorias(comercial.categorias.map((c) => c.slug))
  return <InicioNuevo data={comercial} personal={personal} ofertas={ofertas} miBloque={miBloque} fotos={fotos} />
}
