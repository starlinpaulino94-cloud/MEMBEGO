import Link from 'next/link'
import { Store, AlertCircle, Search } from 'lucide-react'
import { requireRole } from '@/lib/auth/guards'
import { getMisNegocios } from '@/modules/social/mis-negocios'
import { MisNegociosList } from '@/components/cliente/MisNegociosList'
import { MisNegociosNuevo } from '@/components/cliente/descubrir/MisNegociosNuevo'
import { redisenoEncendido } from '@/modules/rediseno/interruptor'
import { EmptyState } from '@/components/system/EmptyState'
import { PageHeader } from '@/components/ui/page-header'
import { Button } from '@/components/ui/button'

export const dynamic = 'force-dynamic'

export const metadata = { title: 'Mis negocios' }

export default async function MisNegociosPage() {
  const user = await requireRole('CLIENTE')

  let negocios: Awaited<ReturnType<typeof getMisNegocios>> = []
  let loadError = false
  try {
    negocios = await getMisNegocios(user.metadata.dbUserId)
  } catch (e) {
    loadError = true
    console.error('[cliente-empresas]', e)
  }

  if (await redisenoEncendido(user.email)) return <MisNegociosNuevo negocios={negocios} error={loadError} />

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mis negocios"
        description="Tus membresías y beneficios, negocio por negocio."
        action={
          <Button asChild variant="outline">
            <Link href="/cliente/explorar?ver=negocios">
              <Search aria-hidden /> Buscar más en el Marketplace
            </Link>
          </Button>
        }
      />

      {loadError ? (
        <EmptyState
          icon={AlertCircle}
          title="No pudimos cargar tus negocios"
          description="Hubo un problema de conexión. Vuelve a intentarlo en unos segundos."
          action={
            <Button asChild variant="outline">
              <Link href="/cliente/empresas">Reintentar</Link>
            </Button>
          }
        />
      ) : negocios.length === 0 ? (
        <EmptyState
          icon={Store}
          title="Todavía no tienes negocios"
          description="Aquí aparecerán los negocios donde eres cliente y los que sigas para recibir sus promociones."
          action={
            <Button asChild size="lg">
              <Link href="/cliente/explorar?ver=negocios">Buscar en el Marketplace</Link>
            </Button>
          }
        />
      ) : (
        <MisNegociosList negocios={negocios} />
      )}
    </div>
  )
}
