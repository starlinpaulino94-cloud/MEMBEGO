import { sinEmpresa } from '@/lib/tenant'
import { requireRole } from '@/lib/auth/guards'
import { PageHeader } from '@/components/ui/page-header'
import { BienvenidaPlataformaForm } from '@/components/superadmin/BienvenidaPlataformaForm'
import { getBienvenidaPlataforma } from '@/modules/superadmin/bienvenidaPlataforma'

export const dynamic = 'force-dynamic'

export const metadata = { title: 'Regalo de bienvenida' }

/**
 * REGALO DE BIENVENIDA DE LA PLATAFORMA (superadmin): una sola promoción que
 * recibe todo el que abre su cuenta en MEMBEGO, venga por la empresa que venga.
 */
export default async function BienvenidaPlataformaPage() {
  await requireRole('SUPERADMIN')

  const config = await getBienvenidaPlataforma()

  // Promociones activas de empresas activas. Las de práctica (demo) quedan
  // fuera: un regalo real no debe apuntar a una empresa de entrenamiento.
  const promos = await sinEmpresa(
    'bienvenida plataforma: el superadmin elige entre promociones de todas las empresas',
    (tx) =>
      tx.promocion.findMany({
        where: { activo: true, archivada: false, company: { isActive: true, esDemo: false } },
        select: { id: true, titulo: true, company: { select: { name: true } } },
        orderBy: [{ company: { name: 'asc' } }, { titulo: 'asc' }],
        take: 500,
      })
  ).catch(() => [])

  return (
    <div className="space-y-6">
      <PageHeader
        title="Regalo de bienvenida"
        description="La promoción única que recibe todo el que abre su cuenta en MEMBEGO."
      />
      <BienvenidaPlataformaForm
        promociones={promos.map((p) => ({ id: p.id, titulo: p.titulo, empresa: p.company.name }))}
        inicial={config}
      />
    </div>
  )
}
