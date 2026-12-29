import Link from 'next/link'
import { NOTIFICACIONES_VISIBLES } from '@/modules/notificaciones/visibles'
import Image from 'next/image'
import { headers } from 'next/headers'
import { Inter } from 'next/font/google'
import { requireRole } from '@/lib/auth/guards'
import { sinEmpresa } from '@/lib/tenant'
import { CustomerShell } from '@/components/layout/CustomerShell'
import { MarcoCliente } from '@/components/layout/MarcoCliente'
import { PuertaRediseno } from '@/components/rediseno/PuertaRediseno'
import { LocationService } from '@/modules/geo/ubicaciones/service'
import { nombreSiEsDemo } from '@/modules/demo'
import { redisenoEncendido } from '@/modules/rediseno/interruptor'

const inter = Inter({ variable: '--font-inter', subsets: ['latin'] })

export default async function ClienteLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const h = await headers()
  const skipAuth = h.get('x-skip-cliente-auth') === '1'

  if (skipAuth) {
    return (
      <div className="theme-landing flex min-h-screen flex-col bg-background text-foreground">
        <main className="flex flex-1 flex-col items-center justify-center px-4 py-10 sm:py-14">
          <div className="mb-8 flex flex-col items-center gap-2.5">
            <Link
              href="/login"
              className="flex items-center gap-2.5 rounded-lg text-2xl font-bold tracking-tight outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4"
            >
              <Image src="/logo.svg" alt="" width={38} height={38} priority aria-hidden />
              <span>
                Membe<span className="text-gradient">Go</span>
              </span>
            </Link>
            <p className="text-overline">Conecta · Disfruta · Ahorra</p>
          </div>

          <div className="w-full max-w-md">{children}</div>
        </main>

        <footer className="border-t border-border bg-sidebar py-5 text-center">
          <p className="text-caption text-sidebar-foreground">
            © {new Date().getFullYear()} MembeGo ·{' '}
            <Link href="/privacy" prefetch={false} className="underline-offset-2 hover:underline">
              Privacidad
            </Link>{' '}
            ·{' '}
            <Link href="/terms" prefetch={false} className="underline-offset-2 hover:underline">
              Términos
            </Link>
          </p>
        </footer>
      </div>
    )
  }

  const user = await requireRole('CLIENTE')
  const [ubicacion, demo, avisosSinLeer, disenoNuevo] = await Promise.all([
    user.metadata.dbUserId
      ? LocationService.primaria(user.metadata.dbUserId).catch(() => null)
      : Promise.resolve(null),
    nombreSiEsDemo(user.metadata.companyId),
    // El contador de la campana. Va aquí y no en la pantalla porque la campana
    // está en la carcasa: sin número, un aviso es alcanzable pero no
    // descubrible, y nadie entra a mirar una campana que nunca dice nada.
    // `.catch(() => 0)` porque esto es decoración de cabecera: si falla, la
    // aplicación no se cae por un badge.
    user.metadata.dbUserId
      ? sinEmpresa('cliente: avisos sin leer (cross-tenant)', (tx) =>
          tx.notificacion.count({ where: { userId: user.metadata.dbUserId, leida: false, ...NOTIFICACIONES_VISIBLES } })
        ).catch(() => 0)
      : Promise.resolve(0),
    redisenoEncendido(user.email),
  ])
  const zona = ubicacion?.sector?.name ?? ubicacion?.city?.name ?? null

  if (disenoNuevo) {
    return (
      <PuertaRediseno superficie="cliente">
        <MarcoCliente
          email={user.email}
          dbUserId={user.metadata.dbUserId}
          role={user.metadata.role}
          companyId={user.metadata.companyId ?? null}
          // Como en la demo: el nombre que la persona le puso a su ubicación («Casa»), y si no, el sector.
          zonaLabel={ubicacion?.label && ubicacion.label !== 'Otra' ? ubicacion.label : zona}
          demoNombre={demo ?? null}
          avisosSinLeer={avisosSinLeer}
        >
          {children}
        </MarcoCliente>
      </PuertaRediseno>
    )
  }

  return (
    <div className={`${inter.variable} retail min-h-screen bg-background text-foreground`}>
      <CustomerShell
        email={user.email}
        dbUserId={user.metadata.dbUserId}
        role={user.metadata.role}
        companyId={user.metadata.companyId ?? null}
        zonaLabel={zona}
        demoNombre={demo ?? null}
        avisosSinLeer={avisosSinLeer}
      >
        {children}
      </CustomerShell>
    </div>
  )
}
