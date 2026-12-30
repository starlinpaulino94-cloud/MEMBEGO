import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { FormularioTarjeta, type TarjetaEnEdicion } from '@/components/admin/portada/FormularioTarjeta'
import { PageHeader } from '@/components/ui/page-header'
import { resolveCompanyId } from '@/lib/auth/company-context'
import { requireRole } from '@/lib/auth/guards'
import { conEmpresa } from '@/lib/tenant'
import { tieneCapacidad } from '@/modules/capacidades/resolver'
import { BOTONES_PORTADA } from '@/modules/home/portada'
import { diaDeInstante } from '@/modules/home/tarjetas-portada'
import { destinosDeEmpresa, empresaDePortada } from '@/modules/home/tarjetas-portada-datos'
import { ADMIN_ROLES } from '@/types'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Tarjeta de portada' }

const LISTA = '/admin/personalizacion/portada'

export default async function TarjetaDePortadaPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ destino?: string }>
}) {
  const [{ id }, { destino }] = await Promise.all([params, searchParams])
  const user = await requireRole(ADMIN_ROLES)
  const companyId = await resolveCompanyId(user)
  if (!companyId) redirect(LISTA)
  if (!(await tieneCapacidad(companyId, 'HOME_BUILDER'))) notFound()
  const empresa = await empresaDePortada(companyId)
  if (!empresa) redirect(LISTA)

  const nueva = id === 'nueva'
  const [t, destinos] = await Promise.all([
    nueva ? null : conEmpresa(companyId, (tx) => tx.tarjetaPortada.findFirst({ where: { id, companyId } })),
    destinosDeEmpresa(empresa, 'app'),
  ])
  if (!nueva && !t) notFound()

  const opciones = destinos.map((d) => ({ valor: `${d.tipo}:${d.id}`, tipo: d.tipo, nombre: d.nombre }))
  const guardado = t ? `${t.destinoTipo}:${t.destinoId}` : (destino ?? '')
  const elegido = opciones.some((o) => o.valor === guardado) ? guardado : (opciones[0]?.valor ?? '')
  const vistas = new Set<string>()
  const fotos = destinos.flatMap((d) => (d.foto && !vistas.has(d.foto) && vistas.add(d.foto) ? [{ url: d.foto, nombre: d.nombre }] : []))
  const inicial: TarjetaEnEdicion = {
    destino: elegido,
    foto: t?.foto ?? destinos.find((d) => `${d.tipo}:${d.id}` === elegido)?.foto ?? '',
    titulo: t?.titulo ?? '',
    linea: t?.linea ?? '',
    boton: BOTONES_PORTADA.find((b) => b === t?.boton) ?? 'Ver',
    letrasOscuras: t?.letrasOscuras ?? false,
    sinLetras: !!t,
    desde: diaDeInstante(t?.desde ?? null) ?? '',
    hasta: diaDeInstante(t?.hasta ?? null, true) ?? '',
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t ? 'Editar tarjeta' : 'Agregar tarjeta'}
        back={
          <Link href={LISTA} className="inline-flex items-center gap-1">
            <ArrowLeft className="size-4" aria-hidden />
            Tarjetas de portada
          </Link>
        }
      />
      <FormularioTarjeta id={t?.id ?? null} inicial={inicial} destinos={opciones} fotos={fotos} negocio={{ nombre: empresa.name, logo: empresa.logoUrl, color: empresa.colorPrimario }} />
    </div>
  )
}
