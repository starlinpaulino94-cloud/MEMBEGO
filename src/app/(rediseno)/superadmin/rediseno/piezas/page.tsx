import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requireRole } from '@/lib/auth/guards'
import { AmbitoRediseno } from '@/components/rediseno/AmbitoRediseno'
import { GaleriaPiezas } from '@/components/rediseno/GaleriaPiezas'
import { Chip } from '@/components/ui/chip'
import { PageHeader } from '@/components/ui/page-header'
import { ThemeToggle } from '@/components/ThemeToggle'
import { redisenoEncendido, redisenoPermitidoAqui } from '@/modules/rediseno/interruptor'

export const dynamic = 'force-dynamic'

export const metadata = { title: 'Piezas del diseño nuevo', robots: { index: false } }

/**
 * Todas las piezas del diseño nuevo en una sola página, para aprobarlas antes de usarlas (fase 1). Vive fuera del marco de
 * Administración, que sigue con el diseño de hoy. Solo existe si el servidor lo permite Y la cuenta tiene el diseño encendido.
 */
export default async function PiezasPage({ searchParams }: { searchParams: Promise<{ ver?: string }> }) {
  if (!redisenoPermitidoAqui()) notFound()
  const user = await requireRole('SUPERADMIN')
  if (!(await redisenoEncendido(user.email))) notFound()
  const superficie = (await searchParams).ver === 'cliente' ? 'cliente' : 'panel'

  return (
    <AmbitoRediseno superficie={superficie}>
      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-8 sm:py-10">
        <PageHeader
          title="Piezas del diseño nuevo"
          description="Los textos y las cifras son de relleno. Aquí nada se guarda."
          back={<Link className="inline-flex min-h-11 items-center font-semibold text-primary" href="/superadmin/rediseno">Volver al interruptor</Link>}
          action={superficie === 'panel' ? <ThemeToggle /> : undefined}
          nav={
            <nav aria-label="Dónde se usan" className="flex flex-wrap gap-2">
              <Chip asChild activo={superficie === 'panel'}><Link href="?ver=panel">En los paneles</Link></Chip>
              <Chip asChild activo={superficie === 'cliente'}><Link href="?ver=cliente">En la app del cliente</Link></Chip>
            </nav>
          }
        />
        <GaleriaPiezas superficie={superficie} />
      </main>
    </AmbitoRediseno>
  )
}
