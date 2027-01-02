import Link from 'next/link'
import { ADMIN_ROLES } from '@/types'
import { puedeFuncion, requireRole } from '@/lib/auth/guards'
import { requireCompanyContext } from '@/lib/auth/company-context'
import { PageHeader } from '@/components/ui/page-header'
import { ItemNuevoForm } from '@/components/catalogo/ItemNuevoForm'
import { Cabecera } from '@/components/admin/diario/piezas'
import { CrearProducto } from '@/components/admin/diario/productos/CrearProducto'
import { conEmpresa } from '@/lib/tenant'
import { CAPACIDADES_POR_TIPO } from '@/modules/catalog/domain'
import { listarCategoriasEnTx } from '@/modules/catalog/medios'
import { sucursalesActivasEnTx } from '@/modules/comercio/productos-nuevo'
import { redisenoEncendido } from '@/modules/rediseno/interruptor'

export const dynamic = 'force-dynamic'

export default async function NuevoItemPage() {
  const user = await requireRole(ADMIN_ROLES)
  const companyId = await requireCompanyContext(user)
  if (await redisenoEncendido(user.email)) return <DisenoNuevo companyId={companyId} />
  return (
    <div className="mx-auto w-full max-w-[720px] space-y-6">
      <PageHeader
        variant="formulario"
        className="mb-0 sm:mb-0"
        back={
          <Link href="/admin/catalogo" className="text-muted-foreground hover:text-foreground">
            ‹ Catálogo
          </Link>
        }
        title="Nuevo producto o servicio"
        description="Empieza con lo básico. Las variantes (tallas, tamaños), las fotos y las categorías se agregan después."
      />
      <ItemNuevoForm />
    </div>
  )
}

async function DisenoNuevo({ companyId }: { companyId: string }) {
  const [datos, publicar, contar, categorias] = await Promise.all([
    conEmpresa(companyId, async (tx) => ({ categorias: await listarCategoriasEnTx(tx, companyId), sucursales: await sucursalesActivasEnTx(tx, companyId) })),
    puedeFuncion('catalogo', 'publicar'),
    puedeFuncion('inventario', 'ajustar'),
    puedeFuncion('catalogo', 'editar'),
  ])
  return (
    <div className="emp-pantalla">
      <Cabecera titulo="Agregar producto" volver="/admin/catalogo" />
      <CrearProducto
        categorias={datos.categorias.map((c) => ({ id: c.id, nombre: c.name }))}
        sucursales={datos.sucursales}
        deFabrica={Object.fromEntries(Object.entries(CAPACIDADES_POR_TIPO).map(([tipo, c]) => [tipo, { ...c }]))}
        puede={{ publicar, contar, categorias }}
      />
    </div>
  )
}
