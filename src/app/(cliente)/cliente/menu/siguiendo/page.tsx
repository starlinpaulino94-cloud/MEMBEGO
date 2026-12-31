import { redirect } from 'next/navigation'
import { SiguiendoNuevo } from '@/components/cliente/cuenta/SiguiendoNuevo'
import { requireRole } from '@/lib/auth/guards'
import { cargarProductos } from '@/modules/home/inicio-nuevo-datos'
import { redisenoEncendido } from '@/modules/rediseno/interruptor'
import { getMisEmpresas } from '@/modules/social/queries'

export const dynamic = 'force-dynamic'

export const metadata = { title: 'Tiendas que sigo' }

/** «Tiendas que sigo» de la demo. Sin el diseño nuevo, están dentro de «Mis negocios». */
export default async function SiguiendoPage() {
  const user = await requireRole('CLIENTE')
  if (!(await redisenoEncendido(user.email))) redirect('/cliente/empresas')
  const empresas = user.metadata.dbUserId ? await getMisEmpresas(user.metadata.dbUserId) : []
  const tiendas = empresas
    .filter((e) => e.sigo)
    .map(({ company: c }) => ({ id: c.id, nombre: c.name, slug: c.slug, ciudad: c.ciudad, logo: c.logoUrl, color: c.colorPrimario ?? null }))
  const productos = tiendas.length > 0 ? await cargarProductos({ empresas: tiendas.map((t) => t.id) }) : []
  return <SiguiendoNuevo tiendas={tiendas} productos={productos.slice(0, 8)} />
}
