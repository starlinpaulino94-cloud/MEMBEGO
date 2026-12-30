import Link from 'next/link'
import { ArrowLeft, ReceiptText } from 'lucide-react'
import { requireRole } from '@/lib/auth/guards'
import { conEmpresa } from '@/lib/tenant'
import { listarTarjetasCliente } from '@/modules/pagos/cardnetTokenGuardado'
import { puedeCobrarToken } from '@/modules/pagos/cardnetToken'
import {
  ambienteConfigurado,
  cardnetTokensConfigurado,
  getTokensPublicConfig,
} from '@/lib/payments/cardnet-tokens'
import { Button } from '@/components/ui/button'
import { SinEmpresaTodavia } from '@/components/cliente/SinEmpresaTodavia'
import {
  GestionTarjetasCliente,
  type ConfigCardnetAlta,
} from '@/components/cliente/GestionTarjetasCliente'

export const dynamic = 'force-dynamic'
export const metadata = {
  title: 'Mis tarjetas',
  description: 'Administra tus tarjetas guardadas y agrega nuevas de forma segura',
}

export default async function MisTarjetasPage() {
  const user = await requireRole('CLIENTE')
  const clienteId = user.metadata.clienteId
  const companyId = user.metadata.companyId

  if (!clienteId || !companyId) {
    return (
      <SinEmpresaTodavia
        que="tarjetas guardadas"
        detalle="Únete a un negocio para administrar y guardar tus tarjetas de forma segura."
      />
    )
  }

  const [tarjetasRaw, puedeCobrar, empresa] = await Promise.all([
    listarTarjetasCliente(clienteId, companyId).catch(() => []),
    cardnetTokensConfigurado() ? puedeCobrarToken(companyId).catch(() => false) : Promise.resolve(false),
    conEmpresa(companyId, (tx) =>
      tx.company.findUnique({
        where: { id: companyId },
        select: { name: true, logoUrl: true },
      })
    ).catch(() => null),
  ])

  const pub = puedeCobrar ? getTokensPublicConfig() : null
  const cardnet: ConfigCardnetAlta | null = pub
    ? {
        publicKey: pub.publicKey,
        scriptUrl: pub.scriptUrl,
        ambiente: ambienteConfigurado().ambiente,
        companyName: empresa?.name ?? 'MembeGo',
        logoUrl: empresa?.logoUrl ?? null,
      }
    : null

  const tarjetas = tarjetasRaw.map((t) => ({
    id: t.id,
    marca: t.marca,
    ultimos4: t.ultimos4,
    vencMes: t.vencMes,
    vencAnio: t.vencAnio,
    predeterminada: t.predeterminada,
    eliminacionPendiente: t.eliminacionPendiente,
    vencida: t.vencida,
  }))

  return (
    <div className="mx-auto max-w-2xl space-y-5 animate-fade-up">
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <Link
            href="/cliente/perfil"
            aria-label="Volver a Mi cuenta"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted-foreground outline-none transition-colors duration-fast hover:bg-retail-mist hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden />
          </Link>
          <div className="min-w-0">
            <h1 className="text-h2 text-foreground">Mis tarjetas</h1>
            <p className="text-small text-muted-foreground">
              Administra tus tarjetas guardadas y agrega nuevas de forma segura.
            </p>
          </div>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link href="/cliente/pagos">
            <ReceiptText className="mr-1.5 h-4 w-4" aria-hidden />
            Mis pagos
          </Link>
        </Button>
      </section>

      <GestionTarjetasCliente tarjetasIniciales={tarjetas} cardnet={cardnet} />
    </div>
  )
}
